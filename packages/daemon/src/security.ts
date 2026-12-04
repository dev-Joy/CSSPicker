import type { IncomingHttpHeaders } from 'node:http';
import {
  DAEMON_HOST,
  TOKEN_HEADER,
  type ForbiddenError,
  type UnauthorizedError,
} from '@csspicker/shared';
import { tokensEqual } from './token.js';

// spec §6.4.3 — 1차 Host(403) → 2차 Origin(403) + X-CSSPicker-Token(401)
export type AuthOptions = {
  readonly port: number;
  readonly token: string;
  readonly extensionIds: readonly string[] | null;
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

/** Host 가 정확히 `127.0.0.1:<port>` 인지(DNS rebinding 차단). */
export const isAllowedHost = (host: string | undefined, port: number): boolean =>
  host === `${DAEMON_HOST}:${port}`;

/** chrome-extension Origin 허용 여부. extensionIds 가 있으면 목록 일치만 허용. */
export const isAllowedOrigin = (
  origin: string,
  extensionIds: readonly string[] | null,
): boolean => {
  const match = origin.match(EXTENSION_ORIGIN_PATTERN);
  if (match === null) {
    return false;
  }
  return extensionIds === null || extensionIds.includes(match[1] ?? '');
};

export const authorizeCredentials = (
  credentials: Credentials,
  options: AuthOptions,
): AuthResult => {
  if (!isAllowedHost(credentials.host, options.port)) {
    return { ok: false, status: 403, body: FORBIDDEN_BODY };
  }
  const hasOrigin = credentials.origin !== undefined;
  if (hasOrigin && !isAllowedOrigin(credentials.origin, options.extensionIds)) {
    return { ok: false, status: 403, body: FORBIDDEN_BODY };
  }
  if (!tokensEqual(options.token, credentials.token)) {
    return { ok: false, status: 401, body: UNAUTHORIZED_BODY };
  }
  return { ok: true, client: hasOrigin ? 'extension' : 'mcp' };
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
