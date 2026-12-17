import { DAEMON_HOST, TOKEN_HEADER } from '@csspicker/shared';

export type BindProjectRootInput = {
  readonly daemonPort: number;
  readonly token: string;
  readonly origin: string;
  readonly projectRoot: string;
  readonly fetchFn?: typeof fetch;
  readonly timeoutMs?: number;
};

export type BindProjectRootResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly status?: number; readonly message: string };

export const BIND_PROJECT_ROOT_TIMEOUT_MS = 2_000;

export const bindProjectRoot = async (
  input: BindProjectRootInput,
): Promise<BindProjectRootResult> => {
  const fetchFn = input.fetchFn ?? fetch;
  const timeoutMs = input.timeoutMs ?? BIND_PROJECT_ROOT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try {
    const response = await fetchFn(`http://${DAEMON_HOST}:${input.daemonPort}/project-roots/bind`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        [TOKEN_HEADER]: input.token,
      },
      body: JSON.stringify({ origin: input.origin, projectRoot: input.projectRoot }),
      signal: controller.signal,
    });
    if (response.ok) {
      return { ok: true };
    }
    response.body?.cancel().catch(() => {});
    return {
      ok: false,
      status: response.status,
      message: `daemon rejected bind request (HTTP ${response.status})`,
    };
  } catch {
    if (controller.signal.aborted) {
      return { ok: false, message: 'daemon bind request timed out' };
    }
    return { ok: false, message: 'daemon bind request failed' };
  } finally {
    clearTimeout(timer);
  }
};
