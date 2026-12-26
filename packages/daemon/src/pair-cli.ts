import { DAEMON_HOST, PairCodeResponseSchema, TOKEN_HEADER } from '@csspicker/shared';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';
import { isPidAlive, readRuntimeFile, runtimeFilePath } from './runtime-file.js';
import { pairingTokenFilePath } from './token.js';

// spec §6.4.3 · E-28 — `csspicker-daemon pair`: 실행 중 데몬에서 1회용 코드를 발급받아
// 대화형 TTY 일 때만 `/pair?code=` URL 을 1회 출력한다. 토큰 원문은 어떤 경로에도 출력하지 않는다.
export type RunPairCliOptions = {
  readonly homeDir: string;
  readonly isTTY: boolean;
  readonly fetchFn?: typeof fetch;
  readonly write: (text: string) => void;
  readonly writeErr: (text: string) => void;
  readonly fs?: FsDeps;
  readonly isPidAlive?: (pid: number) => boolean;
};

const PAIR_TIMEOUT_MS = 5_000;

export const runPairCli = async (options: RunPairCliOptions): Promise<number> => {
  const fs = options.fs ?? nodeFsDeps;
  const pidAlive = options.isPidAlive ?? isPidAlive;

  const runtime = await readRuntimeFile(options.homeDir, fs);
  if (runtime === null) {
    options.writeErr(
      `[csspicker-daemon] daemon is not running (${runtimeFilePath(options.homeDir)} not found); start it first.\n`,
    );
    return 1;
  }
  if (!pidAlive(runtime.pid)) {
    options.writeErr(
      `[csspicker-daemon] daemon is not running (stale runtime.json, pid ${runtime.pid} is not alive); start it first.\n`,
    );
    return 1;
  }

  const tokenPath = pairingTokenFilePath(options.homeDir);
  let token: string;
  try {
    token = (await fs.readFile(tokenPath, 'utf8')).trim();
  } catch {
    options.writeErr(
      `[csspicker-daemon] pairing token ${tokenPath} could not be read; restart the daemon to recreate it.\n`,
    );
    return 1;
  }
  if (token.length === 0) {
    options.writeErr(
      `[csspicker-daemon] pairing token ${tokenPath} is empty; restart the daemon with --rotate-token.\n`,
    );
    return 1;
  }

  const fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  let response: Response;
  try {
    response = await fetchFn(`http://${DAEMON_HOST}:${runtime.port}/pair/code`, {
      method: 'POST',
      headers: { [TOKEN_HEADER]: token },
      signal: AbortSignal.timeout(PAIR_TIMEOUT_MS),
    });
  } catch {
    options.writeErr(
      `[csspicker-daemon] could not reach the daemon at ${DAEMON_HOST}:${runtime.port}; it may be shutting down. Start it first.\n`,
    );
    return 1;
  }

  if (response.status === 401) {
    await response.body?.cancel();
    options.writeErr(
      '[csspicker-daemon] daemon rejected the pairing token (401); restart it with --rotate-token or re-pair.\n',
    );
    return 1;
  }
  if (response.status !== 200) {
    await response.body?.cancel();
    options.writeErr(`[csspicker-daemon] daemon responded ${response.status}; pairing failed.\n`);
    return 1;
  }

  const parsed = PairCodeResponseSchema.safeParse(await response.json());
  if (!parsed.success) {
    options.writeErr('[csspicker-daemon] daemon returned an invalid pair code response.\n');
    return 1;
  }

  if (!options.isTTY) {
    options.writeErr(
      '[csspicker-daemon] stdout is not a TTY; refusing to print the pairing URL (codes are TTY-only).\n',
    );
    return 1;
  }

  options.write(`http://${DAEMON_HOST}:${runtime.port}/pair?code=${parsed.data.code}\n`);
  return 0;
};
