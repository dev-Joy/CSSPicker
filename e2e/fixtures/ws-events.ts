import { WsServerEventSchema, type WsServerEvent, type WsServerEventType } from '@csspicker/shared';
import WebSocket from 'ws';

export type WsEvents = {
  readonly events: readonly WsServerEvent[];
  waitFor<T extends WsServerEventType>(
    type: T,
    predicate?: (event: Extract<WsServerEvent, { type: T }>) => boolean,
    timeoutMs?: number,
  ): Promise<Extract<WsServerEvent, { type: T }>>;
  close(): Promise<void>;
};

export type ConnectWsEventsOptions = {
  readonly port: number;
  readonly token: string;
  readonly timeoutMs?: number;
};

const parseEvent = (raw: string): WsServerEvent | null => {
  try {
    const parsed = WsServerEventSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

export const connectWsEvents = async (options: ConnectWsEventsOptions): Promise<WsEvents> => {
  const url = `ws://127.0.0.1:${options.port}/ws`;
  const socket = new WebSocket(url, ['csspicker', `csspicker.token.${options.token}`], {
    handshakeTimeout: options.timeoutMs ?? 5_000,
  });

  const events: WsServerEvent[] = [];
  const cursors = new Map<string, number>();

  await new Promise<void>((resolve, reject) => {
    const onOpen = (): void => {
      cleanup();
      resolve();
    };
    const onError = (error: Error): void => {
      cleanup();
      reject(new Error(`WS connection failed: ${error.message}`));
    };
    const onUnexpected = (_request: unknown, response: { statusCode?: number }): void => {
      cleanup();
      reject(new Error(`WS upgrade was rejected (HTTP ${response.statusCode ?? 'unknown'})`));
    };
    const cleanup = (): void => {
      socket.off('open', onOpen);
      socket.off('error', onError);
      socket.off('unexpected-response', onUnexpected);
    };
    socket.once('open', onOpen);
    socket.once('error', onError);
    socket.once('unexpected-response', onUnexpected);
  });

  socket.on('message', (data) => {
    const event = parseEvent(data.toString());
    if (event !== null) {
      events.push(event);
    }
  });

  const waitFor = async <T extends WsServerEventType>(
    type: T,
    predicate?: (event: Extract<WsServerEvent, { type: T }>) => boolean,
    timeoutMs = 5_000,
  ): Promise<Extract<WsServerEvent, { type: T }>> => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const cursor = cursors.get(type) ?? 0;
      for (let index = cursor; index < events.length; index += 1) {
        const event = events[index];
        if (event === undefined || event.type !== type) {
          continue;
        }
        const typed = event as Extract<WsServerEvent, { type: T }>;
        if (predicate === undefined || predicate(typed)) {
          cursors.set(type, index + 1);
          return typed;
        }
      }
      await new Promise((resolve) => {
        setTimeout(resolve, 25);
      });
    }
    throw new Error(`timed out waiting for WS event ${type}`);
  };

  return {
    events,
    waitFor,
    close: async () => {
      if (socket.readyState === WebSocket.CLOSED) {
        return;
      }
      await new Promise<void>((resolve) => {
        socket.once('close', () => {
          resolve();
        });
        socket.close();
      });
    },
  };
};
