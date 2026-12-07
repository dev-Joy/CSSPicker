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
    /** 포트 프로브 타임아웃용(§6.4.6). */
    signal?: AbortSignal;
  },
) => Promise<{
  readonly ok: boolean;
  readonly status: number;
  readonly headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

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
  /** status 0 = 네트워크 오류(데몬 미기동 등) 또는 잘못된 path. JSON 본문이 있으면 data 로 전달. */
  | { readonly kind: 'error'; readonly status: number; readonly data?: unknown };

/** `/`로 시작하는 절대 경로만 허용(`//host`·`@host` 등 authority 주입 차단). */
export const isSafeDaemonPath = (path: string): boolean =>
  /^\/(?!\/)[\w\-./?=&%,:~+]*$/.test(path) && !path.includes('@');

export const daemonUrl = (port: number, path: string): string =>
  `http://${DAEMON_HOST}:${port}${path}`;

/** 401 본문의 `repairRequired` 플래그. 파싱 실패·필드 부재·비불리언은 null(기존 동작 유지). */
const readRepairRequired = async (
  response: Awaited<ReturnType<FetchLike>>,
): Promise<boolean | null> => {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const flag = (body as { repairRequired?: unknown }).repairRequired;
  return typeof flag === 'boolean' ? flag : null;
};

/** `!response.ok` 의 JSON 본문을 안전 파싱한다(파싱 실패·비 JSON 은 undefined — 기존 error 계약 유지). */
const readErrorBody = async (
  response: Awaited<ReturnType<FetchLike>>,
): Promise<{ readonly present: true; readonly data: unknown } | { readonly present: false }> => {
  const contentType = response.headers?.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('json')) {
    return { present: false };
  }
  try {
    return { present: true, data: await response.json() };
  } catch {
    return { present: false };
  }
};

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
    // spec §6.4.3 — `{ error: 'unauthorized', repairRequired: true }`.
    // 플래그를 명시적으로 해제한 응답(false)만 일반 오류로 두고, 파싱 실패·필드 부재는 기존 동작(재페어링)을 유지한다.
    const repairRequired = await readRepairRequired(response);
    return repairRequired === false
      ? { kind: 'error', status: response.status }
      : { kind: 'pairing-required' };
  }
  if (!response.ok) {
    // spec §6.4 — 400 `issues`·429 `reason`/`retryAfterMs` 등 구조화 본문을 호출부로 전달한다.
    const errorBody = await readErrorBody(response);
    return errorBody.present
      ? { kind: 'error', status: response.status, data: errorBody.data }
      : { kind: 'error', status: response.status };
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
