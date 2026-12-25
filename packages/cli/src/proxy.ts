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
  AUTH_BOOTSTRAP_PATH,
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

/** 데몬 ws-hub 의 클라이언트 payload 상한과 같다. */
export const WS_PROXY_MAX_PAYLOAD_BYTES = 16 * 1024;
/** 데몬 연결을 기다리는 동안 쌓아 두는 메시지의 상한(건수·누적 바이트). */
export const WS_PROXY_MAX_PENDING_MESSAGES = 64;
export const WS_PROXY_MAX_PENDING_BYTES = 64 * 1024;

export type ProxyTarget = {
  readonly daemonPort: number;
  readonly token: string;
};

export type CsspickerWsProxyHandle = {
  readonly close: () => void;
};

export type ProxyHandler = (req: IncomingMessage, res: ServerResponse) => boolean;

const headerValue = (value: string | readonly string[] | undefined): string | undefined =>
  typeof value === 'string' ? value : undefined;

const LOOPBACK_HOST_PATTERN = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::([1-9]\d{0,4}))?$/i;

/**
 * `Host` 헤더 값(`이름[:포트]`)이 루프백인지 본다(DNS rebinding 차단).
 * hostname 만 받는 `@csspicker/shared` 의 동명 함수와 다르다. URL 파서는 `127.1`·`0x7f.1` 같은
 * 표기를 루프백으로 정규화해 허용 범위를 넓히므로 쓰지 않는다.
 */
export const isLoopbackHost = (host: string | undefined): boolean => {
  const match = host === undefined ? null : LOOPBACK_HOST_PATTERN.exec(host);
  return match !== null && (match[1] === undefined || Number(match[1]) <= 65_535);
};

/** 로컬 프록시에 대한 요청은 루프백 Host·Origin·Referer만 허용한다(외부 사이트의 우회 호출 차단). */
export const isLoopbackProxyRequestAllowed = (req: IncomingMessage): boolean => {
  const headers = req.headers;
  if (!isLoopbackHost(headerValue(headers.host))) {
    return false;
  }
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

/** LLM 비용이 드는 경로. 루프백 페이지에서 온 근거가 있을 때만 루프백 Origin 을 설정한다. */
const STYLE_PREVIEWS_PATH_PREFIX = '/style-previews/';

/** 데몬 라우터와 같은 경로 해석: 이미 정규화된 pathname 에서 빈 세그먼트를 무시한다. */
const daemonRoutePath = (pathname: string): string =>
  `/${pathname
    .split('/')
    .filter((segment) => segment !== '')
    .join('/')}`;

/**
 * 브라우저의 루프백 페이지가 보낸 근거가 있는지 본다. 헤더 없는 로컬 프로그램이 등록된 LLM 키로
 * 비용을 쓰지 못하게 하는 확인이며, 헤더를 위조하는 비브라우저 프로그램까지 막지는 못한다.
 */
const isFromLoopbackPage = (req: IncomingMessage): boolean => {
  const origin = headerValue(req.headers.origin);
  if (origin !== undefined) {
    return isLoopbackWebOrigin(origin);
  }
  // 브라우저는 same-origin GET 에만 Origin 을 생략한다.
  if (req.method !== 'GET') {
    return false;
  }
  const referer = headerValue(req.headers.referer);
  return (
    (referer !== undefined && isLoopbackReferer(referer)) ||
    (headerValue(req.headers['sec-fetch-site']) === 'same-origin' &&
      isLoopbackWebOrigin(`http://${req.headers.host ?? ''}`))
  );
};

/**
 * 요청 대상(request-target)을 해석하는 유일한 지점. 해석할 수 없으면 null 이며 예외를 던지지 않는다.
 * http(s) 가 아닌 절대 형식(`foo://h/...`)은 `\` 를 `/` 로 정규화하지 않아 데몬의 해석과 달라지므로
 * 프록시 경로에서는 `isWebTarget` 으로 걸러 데몬에 보내지 않는다.
 */
const parseRequestTarget = (req: IncomingMessage): URL | null => {
  try {
    return new URL(req.url ?? '/', `http://${DAEMON_HOST}`);
  } catch {
    return null;
  }
};

const isWebTarget = (url: URL): boolean => url.protocol === 'http:' || url.protocol === 'https:';

const daemonOrigin = (target: ProxyTarget): string => `http://${DAEMON_HOST}:${target.daemonPort}`;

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
    // 데몬은 `//x/...` 의 `x` 를 호스트로 해석해 다른 라우트로 처리하므로 보내지 않는다.
    if (/^[/\\]{2}/.test(rest)) {
      sendJson(res, 400, { error: 'invalid-request' });
      req.resume();
      return;
    }
    const upstreamPath = `${rest.length === 0 ? '/' : rest}${url.search}`;
    const routePath = daemonRoutePath(rest);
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
    // 데몬은 `Origin` 유무로 클라이언트를 구분하므로 패널 요청이 'extension' 으로 분류되게 한다.
    // 패널이 프록시로 쓰지 않는 단기 토큰 발급 경로는 Origin 없이 보내 데몬이 거부하게 둔다.
    if (
      routePath !== AUTH_BOOTSTRAP_PATH &&
      (!routePath.startsWith(STYLE_PREVIEWS_PATH_PREFIX) || isFromLoopbackPage(req))
    ) {
      headers.origin = daemonOrigin(target);
    }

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
      if (res.destroyed) {
        return;
      }
      if (res.headersSent) {
        res.destroy();
        return;
      }
      log?.('proxy: api upstream error');
      sendJson(res, 502, { error: 'daemon-unreachable' });
    });
    // 본문 전송이 끝난 뒤의 연결 종료는 req 의 aborted 로 오지 않으므로 응답의 close 로 판정한다.
    res.once('close', () => {
      if (!res.writableFinished) {
        upstreamReq.destroy();
      }
    });
    req.pipe(upstreamReq);
  };

  return (req, res) => {
    const url = parseRequestTarget(req);
    if (url === null) {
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
    if (!isWebTarget(url)) {
      sendJson(res, 400, { error: 'invalid-request' });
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

export const rejectUpgrade = (socket: Duplex, status: number, statusText: string): void => {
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

const rawDataByteLength = (data: RawData): number =>
  Array.isArray(data)
    ? data.reduce((total, chunk) => total + chunk.byteLength, 0)
    : data.byteLength;

/**
 * `/__csspicker/ws` 업그레이드만 가로채 서버 측 토큰으로 데몬 `/ws`에 브리지한다.
 * 업그레이드된 소켓은 `server.close()` 가 닫지 않으므로 서버를 닫기 전에 반환된 `close()` 를 부른다.
 */
export const attachCsspickerWsProxy = (
  server: Server,
  target: ProxyTarget,
): CsspickerWsProxyHandle => {
  const upstreams = new Set<WebSocket>();
  let closing = false;
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: WS_PROXY_MAX_PAYLOAD_BYTES,
    handleProtocols: (protocols) => (protocols.has(WS_PROTOCOL) ? WS_PROTOCOL : false),
  });

  server.on('upgrade', (req, socket, head) => {
    const url = parseRequestTarget(req);
    if (url === null || url.pathname !== EMBED_PROXY_WS_PATH) {
      return;
    }
    socket.on('error', () => socket.destroy());
    if (!isLoopbackProxyRequestAllowed(req)) {
      rejectUpgrade(socket, 403, 'Forbidden');
      return;
    }
    if (!isWebTarget(url)) {
      rejectUpgrade(socket, 400, 'Bad Request');
      return;
    }
    if (closing) {
      rejectUpgrade(socket, 503, 'Service Unavailable');
      return;
    }
    wss.handleUpgrade(req, socket, head, (client) => {
      const pending: Array<{ readonly data: RawData; readonly isBinary: boolean }> = [];
      let pendingBytes = 0;
      const clearPending = (): void => {
        pending.length = 0;
        pendingBytes = 0;
      };
      const upstream = new WebSocket(
        `ws://${DAEMON_HOST}:${target.daemonPort}${WS_PATH}`,
        [WS_PROTOCOL, `${WS_TOKEN_PROTOCOL_PREFIX}${target.token}`],
        { perMessageDeflate: false, origin: daemonOrigin(target) },
      );
      upstreams.add(upstream);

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
        clearPending();
      });
      upstream.on('message', (data, isBinary) => {
        if (client.readyState === WebSocket.OPEN) {
          client.send(data, { binary: isBinary });
        }
      });
      upstream.on('close', (code, reason) => {
        upstreams.delete(upstream);
        clearPending();
        closeClient(code, reason);
      });
      upstream.on('error', () => {
        clearPending();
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
          const bytes = rawDataByteLength(data);
          if (
            pending.length >= WS_PROXY_MAX_PENDING_MESSAGES ||
            pendingBytes + bytes > WS_PROXY_MAX_PENDING_BYTES
          ) {
            clearPending();
            client.close(1009, 'pending-limit-exceeded');
            upstream.terminate();
            return;
          }
          pending.push({ data, isBinary });
          pendingBytes += bytes;
        }
      });
      client.on('close', (code, reason) => {
        clearPending();
        closeUpstream(code, reason);
      });
      client.on('error', () => {
        clearPending();
        if (
          upstream.readyState === WebSocket.OPEN ||
          upstream.readyState === WebSocket.CONNECTING
        ) {
          upstream.terminate();
        }
      });
    });
  });

  return {
    close: () => {
      if (closing) {
        return;
      }
      closing = true;
      for (const socket of [...wss.clients, ...upstreams]) {
        socket.terminate();
      }
      wss.close();
    },
  };
};
