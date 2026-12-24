import {
  AUTH_BOOTSTRAP_PATH,
  BootstrapTokenResponseSchema,
  TOKEN_HEADER,
  WS_PROTOCOL,
  WS_TOKEN_PROTOCOL_PREFIX,
} from '@csspicker/shared';
import type { InspectorEmbedConfig } from './config';
import { EmbedAuthMode } from './config';
import { isSafeDaemonPath } from '../lib/daemon-client/daemon-fetch';

// INT-20261215-140847 FR-5·E-4 — embed 인메모리 데몬 클라이언트.
// bootstrap 토큰은 이 클로저 메모리에만 보관한다(localStorage/sessionStorage/window/console/DOM 금지).
// proxy 모드에서는 토큰 헤더를 붙이지 않는다(서버 측 자동 첨부).

export type DaemonEnvelope =
  | { readonly kind: 'ok'; readonly status: number; readonly data: unknown }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'error'; readonly status: number; readonly data?: unknown };

export type EmbedDaemonClient = {
  handleDaemonRequest(message: Record<string, unknown>): Promise<DaemonEnvelope>;
  requestJson(
    path: string,
    init?: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal },
  ): Promise<DaemonEnvelope>;
  wsConnectInfo(): Promise<{ url: string; protocols: string[] }>;
  refreshBootstrapToken(): Promise<boolean>;
  onUnauthorized?(): void;
};

export type CreateEmbedDaemonClientOptions = {
  readonly config: InspectorEmbedConfig;
  readonly fetchFn?: typeof fetch;
  readonly now?: () => number;
  readonly skewMs?: number;
};

const DEFAULT_SKEW_MS = 60_000;
const METHODS = ['GET', 'POST', 'PUT', 'DELETE'] as const;
type Method = (typeof METHODS)[number];

const isMethod = (value: unknown): value is Method =>
  typeof value === 'string' && (METHODS as readonly string[]).includes(value);

/** 경로 순회(`..`)·외부 URL·authority 주입을 차단한다(기존 isSafeDaemonPath 규칙에 `..` 금지 추가). */
const isSafeEmbedPath = (path: string): boolean => isSafeDaemonPath(path) && !path.includes('..');

type FetchResponseLike = {
  readonly ok: boolean;
  readonly status: number;
  json(): Promise<unknown>;
};

type FetchInitLike = {
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body?: string;
  readonly cache: 'no-store';
  readonly credentials: 'omit';
  readonly signal?: AbortSignal;
};

type FetchLike = (url: string, init: FetchInitLike) => Promise<FetchResponseLike>;

/** 매번 다시 읽는다(await 사이에 바뀌는 값이라 타입 좁히기를 피한다). */
const isAborted = (signal: AbortSignal | undefined): boolean => signal?.aborted === true;

type RequestInitOptions = {
  readonly method?: Method;
  readonly body?: unknown;
  readonly signal?: AbortSignal;
};

export const createEmbedDaemonClient = (
  options: CreateEmbedDaemonClientOptions,
): EmbedDaemonClient => {
  const { config } = options;
  const now = options.now ?? (() => Date.now());
  const skewMs =
    options.skewMs !== undefined && Number.isFinite(options.skewMs)
      ? Math.max(0, options.skewMs)
      : DEFAULT_SKEW_MS;
  const fetchImpl: FetchLike =
    options.fetchFn !== undefined
      ? (options.fetchFn as unknown as FetchLike)
      : (url, init) => globalThis.fetch(url, init);

  let bootstrapToken: string | null = null;
  let tokenExpiresAtMs: number | null = null;
  let refreshInFlight: Promise<boolean> | null = null;
  let client: EmbedDaemonClient;

  const notifyUnauthorized = (): void => {
    try {
      client?.onUnauthorized?.();
    } catch {
      // 콜백 예외가 요청 결과를 바꾸지 않는다.
    }
  };

  const refreshBootstrapToken = (): Promise<boolean> => {
    if (config.authMode === EmbedAuthMode.PROXY) {
      return Promise.resolve(true);
    }
    if (refreshInFlight !== null) {
      return refreshInFlight;
    }
    let task: Promise<boolean>;
    task = Promise.resolve()
      .then(async () => {
        try {
          const response = await fetchImpl(`${config.apiBase}${AUTH_BOOTSTRAP_PATH}`, {
            method: 'POST',
            headers: {},
            cache: 'no-store',
            credentials: 'omit',
          });
          if (!response.ok) {
            return false;
          }
          let raw: unknown;
          try {
            raw = await response.json();
          } catch {
            return false;
          }
          const parsed = BootstrapTokenResponseSchema.safeParse(raw);
          if (!parsed.success) {
            return false;
          }
          const expiresAtMs = Date.parse(parsed.data.expiresAt);
          if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now()) {
            return false;
          }
          bootstrapToken = parsed.data.token;
          tokenExpiresAtMs = expiresAtMs;
          return true;
        } catch {
          return false;
        }
      })
      .then((ok) => {
        if (!ok) {
          bootstrapToken = null;
          tokenExpiresAtMs = null;
        }
        return ok;
      })
      .finally(() => {
        if (refreshInFlight === task) {
          refreshInFlight = null;
        }
      });
    refreshInFlight = task;
    return task;
  };

  const ensureToken = async (): Promise<string | null> => {
    if (refreshInFlight !== null) {
      const ok = await refreshInFlight;
      if (!ok) {
        return null;
      }
    }
    if (bootstrapToken !== null && tokenExpiresAtMs !== null && now() < tokenExpiresAtMs - skewMs) {
      return bootstrapToken;
    }
    const ok = await refreshBootstrapToken();
    return ok ? bootstrapToken : null;
  };

  const requestOnce = async (
    path: string,
    init: RequestInitOptions,
    token: string | null,
  ): Promise<
    | { readonly kind: 'response'; readonly response: FetchResponseLike }
    | { readonly kind: 'network' }
  > => {
    const headers: Record<string, string> = {};
    if (token !== null) {
      headers[TOKEN_HEADER] = token;
    }
    if (init.body !== undefined) {
      headers['content-type'] = 'application/json';
    }
    const requestInit: FetchInitLike = {
      method: init.method ?? 'GET',
      headers,
      cache: 'no-store',
      credentials: 'omit',
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
      ...(init.signal === undefined ? {} : { signal: init.signal }),
    };
    try {
      const response = await fetchImpl(`${config.apiBase}${path}`, requestInit);
      return { kind: 'response', response };
    } catch {
      return { kind: 'network' };
    }
  };

  const toEnvelope = async (response: FetchResponseLike): Promise<DaemonEnvelope> => {
    if (!response.ok) {
      let data: unknown;
      try {
        data = await response.json();
      } catch {
        data = undefined;
      }
      return data === undefined
        ? { kind: 'error', status: response.status }
        : { kind: 'error', status: response.status, data };
    }
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return { kind: 'error', status: response.status };
    }
    return { kind: 'ok', status: response.status, data };
  };

  const requestJson = async (
    path: string,
    init: RequestInitOptions = {},
  ): Promise<DaemonEnvelope> => {
    if (!isSafeEmbedPath(path)) {
      return { kind: 'error', status: 0 };
    }

    if (config.authMode === EmbedAuthMode.PROXY) {
      const attempt = await requestOnce(path, init, null);
      if (attempt.kind === 'network') {
        return { kind: 'error', status: 0 };
      }
      if (attempt.response.status === 401) {
        notifyUnauthorized();
        return { kind: 'pairing-required' };
      }
      return toEnvelope(attempt.response);
    }

    const token = await ensureToken();
    if (token === null || isAborted(init.signal)) {
      return { kind: 'error', status: 0 };
    }
    const first = await requestOnce(path, init, token);
    if (first.kind === 'network') {
      return { kind: 'error', status: 0 };
    }
    if (first.response.status !== 401) {
      return toEnvelope(first.response);
    }

    // 토큰 갱신은 다른 요청과 공유하므로 중단하지 않고, 중단된 요청의 재시도만 건너뛴다.
    await refreshBootstrapToken();
    if (isAborted(init.signal)) {
      return { kind: 'error', status: 0 };
    }
    const refreshedToken = bootstrapToken;
    if (refreshedToken === null) {
      notifyUnauthorized();
      return { kind: 'pairing-required' };
    }
    const retry = await requestOnce(path, init, refreshedToken);
    if (retry.kind === 'network') {
      return { kind: 'error', status: 0 };
    }
    if (retry.response.status === 401) {
      notifyUnauthorized();
      return { kind: 'pairing-required' };
    }
    return toEnvelope(retry.response);
  };

  client = {
    async handleDaemonRequest(message) {
      const path = message['path'];
      const method = message['method'];
      if (typeof path !== 'string' || (method !== undefined && !isMethod(method))) {
        return { kind: 'error', status: 0 };
      }
      const body = message['body'];
      const signal = message['signal'];
      return requestJson(path, {
        ...(method === undefined ? {} : { method }),
        ...(body === undefined ? {} : { body }),
        ...(signal instanceof AbortSignal ? { signal } : {}),
      });
    },
    requestJson,
    async wsConnectInfo() {
      if (config.authMode === EmbedAuthMode.PROXY) {
        return { url: config.wsUrl, protocols: [WS_PROTOCOL] };
      }
      const token = await ensureToken();
      return {
        url: config.wsUrl,
        protocols:
          token === null ? [WS_PROTOCOL] : [WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${token}`],
      };
    },
    refreshBootstrapToken,
  };
  return client;
};
