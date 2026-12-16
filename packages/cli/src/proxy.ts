import {
  request as nodeHttpRequest,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import {
  DAEMON_HOST,
  EMBED_PROXY_PREFIX,
  EMBED_SCRIPT_PATH,
  TOKEN_HEADER,
  WS_PATH,
  WS_PROTOCOL,
  WS_TOKEN_PROTOCOL_PREFIX,
  isLoopbackReferer,
  isLoopbackWebOrigin,
} from '@csspicker/shared';
import { sendJson } from './http-utils.js';

export const EMBED_PROXY_API_PREFIX = '/__csspicker/api' as const;
export const EMBED_SCRIPT_PROXY_PATH = '/__csspicker/inspector.js' as const;
export const EMBED_PROXY_WS_PATH = '/__csspicker/ws' as const;

export type ProxyTarget = {
  readonly daemonPort: number;
  readonly token: string;
};

export type ProxyHandler = (req: IncomingMessage, res: ServerResponse) => boolean;

const headerValue = (value: string | readonly string[] | undefined): string | undefined =>
  typeof value === 'string' ? value : undefined;

/** 로컬 프록시에 대한 요청은 루프백 Origin/Referer만 허용한다(외부 사이트의 우회 호출 차단). */
export const isLoopbackProxyRequestAllowed = (req: IncomingMessage): boolean => {
  const headers = req.headers;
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

const HOP_BY_HOP_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const filterResponseHeaders = (
  headers: IncomingHttpHeaders,
  extraExclude: (lower: string) => boolean = () => false,
): Record<string, string | string[]> => {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_RESPONSE_HEADERS.has(lower) || extraExclude(lower)) {
      continue;
    }
    out[key] = value;
  }
  return out;
};

const FORBIDDEN_REQUEST_HEADERS = new Set([
  'host',
  'origin',
  'referer',
  'cookie',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const INSPECTOR_RESPONSE_HEADERS = new Set([
  'content-type',
  'cache-control',
  'x-content-type-options',
  'content-length',
]);

const isInspectorApiPath = (pathname: string): boolean =>
  pathname === EMBED_PROXY_API_PREFIX || pathname.startsWith(`${EMBED_PROXY_API_PREFIX}/`);

export const createCsspickerProxyHandler = (
  target: ProxyTarget,
  options: {
    readonly requestFn?: typeof nodeHttpRequest;
    readonly log?: (line: string) => void;
  } = {},
): ProxyHandler => {
  const requestFn = options.requestFn ?? nodeHttpRequest;
  const log = options.log;

  const proxyInspector = (req: IncomingMessage, res: ServerResponse): void => {
    if ((req.method ?? 'GET') !== 'GET') {
      sendJson(res, 405, { error: 'method-not-allowed' }, { Allow: 'GET' });
      req.resume();
      return;
    }
    req.resume();
    let upstreamReq;
    try {
      upstreamReq = requestFn(
        {
          hostname: DAEMON_HOST,
          port: target.daemonPort,
          method: 'GET',
          path: EMBED_SCRIPT_PATH,
          headers: { host: `${DAEMON_HOST}:${target.daemonPort}` },
          agent: false,
        },
        (upstreamRes) => {
          const headers: Record<string, string | string[]> = {};
          for (const [key, value] of Object.entries(upstreamRes.headers)) {
            if (value === undefined) {
              continue;
            }
            const lower = key.toLowerCase();
            if (INSPECTOR_RESPONSE_HEADERS.has(lower)) {
              headers[key] = value;
            }
          }
          if (res.headersSent) {
            upstreamRes.resume();
            return;
          }
          res.writeHead(upstreamRes.statusCode ?? 502, headers);
          upstreamRes.pipe(res);
          upstreamRes.on('error', () => {
            res.destroy();
          });
        },
      );
    } catch {
      sendJson(res, 502, { error: 'daemon-unreachable' });
      return;
    }
    upstreamReq.on('error', () => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      log?.('proxy: inspector upstream error');
      sendJson(res, 502, { error: 'daemon-unreachable' });
    });
    upstreamReq.end();
  };

  const proxyApi = (req: IncomingMessage, res: ServerResponse, url: URL): void => {
    const rest = url.pathname.slice(EMBED_PROXY_API_PREFIX.length);
    const upstreamPath = `${rest.length === 0 ? '/' : rest}${url.search}`;
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) {
        continue;
      }
      const lower = key.toLowerCase();
      if (FORBIDDEN_REQUEST_HEADERS.has(lower) || lower === 'x-csspicker-token') {
        continue;
      }
      headers[lower] = Array.isArray(value) ? value.join(', ') : value;
    }
    headers.host = `${DAEMON_HOST}:${target.daemonPort}`;
    headers[TOKEN_HEADER] = target.token;

    let upstreamReq;
    try {
      upstreamReq = requestFn(
        {
          hostname: DAEMON_HOST,
          port: target.daemonPort,
          method: req.method ?? 'GET',
          path: upstreamPath,
          headers,
          agent: false,
        },
        (upstreamRes) => {
          const responseHeaders = filterResponseHeaders(upstreamRes.headers, (lower) =>
            lower.startsWith('access-control-'),
          );
          if (res.headersSent) {
            upstreamRes.resume();
            return;
          }
          res.writeHead(upstreamRes.statusCode ?? 502, responseHeaders);
          upstreamRes.pipe(res);
          upstreamRes.on('error', () => {
            res.destroy();
          });
        },
      );
    } catch {
      sendJson(res, 502, { error: 'daemon-unreachable' });
      return;
    }
    upstreamReq.on('error', () => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      log?.('proxy: api upstream error');
      sendJson(res, 502, { error: 'daemon-unreachable' });
    });
    req.on('aborted', () => {
      upstreamReq.destroy();
    });
    req.pipe(upstreamReq);
  };

  return (req, res) => {
    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://${DAEMON_HOST}`);
    } catch {
      sendJson(res, 400, { error: 'invalid-request' });
      return true;
    }
    const pathname = url.pathname;
    if (pathname !== EMBED_PROXY_PREFIX && !pathname.startsWith(`${EMBED_PROXY_PREFIX}/`)) {
      return false;
    }
    if (!isLoopbackProxyRequestAllowed(req)) {
      sendJson(res, 403, { error: 'forbidden' });
      req.resume();
      return true;
    }
    if (pathname === EMBED_SCRIPT_PROXY_PATH) {
      proxyInspector(req, res);
      return true;
    }
    if (isInspectorApiPath(pathname)) {
      proxyApi(req, res, url);
      return true;
    }
    sendJson(res, 404, { error: 'not-found' });
    req.resume();
    return true;
  };
};

const rejectUpgrade = (socket: Duplex, status: number, statusText: string): void => {
  socket.write(
    `HTTP/1.1 ${status} ${statusText}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`,
  );
  socket.destroy();
};

const toSafeCloseCode = (code: number): number => {
  if (
    code === 1000 ||
    (code >= 1001 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006) ||
    (code >= 3000 && code <= 4999)
  ) {
    return code;
  }
  return 1000;
};

/** `/__csspicker/ws` 업그레이드만 가로채 서버 측 토큰으로 데몬 `/ws`에 브리지한다. */
export const attachCsspickerWsProxy = (server: Server, target: ProxyTarget): void => {
  const wss = new WebSocketServer({
    noServer: true,
    handleProtocols: (protocols) => (protocols.has(WS_PROTOCOL) ? WS_PROTOCOL : false),
  });

  server.on('upgrade', (req, socket, head) => {
    let pathname: string;
    try {
      pathname = new URL(req.url ?? '/', `http://${DAEMON_HOST}`).pathname;
    } catch {
      return;
    }
    if (pathname !== EMBED_PROXY_WS_PATH) {
      return;
    }
    socket.on('error', () => socket.destroy());
    if (!isLoopbackProxyRequestAllowed(req)) {
      rejectUpgrade(socket, 403, 'Forbidden');
      return;
    }
    wss.handleUpgrade(req, socket, head, (client) => {
      const pending: Array<{ readonly data: RawData; readonly isBinary: boolean }> = [];
      const upstream = new WebSocket(
        `ws://${DAEMON_HOST}:${target.daemonPort}${WS_PATH}`,
        [WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${target.token}`],
        { perMessageDeflate: false },
      );

      const closeClient = (code: number, reason: Buffer): void => {
        if (client.readyState === WebSocket.OPEN) {
          client.close(toSafeCloseCode(code), reason);
        } else if (client.readyState === WebSocket.CONNECTING) {
          client.terminate();
        }
      };
      const closeUpstream = (code: number, reason: Buffer): void => {
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.close(toSafeCloseCode(code), reason);
        } else if (upstream.readyState === WebSocket.CONNECTING) {
          upstream.terminate();
        }
      };

      upstream.on('open', () => {
        for (const item of pending) {
          if (upstream.readyState === WebSocket.OPEN) {
            upstream.send(item.data, { binary: item.isBinary });
          }
        }
        pending.length = 0;
      });
      upstream.on('message', (data, isBinary) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(data, { binary: isBinary });
        }
      });
      upstream.on('close', (code, reason) => {
        closeClient(code, reason);
      });
      upstream.on('error', () => {
        if (client.readyState === WebSocket.OPEN) {
          client.close(1011, 'upstream-unavailable');
        } else if (client.readyState === WebSocket.CONNECTING) {
          client.terminate();
        }
      });

      client.on('message', (data, isBinary) => {
        if (upstream.readyState === WebSocket.OPEN) {
          upstream.send(data, { binary: isBinary });
        } else if (upstream.readyState === WebSocket.CONNECTING) {
          pending.push({ data, isBinary });
        }
      });
      client.on('close', (code, reason) => {
        closeUpstream(code, reason);
      });
      client.on('error', () => {
        if (
          upstream.readyState === WebSocket.OPEN ||
          upstream.readyState === WebSocket.CONNECTING
        ) {
          upstream.terminate();
        }
      });
    });
  });
};
