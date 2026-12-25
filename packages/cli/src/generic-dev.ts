import { spawn, type ChildProcess } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import {
  createServer,
  request as nodeHttpRequest,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { connect as netConnect } from 'node:net';
import type { Duplex } from 'node:stream';
import { join } from 'node:path';
import { DAEMON_HOST } from '@csspicker/shared';
import type { CliEnv, CliStream, DevServerHandle } from './dev-types.js';
import { injectEmbedScriptTag } from './html-inject.js';
import { sendJson } from './http-utils.js';
import { redactTokenShapes } from './redact.js';
import {
  EMBED_PROXY_WS_PATH,
  attachCsspickerWsProxy,
  createCsspickerProxyHandler,
  isLoopbackHost,
  rejectUpgrade,
  type ProxyTarget,
} from './proxy.js';

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

export const detectGenericDevCommand = async (cwd: string): Promise<string[]> => {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8'));
  } catch {
    throw new Error(
      'No package.json found. Pass a dev command after "--", e.g. csspicker -- npm run dev',
    );
  }
  const scripts =
    typeof raw === 'object' &&
    raw !== null &&
    typeof (raw as { scripts?: unknown }).scripts === 'object'
      ? ((raw as { scripts?: Record<string, unknown> }).scripts ?? {})
      : {};
  const script =
    typeof scripts.dev === 'string' && scripts.dev.trim().length > 0
      ? 'dev'
      : typeof scripts.start === 'string' && scripts.start.trim().length > 0
        ? 'start'
        : null;
  if (script === null) {
    throw new Error(
      'No "dev" or "start" script found in package.json. Pass a dev command after "--".',
    );
  }
  const [pnpmLock, yarnLock, bunLock, bunLockBinary, npmLock] = await Promise.all([
    exists(join(cwd, 'pnpm-lock.yaml')),
    exists(join(cwd, 'yarn.lock')),
    exists(join(cwd, 'bun.lock')),
    exists(join(cwd, 'bun.lockb')),
    exists(join(cwd, 'package-lock.json')),
  ]);
  if (pnpmLock) {
    return ['pnpm', 'run', script];
  }
  if (yarnLock) {
    return ['yarn', script];
  }
  if (bunLock || bunLockBinary) {
    return ['bun', 'run', script];
  }
  if (npmLock) {
    return ['npm', 'run', script];
  }
  return ['npm', 'run', script];
};

const getFreePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, DAEMON_HOST, () => {
      const address = probe.address();
      if (address === null || typeof address === 'string') {
        probe.close();
        reject(new Error('failed to allocate a local port'));
        return;
      }
      const { port } = address;
      probe.close(() => resolve(port));
    });
  });

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const canConnect = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = netConnect({ host: DAEMON_HOST, port });
    const finish = (ok: boolean): void => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(300, () => finish(false));
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const copyHeaders = (headers: IncomingHttpHeaders): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(lower)) {
      continue;
    }
    out[lower] = Array.isArray(value) ? value.join(', ') : value;
  }
  return out;
};

const rewriteUpstreamHeaders = (
  headers: Record<string, string>,
  upstreamPort: number,
): Record<string, string> => {
  headers['host'] = `${DAEMON_HOST}:${upstreamPort}`;
  headers['accept-encoding'] = 'identity';
  if (headers['origin'] !== undefined) {
    headers['origin'] = `http://${DAEMON_HOST}:${upstreamPort}`;
  }
  return headers;
};

const filterUpstreamResponseHeaders = (
  headers: IncomingHttpHeaders,
): Record<string, string | string[]> => {
  const out: Record<string, string | string[]> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }
    if (HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
      continue;
    }
    out[key] = value;
  }
  return out;
};

export type StartGenericDevOptions = {
  readonly cwd: string;
  readonly env: CliEnv;
  readonly proxyTarget: ProxyTarget;
  readonly command: readonly string[];
  readonly frontPort?: number;
  readonly targetPort?: number;
  readonly stdout?: CliStream;
  readonly stderr?: CliStream;
  readonly spawnFn?: typeof spawn;
  readonly readinessTimeoutMs?: number;
};

const DEFAULT_FRONT_PORT = 3000;
const DEFAULT_READINESS_TIMEOUT_MS = 60_000;

export const startGenericDev = async (
  options: StartGenericDevOptions,
): Promise<DevServerHandle> => {
  if (options.command.length === 0) {
    throw new Error('A dev command is required.');
  }
  const frontPort = options.frontPort ?? DEFAULT_FRONT_PORT;
  let upstreamPort = options.targetPort ?? (await getFreePort());
  if (upstreamPort === frontPort) {
    if (options.targetPort !== undefined) {
      throw new Error('--target-port must differ from --port.');
    }
    upstreamPort = await getFreePort();
  }

  const spawnFn = options.spawnFn ?? spawn;
  const childEnv: Record<string, string | undefined> = {
    ...options.env,
    PORT: String(upstreamPort),
    HOST: DAEMON_HOST,
    BROWSER: 'none',
  };
  let child: ChildProcess;
  try {
    child = spawnFn(options.command[0] ?? '', options.command.slice(1), {
      cwd: options.cwd,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
  } catch (error) {
    throw new Error(
      `Failed to start dev command: ${error instanceof Error ? error.message : 'spawn failed'}`,
    );
  }

  let stderrText = '';
  child.stdout?.on('data', (chunk: string | Buffer) => {
    options.stdout?.write(chunk);
  });
  child.stderr?.on('data', (chunk: string | Buffer) => {
    const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    if (stderrText.length < 4_000) {
      stderrText += text;
    }
    options.stderr?.write(chunk);
  });

  const childState: {
    exitInfo: { readonly code: number | null; readonly signal: NodeJS.Signals | null } | null;
    spawnError: Error | null;
  } = { exitInfo: null, spawnError: null };
  child.once('exit', (code, signal) => {
    childState.exitInfo = { code, signal };
  });
  child.once('error', (error) => {
    childState.spawnError = error;
  });

  const proxyHandler = createCsspickerProxyHandler(options.proxyTarget);
  const tunnels = new Set<Duplex>();

  const handleUpstreamHttp = (req: IncomingMessage, res: ServerResponse): void => {
    // 아래에서 Host 를 바꿔 보내므로 개발 서버의 Host 검사를 대신해 먼저 확인한다.
    if (!isLoopbackHost(req.headers.host)) {
      sendJson(res, 403, { error: 'forbidden' });
      req.resume();
      return;
    }
    const headers = rewriteUpstreamHeaders(copyHeaders(req.headers), upstreamPort);

    let upstreamReq;
    try {
      upstreamReq = nodeHttpRequest(
        {
          hostname: DAEMON_HOST,
          port: upstreamPort,
          method: req.method ?? 'GET',
          path: req.url ?? '/',
          headers,
          agent: false,
        },
        (upstreamRes) => {
          const status = upstreamRes.statusCode ?? 502;
          const contentType = String(upstreamRes.headers['content-type'] ?? '').toLowerCase();
          const contentEncoding = String(
            upstreamRes.headers['content-encoding'] ?? '',
          ).toLowerCase();
          const shouldInject =
            status === 200 &&
            req.method !== 'HEAD' &&
            contentType.includes('text/html') &&
            (contentEncoding === '' || contentEncoding === 'identity');

          if (!shouldInject) {
            if (!res.headersSent) {
              res.writeHead(status, filterUpstreamResponseHeaders(upstreamRes.headers));
            }
            upstreamRes.pipe(res);
            upstreamRes.on('error', () => res.destroy());
            return;
          }

          const chunks: Buffer[] = [];
          upstreamRes.on('data', (chunk: Buffer) => chunks.push(chunk));
          upstreamRes.on('error', () => {
            if (!res.headersSent) {
              sendJson(res, 502, { error: 'upstream-unreachable' });
            } else {
              res.destroy();
            }
          });
          upstreamRes.on('end', () => {
            const html = Buffer.concat(chunks).toString('utf8');
            const injected = injectEmbedScriptTag(html);
            const body = Buffer.from(injected, 'utf8');
            const responseHeaders = filterUpstreamResponseHeaders(upstreamRes.headers);
            delete responseHeaders['content-length'];
            delete responseHeaders['transfer-encoding'];
            delete responseHeaders['content-encoding'];
            responseHeaders['content-length'] = String(body.length);
            if (!res.headersSent) {
              res.writeHead(status, responseHeaders);
              res.end(body);
            }
          });
        },
      );
    } catch {
      sendJson(res, 502, { error: 'upstream-unreachable' });
      return;
    }
    upstreamReq.on('error', () => {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      sendJson(res, 502, { error: 'upstream-unreachable' });
    });
    req.on('aborted', () => upstreamReq.destroy());
    req.pipe(upstreamReq);
  };

  const server = createServer((req, res) => {
    if (proxyHandler(req, res)) {
      return;
    }
    handleUpstreamHttp(req, res);
  });
  server.on('clientError', (_error, socket) => socket.destroy());
  const wsProxy = attachCsspickerWsProxy(server, options.proxyTarget);

  server.on('upgrade', (req, socket, head) => {
    let pathname: string;
    try {
      pathname = new URL(req.url ?? '/', `http://${DAEMON_HOST}`).pathname;
    } catch {
      socket.destroy();
      return;
    }
    if (pathname === EMBED_PROXY_WS_PATH) {
      return;
    }
    if (!isLoopbackHost(req.headers.host)) {
      socket.on('error', () => socket.destroy());
      rejectUpgrade(socket, 403, 'Forbidden');
      return;
    }
    const upstreamSocket = netConnect({ host: DAEMON_HOST, port: upstreamPort });
    tunnels.add(socket);
    tunnels.add(upstreamSocket);
    const cleanup = (): void => {
      tunnels.delete(socket);
      tunnels.delete(upstreamSocket);
    };
    socket.on('close', cleanup);
    upstreamSocket.on('close', cleanup);
    socket.on('error', () => {
      upstreamSocket.destroy();
      socket.destroy();
    });
    upstreamSocket.on('error', () => {
      socket.destroy();
    });
    upstreamSocket.on('connect', () => {
      const rawPath = req.url ?? '/';
      const headers = rewriteUpstreamHeaders(copyHeaders(req.headers), upstreamPort);
      delete headers['accept-encoding'];
      const lines = [`${req.method ?? 'GET'} ${rawPath} HTTP/${req.httpVersion}`];
      for (const [key, value] of Object.entries(headers)) {
        lines.push(`${key}: ${value}`);
      }
      upstreamSocket.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (head.length > 0) {
        upstreamSocket.write(head);
      }
      socket.pipe(upstreamSocket);
      upstreamSocket.pipe(socket);
    });
  });

  let closing: Promise<void> | null = null;
  let resolveClosed: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    resolveClosed = resolve;
  });

  const close = (): Promise<void> => {
    closing ??= (async () => {
      for (const tunnel of [...tunnels]) {
        tunnel.destroy();
      }
      tunnels.clear();
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      wsProxy.close();
      server.closeAllConnections();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
      resolveClosed();
    })();
    return closing;
  };

  const closeOnFailure = async (): Promise<void> => {
    try {
      await close();
    } catch {
      // ignore
    }
  };

  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => {
        reject(new Error(`Failed to listen on ${DAEMON_HOST}:${frontPort}: ${error.message}`));
      };
      server.once('error', onError);
      server.listen(frontPort, DAEMON_HOST, () => {
        server.off('error', onError);
        resolve();
      });
    });
  } catch (error) {
    try {
      child.kill('SIGTERM');
    } catch {
      // ignore
    }
    throw error;
  }

  const readinessTimeoutMs = options.readinessTimeoutMs ?? DEFAULT_READINESS_TIMEOUT_MS;
  const deadline = Date.now() + readinessTimeoutMs;
  for (;;) {
    if (childState.spawnError !== null) {
      await closeOnFailure();
      throw new Error(`Failed to start dev command: ${childState.spawnError.message}`);
    }
    if (childState.exitInfo !== null) {
      await closeOnFailure();
      const info = childState.exitInfo;
      const reason =
        info.signal !== null ? `signal ${info.signal}` : `code ${info.code ?? 'unknown'}`;
      const summary = redactTokenShapes(stderrText).trim();
      throw new Error(
        `Dev command exited before becoming ready (${reason})${summary.length > 0 ? `: ${summary.slice(-1_000)}` : ''}`,
      );
    }
    if (await canConnect(upstreamPort)) {
      break;
    }
    if (Date.now() >= deadline) {
      await closeOnFailure();
      throw new Error(
        `Timed out waiting for the dev command to listen on port ${upstreamPort}. If it uses a fixed port, pass --target-port <port>.`,
      );
    }
    await sleep(100);
  }

  child.once('exit', () => {
    void close();
  });

  return {
    port: frontPort,
    url: `http://localhost:${frontPort}/`,
    closed,
    close,
  };
};
