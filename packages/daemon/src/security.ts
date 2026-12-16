import type { IncomingHttpHeaders } from 'node:http';
import {
  DAEMON_HOST,
  TOKEN_HEADER,
  isLoopbackReferer,
  isLoopbackWebOrigin,
  type ForbiddenError,
  type UnauthorizedError,
} from '@csspicker/shared';
import { tokensEqual } from './token.js';

export { isLoopbackReferer, isLoopbackWebOrigin } from '@csspicker/shared';

// spec §6.4.3 — 1차 Host(403) → 2차 Origin(403) + X-CSSPicker-Token(401)
export type BootstrapTokenVerifier = {
  verify(token: string | undefined, origin: string): boolean;
};

export type AuthOptions = {
  readonly port: number;
  readonly token: string;
  readonly extensionIds: readonly string[] | null;
  readonly bootstrapTokens?: BootstrapTokenVerifier;
};

export type AuthClient = 'mcp' | 'extension';

export type AuthResult =
  | { readonly ok: true; readonly client: AuthClient }
  | { readonly ok: false; readonly status: 403; readonly body: ForbiddenError }
  | { readonly ok: false; readonly status: 401; readonly body: UnauthorizedError };

export type Credentials = {
  readonly host: string | undefined;
  readonly origin: string | undefined;
  readonly token: string | undefined;
};

export const FORBIDDEN_BODY: ForbiddenError = Object.freeze({ error: 'forbidden' });
export const UNAUTHORIZED_BODY: UnauthorizedError = Object.freeze({
  error: 'unauthorized',
  repairRequired: true,
});

const EXTENSION_ORIGIN_PATTERN = /^chrome-extension:\/\/([a-p]{32})$/;

export const headerValue = (value: string | readonly string[] | undefined): string | undefined =>
  typeof value === 'string' ? value : undefined;

const LOOPBACK_HOST_NAMES = [DAEMON_HOST, 'localhost', '[::1]'] as const;

/** Host 가 정확히 `127.0.0.1|localhost|[::1]:<port>` 인지(대소문자 무시, DNS rebinding 차단). */
export const isAllowedHost = (host: string | undefined, port: number): boolean => {
  if (host === undefined) {
    return false;
  }
  const lower = host.toLowerCase();
  return LOOPBACK_HOST_NAMES.some((name) => lower === `${name}:${port}`);
};

/** chrome-extension Origin 허용 여부. extensionIds 가 있으면 목록 일치만 허용. */
export const isExtensionOrigin = (
  origin: string,
  extensionIds: readonly string[] | null,
): boolean => {
  const match = origin.match(EXTENSION_ORIGIN_PATTERN);
  if (match === null) {
    return false;
  }
  return extensionIds === null || extensionIds.includes(match[1] ?? '');
};

/** Extension Origin 또는 루프백 웹 Origin 허용 여부. */
export const isAllowedOrigin = (origin: string, extensionIds: readonly string[] | null): boolean =>
  isExtensionOrigin(origin, extensionIds) || isLoopbackWebOrigin(origin);

/** GET /inspector.js — 비루프백 Origin/Referer 및 외부 cross-site(루프백 단서 없음) 차단. */
export const isStaticInspectorRequestAllowed = (headers: IncomingHttpHeaders): boolean => {
  const origin = headerValue(headers.origin);
  const referer = headerValue(headers.referer);
  if (origin !== undefined && !isLoopbackWebOrigin(origin)) {
    return false;
  }
  if (referer !== undefined && !isLoopbackReferer(referer)) {
    return false;
  }
  if (
    headerValue(headers['sec-fetch-site']) === 'cross-site' &&
    origin === undefined &&
    referer === undefined
  ) {
    return false;
  }
  return true;
};

/** POST /auth/bootstrap — 루프백 Origin 필수 + 비루프백 Referer 차단. */
export const isBootstrapRequestAllowed = (headers: IncomingHttpHeaders): boolean => {
  const origin = headerValue(headers.origin);
  if (origin === undefined || !isLoopbackWebOrigin(origin)) {
    return false;
  }
  const referer = headerValue(headers.referer);
  return referer === undefined || isLoopbackReferer(referer);
};

export const authorizeCredentials = (
  credentials: Credentials,
  options: AuthOptions,
): AuthResult => {
  if (!isAllowedHost(credentials.host, options.port)) {
    return { ok: false, status: 403, body: FORBIDDEN_BODY };
  }
  const origin = credentials.origin;
  if (origin !== undefined && !isAllowedOrigin(origin, options.extensionIds)) {
    return { ok: false, status: 403, body: FORBIDDEN_BODY };
  }
  const masterOk = tokensEqual(options.token, credentials.token);
  const bootstrapOk =
    origin !== undefined &&
    isLoopbackWebOrigin(origin) &&
    options.bootstrapTokens?.verify(credentials.token, origin) === true;
  if (!masterOk && !bootstrapOk) {
    return { ok: false, status: 401, body: UNAUTHORIZED_BODY };
  }
  return { ok: true, client: origin !== undefined ? 'extension' : 'mcp' };
};

export type RequestLike = { readonly headers: IncomingHttpHeaders };

export const authorizeRequest = (req: RequestLike, options: AuthOptions): AuthResult =>
  authorizeCredentials(
    {
      host: headerValue(req.headers.host),
      origin: headerValue(req.headers.origin),
      token: headerValue(req.headers[TOKEN_HEADER]),
    },
    options,
  );

/** GET /pair 전용 — 1차(Host) 검증만 수행한다. */
export const checkHostOnly = (req: RequestLike, port: number): boolean =>
  isAllowedHost(headerValue(req.headers.host), port);
