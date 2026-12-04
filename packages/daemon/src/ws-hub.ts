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
  close(): Promise<void>;
};

export type WsHubOptions = AuthOptions & { readonly logger: Logger };

const MAX_CLIENT_PAYLOAD_BYTES = 16 * 1024;

const rejectUpgrade = (socket: Duplex, status: 401 | 403 | 404): void => {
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
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('error', (error) => options.logger.warn('ws client error', { message: error.message }));
      wss.emit('connection', ws, req);
    });
  };

  server.on('upgrade', onUpgrade);

  return {
    broadcast(event) {
      const data = JSON.stringify(event);
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(data);
        }
      }
    },
    clientCount: () => wss.clients.size,
    close: () =>
      new Promise((resolve) => {
        server.off('upgrade', onUpgrade);
        for (const client of wss.clients) {
          client.terminate();
        }
        wss.close(() => resolve());
      }),
  };
};
