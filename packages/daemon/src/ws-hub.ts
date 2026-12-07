import { STATUS_CODES, type IncomingMessage, type Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import {
  DAEMON_HOST,
  WS_PATH,
  WS_PROTOCOL,
  WS_TOKEN_PROTOCOL_PREFIX,
  type WsServerEvent,
} from '@csspicker/shared';
import type { Logger } from './logger.js';
import { authorizeCredentials, headerValue, type AuthOptions } from './security.js';

// spec §6.4.5 — Host·Origin + `Sec-WebSocket-Protocol: csspicker, csspicker.token.<token>` 검증 후에만 업그레이드
export type WsHub = {
  broadcast(event: WsServerEvent): void;
  clientCount(): number;
  /** 하트비트 주기 콜백과 동일 경로 — 테스트에서 주기를 기다리지 않고 좀비 연결을 회수한다. */
  sweepHeartbeat(): void;
  close(): Promise<void>;
};

export type WsHubOptions = AuthOptions & {
  readonly logger: Logger;
  /** spec §6.3 — 동시 WS 클라이언트 수 상한(기본 32). */
  readonly maxConnections?: number;
  /** spec §6.3 — broadcast 시 `bufferedAmount` 강제 종료 임계치(기본 1MiB). */
  readonly maxBufferedBytes?: number;
  /** spec §6.3 — ping/pong 하트비트 주기(기본 30초). */
  readonly heartbeatIntervalMs?: number;
};

const MAX_CLIENT_PAYLOAD_BYTES = 16 * 1024;

export const MAX_WS_CONNECTIONS = 32;
export const WS_MAX_BUFFERED_BYTES = 1024 * 1024;
export const WS_HEARTBEAT_INTERVAL_MS = 30_000;

const rejectUpgrade = (socket: Duplex, status: 401 | 403 | 404 | 429): void => {
  socket.write(
    `HTTP/1.1 ${status} ${STATUS_CODES[status] ?? ''}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
  socket.destroy();
};

const parseProtocols = (header: string | undefined): string[] =>
  (header ?? '')
    .split(',')
    .map((protocol) => protocol.trim())
    .filter((protocol) => protocol.length > 0);

export const attachWsHub = (server: Server, options: WsHubOptions): WsHub => {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_CLIENT_PAYLOAD_BYTES,
    // 토큰 서브프로토콜은 절대 echo 하지 않는다.
    handleProtocols: (protocols) => (protocols.has(WS_PROTOCOL) ? WS_PROTOCOL : false),
  });
  const maxConnections = options.maxConnections ?? MAX_WS_CONNECTIONS;
  const maxBufferedBytes = options.maxBufferedBytes ?? WS_MAX_BUFFERED_BYTES;
  const heartbeatIntervalMs = options.heartbeatIntervalMs ?? WS_HEARTBEAT_INTERVAL_MS;

  // FR-07 — `wss.clients` 대신 자체 집합으로 연결·좀비 회수 상태를 함께 관리한다.
  const clients = new Set<WebSocket>();
  const awaitingPong = new Set<WebSocket>();

  const onUpgrade = (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    socket.on('error', () => socket.destroy());
    let pathname: string;
    try {
      pathname = new URL(req.url ?? '/', `http://${DAEMON_HOST}:${options.port}`).pathname;
    } catch {
      rejectUpgrade(socket, 404);
      return;
    }
    if (pathname !== WS_PATH) {
      rejectUpgrade(socket, 404);
      return;
    }
    const protocols = parseProtocols(headerValue(req.headers['sec-websocket-protocol']));
    const tokenProtocol = protocols.find((protocol) =>
      protocol.startsWith(WS_TOKEN_PROTOCOL_PREFIX),
    );
    const result = authorizeCredentials(
      {
        host: headerValue(req.headers.host),
        origin: headerValue(req.headers.origin),
        token: protocols.includes(WS_PROTOCOL)
          ? tokenProtocol?.slice(WS_TOKEN_PROTOCOL_PREFIX.length)
          : undefined,
      },
      options,
    );
    if (!result.ok) {
      rejectUpgrade(socket, result.status);
      return;
    }
    // 인증을 통과한 요청만 연결 상한을 검사한다(미인증 요청은 위에서 이미 거절).
    if (clients.size >= maxConnections) {
      rejectUpgrade(socket, 429);
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      clients.add(ws);
      awaitingPong.delete(ws);
      ws.on('pong', () => awaitingPong.delete(ws));
      ws.on('close', () => {
        clients.delete(ws);
        awaitingPong.delete(ws);
      });
      ws.on('error', (error) => {
        clients.delete(ws);
        awaitingPong.delete(ws);
        options.logger.warn('ws client error', { message: error.message });
      });
      wss.emit('connection', ws, req);
    });
  };

  server.on('upgrade', onUpgrade);

  // FR-07 — 직전 ping 미응답(좀비)은 terminate, 아니면 ping 후 다음 주기를 기다린다.
  const sweepHeartbeat = (): void => {
    for (const client of [...clients]) {
      if (awaitingPong.has(client)) {
        clients.delete(client);
        awaitingPong.delete(client);
        client.terminate();
        continue;
      }
      if (client.readyState === WebSocket.OPEN) {
        awaitingPong.add(client);
        client.ping();
      }
    }
  };

  const heartbeatTimer = setInterval(sweepHeartbeat, heartbeatIntervalMs);
  heartbeatTimer.unref();

  let closing: Promise<void> | null = null;
  const close = (): Promise<void> => {
    if (closing === null) {
      closing = new Promise((resolve) => {
        server.off('upgrade', onUpgrade);
        clearInterval(heartbeatTimer);
        for (const client of clients) {
          client.terminate();
        }
        clients.clear();
        awaitingPong.clear();
        wss.close(() => resolve());
      });
    }
    return closing;
  };

  return {
    broadcast(event) {
      const data = JSON.stringify(event);
      for (const client of [...clients]) {
        // FR-07 — 송신 버퍼가 임계치를 넘은 클라이언트는 스냅샷 순회 중 즉시 회수한다.
        if (client.bufferedAmount > maxBufferedBytes) {
          clients.delete(client);
          awaitingPong.delete(client);
          client.terminate();
          continue;
        }
        if (client.readyState === WebSocket.OPEN) {
          client.send(data);
        }
      }
    },
    clientCount: () => clients.size,
    sweepHeartbeat,
    close,
  };
};
