import type { Server } from 'node:net';
import { DAEMON_HOST } from '@csspicker/shared';

// spec §6.4.3 · FR-08 — 127.0.0.1 전용 바인딩, 충돌 시 다음 포트, 범위 소진 시 오류
export class PortRangeExhaustedError extends Error {
  override name = 'PortRangeExhaustedError';
  readonly start: number;
  readonly end: number;

  constructor(start: number, end: number) {
    super(`no free port in ${start}..${end}`);
    this.start = start;
    this.end = end;
  }
}

const listenOnce = (server: Server, port: number): Promise<void> =>
  new Promise((resolve, reject) => {
    const onError = (error: Error): void => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = (): void => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen({ port, host: DAEMON_HOST, exclusive: true });
  });

/** start..end 를 순서대로 시도해 처음 성공한 포트를 반환한다. host 는 항상 127.0.0.1. */
export const listenInRange = async (
  server: Server,
  start: number,
  end: number,
): Promise<number> => {
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 1 ||
    end > 65535 ||
    start > end
  ) {
    throw new RangeError(`invalid port range ${start}..${end}`);
  }
  for (let port = start; port <= end; port += 1) {
    try {
      await listenOnce(server, port);
      return port;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EADDRINUSE') {
        throw error;
      }
    }
  }
  throw new PortRangeExhaustedError(start, end);
};
