import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import {
  DAEMON_HOST,
  TOKEN_HEADER,
  WS_PATH,
  WS_PROTOCOL,
  WS_TOKEN_PROTOCOL_PREFIX,
  WsServerEventSchema,
  type WsServerEvent,
} from '@csspicker/shared';
import { createLogger, type Logger } from '../logger.js';
import { PortRangeExhaustedError } from '../port-allocator.js';
import { startDaemon, type DaemonHandle, type StartDaemonOptions } from '../server.js';
import { rawRequest, type RawRequestOptions, type RawResponse } from './raw-request.js';

// 테스트 전용: 임시 홈 + 동적 포트(실제 ~ 와 19520 미사용)
export const createTempHome = (): Promise<string> => mkdtemp(join(tmpdir(), 'csspicker-daemon-'));

export const removeTempHome = (dir: string): Promise<void> =>
  rm(dir, { recursive: true, force: true });

/** 127.0.0.1 에서 listen(0)으로 빈 포트를 얻는다. */
export const getFreePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, DAEMON_HOST, () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });

export const EXTENSION_ORIGIN = `chrome-extension://${'a'.repeat(32)}`;

export type TestDaemon = {
  readonly homeDir: string;
  readonly handle: DaemonHandle;
  readonly logs: string[];
  readonly logger: Logger;
  /** 토큰·Host 기본 첨부 요청(MCP 형태: Origin 없음). */
  request(options: Omit<RawRequestOptions, 'port'>): Promise<RawResponse>;
  json(
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ): Promise<RawResponse>;
  connectWs(protocols?: string[], headers?: Record<string, string>): Promise<WsClient>;
  stop(): Promise<void>;
};

export type WsClient = {
  readonly socket: WebSocket;
  readonly events: WsServerEvent[];
  waitFor(predicate: (event: WsServerEvent) => boolean, timeoutMs?: number): Promise<WsServerEvent>;
  close(): void;
};

export const openWs = (
  port: number,
  protocols: string[],
  headers: Record<string, string> = {},
): Promise<WsClient> =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://${DAEMON_HOST}:${port}${WS_PATH}`, protocols, { headers });
    const events: WsServerEvent[] = [];
    const waiters = new Set<() => void>();
    socket.on('message', (data) => {
      events.push(WsServerEventSchema.parse(JSON.parse(String(data))));
      waiters.forEach((wake) => wake());
    });
    socket.once('open', () =>
      resolve({
        socket,
        events,
        waitFor: (predicate, timeoutMs = 2_000) =>
          new Promise((resolveEvent, rejectEvent) => {
            const check = (): boolean => {
              const found = events.find(predicate);
              if (found !== undefined) {
                waiters.delete(wake);
                clearTimeout(timer);
                resolveEvent(found);
                return true;
              }
              return false;
            };
            const wake = (): void => {
              check();
            };
            const timer = setTimeout(() => {
              waiters.delete(wake);
              rejectEvent(new Error('timed out waiting for ws event'));
            }, timeoutMs);
            waiters.add(wake);
            check();
          }),
        close: () => socket.close(),
      }),
    );
    socket.once('error', reject);
    socket.once('unexpected-response', (_req, res) => {
      reject(
        Object.assign(new Error(`unexpected response ${res.statusCode}`), {
          status: res.statusCode,
        }),
      );
    });
  });

const FREE_PORT_ATTEMPTS = 5;

/**
 * getFreePort() 는 close 후 포트를 넘기므로 병렬 테스트에서 TOCTOU 경합이 생길 수 있다.
 * startPort 미지정 시 10포트 범위를 주고, 그래도 소진되면 새 포트로 재시도한다.
 */
export const startDaemonOnFreePort = async (options: StartDaemonOptions): Promise<DaemonHandle> => {
  if (options.startPort !== undefined) {
    return startDaemon(options);
  }
  for (let attempt = 1; ; attempt += 1) {
    const startPort = await getFreePort();
    try {
      return await startDaemon({
        ...options,
        startPort,
        portRangeEnd: options.portRangeEnd ?? Math.min(startPort + 9, 65535),
      });
    } catch (error) {
      if (!(error instanceof PortRangeExhaustedError) || attempt >= FREE_PORT_ATTEMPTS) {
        throw error;
      }
    }
  }
};

export const startTestDaemon = async (
  options: Partial<StartDaemonOptions> = {},
): Promise<TestDaemon> => {
  const homeDir = options.homeDir ?? (await createTempHome());
  const logs: string[] = [];
  const logger = options.logger ?? createLogger({ sink: (line) => logs.push(line) });
  // 실제 OS 조회(lsof 등)·외부 fetch 금지: 기본은 null cwd 조회(테스트가 필요 시 deps 로 주입)
  const deps = {
    cwdQuery: async () => null,
    llmFetch: async () => {
      throw new Error('unexpected LLM call in test');
    },
    ...options.deps,
  };
  const handle = await startDaemonOnFreePort({ ...options, homeDir, logger, deps });
  const request = (requestOptions: Omit<RawRequestOptions, 'port'>): Promise<RawResponse> =>
    rawRequest({
      ...requestOptions,
      port: handle.port,
      headers: { [TOKEN_HEADER]: handle.token, ...requestOptions.headers },
    });
  return {
    homeDir,
    handle,
    logs,
    logger,
    request,
    json: (method, path, body, headers) =>
      request({
        method,
        path,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        ...(headers === undefined ? {} : { headers }),
      }),
    connectWs: (protocols, headers) =>
      openWs(
        handle.port,
        protocols ?? [WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${handle.token}`],
        headers ?? { Origin: EXTENSION_ORIGIN },
      ),
    stop: async () => {
      await handle.close();
      if (options.homeDir === undefined) {
        await removeTempHome(homeDir);
      }
    },
  };
};
