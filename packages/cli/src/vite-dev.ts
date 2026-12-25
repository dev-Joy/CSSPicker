import { access, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { InlineConfig, Plugin, ViteDevServer } from 'vite';
import type { DevServerHandle } from './dev-types.js';
import { injectEmbedScriptTag } from './html-inject.js';
import {
  attachCsspickerWsProxy,
  createCsspickerProxyHandler,
  type CsspickerWsProxyHandle,
  type ProxyTarget,
} from './proxy.js';

const VITE_CONFIG_NAMES = [
  'vite.config.ts',
  'vite.config.js',
  'vite.config.mts',
  'vite.config.mjs',
];

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

export const detectViteProject = async (cwd: string): Promise<boolean> => {
  for (const name of VITE_CONFIG_NAMES) {
    if (await exists(join(cwd, name))) {
      return true;
    }
  }
  try {
    const raw: unknown = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8'));
    if (typeof raw !== 'object' || raw === null) {
      return false;
    }
    const pkg = raw as {
      dependencies?: Record<string, unknown>;
      devDependencies?: Record<string, unknown>;
    };
    const hasVite = (deps: Record<string, unknown> | undefined): boolean =>
      deps !== undefined && Object.prototype.hasOwnProperty.call(deps, 'vite');
    return hasVite(pkg.dependencies) || hasVite(pkg.devDependencies);
  } catch {
    return false;
  }
};

type CreateServerFn = (config: InlineConfig) => Promise<ViteDevServer>;

const loadProjectCreateServer = async (cwd: string): Promise<CreateServerFn> => {
  const requireFromProject = createRequire(join(cwd, 'package.json'));
  let viteEntry: string;
  try {
    viteEntry = requireFromProject.resolve('vite');
  } catch {
    throw new Error(
      'Vite was not found in this project. Install vite or pass a dev command after "--".',
    );
  }
  const loaded = (await import(pathToFileURL(viteEntry).href)) as {
    createServer?: unknown;
    default?: { createServer?: unknown };
  };
  const createServer = loaded.createServer ?? loaded.default?.createServer;
  if (typeof createServer !== 'function') {
    throw new Error('Failed to load createServer from the project Vite package.');
  }
  return createServer as CreateServerFn;
};

export type StartViteDevOptions = {
  readonly cwd: string;
  readonly port?: number;
  readonly proxyTarget: ProxyTarget;
  readonly logLevel?: 'info' | 'warn' | 'error' | 'silent';
  readonly createServerFn?: CreateServerFn;
};

export const startViteDev = async (options: StartViteDevOptions): Promise<DevServerHandle> => {
  const createServer = options.createServerFn ?? (await loadProjectCreateServer(options.cwd));
  const proxyHandler = createCsspickerProxyHandler(options.proxyTarget);
  let wsProxy: CsspickerWsProxyHandle | undefined;
  const attachWs = (httpServer: Server | null | undefined): void => {
    if (wsProxy === undefined && httpServer !== null && httpServer !== undefined) {
      wsProxy = attachCsspickerWsProxy(httpServer, options.proxyTarget);
    }
  };
  const closeWs = (): void => wsProxy?.close();

  const csspickerPlugin: Plugin = {
    name: 'csspicker:embed',
    apply: 'serve',
    enforce: 'pre',
    transformIndexHtml(html) {
      return injectEmbedScriptTag(html);
    },
    configureServer(server) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (proxyHandler(req, res)) {
          return;
        }
        next();
      });
      attachWs(server.httpServer as unknown as Server | null);
    },
  };

  const inlineConfig: InlineConfig = {
    root: options.cwd,
    ...(options.logLevel === undefined ? {} : { logLevel: options.logLevel }),
    ...(options.port === undefined ? {} : { server: { port: options.port, strictPort: false } }),
    plugins: [csspickerPlugin],
  };

  let server: ViteDevServer;
  try {
    server = await createServer(inlineConfig);
  } catch (error) {
    throw new Error(
      `Failed to start Vite dev server: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }

  attachWs(server.httpServer as unknown as Server | null);
  try {
    await server.listen();
  } catch (error) {
    closeWs();
    try {
      await server.close();
    } catch {
      // ignore
    }
    throw new Error(
      `Failed to start Vite dev server: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }
  attachWs(server.httpServer as unknown as Server | null);

  const address = server.httpServer?.address();
  const actualPort =
    typeof address === 'object' && address !== null ? address.port : (options.port ?? 5173);

  let resolveClosed: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    resolveClosed = resolve;
  });
  const httpServer = server.httpServer as unknown as
    | (Server & { once?: (event: string, listener: () => void) => void })
    | null;
  httpServer?.once?.('close', () => resolveClosed());

  let closePromise: Promise<void> | null = null;
  const close = (): Promise<void> => {
    closeWs();
    closePromise ??= server
      .close()
      .catch(() => {})
      .finally(() => resolveClosed());
    return closePromise;
  };

  return {
    port: actualPort,
    url: `http://localhost:${actualPort}/`,
    closed,
    close,
  };
};
