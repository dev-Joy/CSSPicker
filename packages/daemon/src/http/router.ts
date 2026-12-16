import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AuthClient } from '../security.js';

// 최소 라우터: method + path, `:param` 세그먼트 캡처
export const HTTP_METHODS = ['GET', 'POST', 'PUT', 'DELETE'] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

/** token: Host + Origin + 토큰 전체 검증 / host-only: Host 만(GET /pair) / public: Host 만 + 핸들러 자체 Origin 검증. */
export type RouteAuth = 'token' | 'host-only' | 'public';

export type RouteContext = {
  readonly req: IncomingMessage;
  readonly res: ServerResponse;
  readonly url: URL;
  readonly params: Readonly<Record<string, string>>;
  readonly client: AuthClient | null;
};

export type RouteHandler = (context: RouteContext) => void | Promise<void>;

export type Route = {
  readonly method: HttpMethod;
  readonly path: string;
  readonly auth?: RouteAuth;
  readonly handler: RouteHandler;
};

export type RouteMatch =
  | { readonly kind: 'matched'; readonly route: Route; readonly params: Record<string, string> }
  | { readonly kind: 'method-not-allowed'; readonly allowed: readonly HttpMethod[] }
  | { readonly kind: 'not-found' };

export type Router = {
  match(method: string, pathname: string): RouteMatch;
};

const splitPath = (path: string): string[] => path.split('/').filter((segment) => segment !== '');

const matchPath = (
  pattern: readonly string[],
  actual: readonly string[],
): Record<string, string> | null => {
  if (pattern.length !== actual.length) {
    return null;
  }
  const params: Record<string, string> = {};
  for (let index = 0; index < pattern.length; index += 1) {
    const expected = pattern[index] ?? '';
    const segment = actual[index] ?? '';
    if (expected.startsWith(':')) {
      try {
        params[expected.slice(1)] = decodeURIComponent(segment);
      } catch {
        return null;
      }
    } else if (expected !== segment) {
      return null;
    }
  }
  return params;
};

export const createRouter = (routes: readonly Route[]): Router => {
  const compiled = routes.map((route) => ({ route, segments: splitPath(route.path) }));
  return {
    match(method, pathname) {
      const actual = splitPath(pathname);
      const allowed: HttpMethod[] = [];
      for (const { route, segments } of compiled) {
        const params = matchPath(segments, actual);
        if (params === null) {
          continue;
        }
        if (route.method === method) {
          return { kind: 'matched', route, params };
        }
        if (!allowed.includes(route.method)) {
          allowed.push(route.method);
        }
      }
      return allowed.length > 0 ? { kind: 'method-not-allowed', allowed } : { kind: 'not-found' };
    },
  };
};
