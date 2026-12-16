import { createServer } from 'node:net';
import { DEFAULT_PORT, PORT_RANGE_END } from '@csspicker/shared';

const RESERVED = new Set<number>();
for (let port = DEFAULT_PORT; port <= PORT_RANGE_END; port += 1) {
  RESERVED.add(port);
}

const listenOnce = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        server.close();
        reject(new Error('failed to allocate a TCP port'));
        return;
      }
      const { port } = address;
      server.close(() => {
        resolve(port);
      });
    });
  });

/** 실 데몬 포트 창(49152~49161)을 피하는 빈 포트를 동적으로 할당한다(spec §7 X-05). */
export const allocatePort = async (): Promise<number> => {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const port = await listenOnce();
    if (!RESERVED.has(port)) {
      return port;
    }
  }
  throw new Error('failed to allocate a port outside the CSSPicker daemon range');
};

export type WaitForHttpOptions = {
  readonly timeoutMs: number;
  readonly intervalMs?: number;
  readonly init?: RequestInit;
  readonly predicate?: (response: Response) => boolean | Promise<boolean>;
};

/** 고정 sleep 없이 폴링한다. predicate 미지정 시 HTTP 2xx 를 성공으로 본다. */
export const waitForHttp = async (
  url: string,
  options: WaitForHttpOptions,
): Promise<Response> => {
  const deadline = Date.now() + options.timeoutMs;
  const intervalMs = options.intervalMs ?? 100;
  let lastError = 'no response yet';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, options.init);
      if (options.predicate === undefined) {
        if (response.ok) {
          return response;
        }
        lastError = `HTTP ${response.status}`;
      } else if (await options.predicate(response.clone())) {
        return response;
      } else {
        lastError = `predicate rejected HTTP ${response.status}`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => {
      setTimeout(resolve, intervalMs);
    });
  }
  throw new Error(`timed out waiting for ${url}: ${lastError}`);
};
