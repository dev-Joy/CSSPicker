import { DAEMON_HOST, TOKEN_HEADER } from '@csspicker/shared';
import type { Pairing } from './pairing-store';

// FR-07 — 데몬 단발 HTTP(토큰 첨부). 401 → 'pairing-required'(E-18·E-19).

export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string;
    cache?: 'no-store';
  },
) => Promise<{ readonly ok: boolean; readonly status: number; json(): Promise<unknown> }>;

export type DaemonRequestInit = {
  readonly method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** JSON 직렬화 대상. */
  readonly body?: unknown;
};

export type SchemaLike<T> = {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
};

export type DaemonFetchDeps<T> = {
  readonly pairing: Pairing | null;
  readonly fetchFn: FetchLike;
  /** 응답 본문 검증(선택). 실패 시 { kind: 'error', status }. */
  readonly schema?: SchemaLike<T>;
};

export type DaemonFetchResult<T> =
  | { readonly kind: 'ok'; readonly status: number; readonly data: T }
  | { readonly kind: 'pairing-required' }
  /** status 0 = 네트워크 오류(데몬 미기동 등) 또는 잘못된 path. */
  | { readonly kind: 'error'; readonly status: number };

/** `/`로 시작하는 절대 경로만 허용(`//host`·`@host` 등 authority 주입 차단). */
export const isSafeDaemonPath = (path: string): boolean =>
  /^\/(?!\/)[\w\-./?=&%,:~+]*$/.test(path) && !path.includes('@');

export const daemonUrl = (port: number, path: string): string =>
  `http://${DAEMON_HOST}:${port}${path}`;

export const daemonFetch = async <T = unknown>(
  path: string,
  init: DaemonRequestInit,
  deps: DaemonFetchDeps<T>,
): Promise<DaemonFetchResult<T>> => {
  if (deps.pairing === null) {
    return { kind: 'pairing-required' };
  }
  if (!isSafeDaemonPath(path)) {
    return { kind: 'error', status: 0 };
  }
  const headers: Record<string, string> = { [TOKEN_HEADER]: deps.pairing.token };
  const request: Parameters<FetchLike>[1] = {
    method: init.method ?? 'GET',
    headers,
    cache: 'no-store',
  };
  if (init.body !== undefined) {
    headers['content-type'] = 'application/json';
    request.body = JSON.stringify(init.body);
  }
  let response: Awaited<ReturnType<FetchLike>>;
  try {
    response = await deps.fetchFn(daemonUrl(deps.pairing.port, path), request);
  } catch {
    return { kind: 'error', status: 0 };
  }
  if (response.status === 401) {
    return { kind: 'pairing-required' };
  }
  if (!response.ok) {
    return { kind: 'error', status: response.status };
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { kind: 'error', status: response.status };
  }
  if (deps.schema === undefined) {
    return { kind: 'ok', status: response.status, data: data as T };
  }
  const parsed = deps.schema.safeParse(data);
  return parsed.success
    ? { kind: 'ok', status: response.status, data: parsed.data }
    : { kind: 'error', status: response.status };
};
