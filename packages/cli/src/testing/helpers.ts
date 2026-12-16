import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { WebSocketServer } from 'ws';
import { TOKEN_HEADER, WS_PATH, WS_PROTOCOL, WS_TOKEN_PROTOCOL_PREFIX } from '@csspicker/shared';

export type Capture = {
  write(chunk: string | Uint8Array): unknown;
  text(): string;
};

export const createCapture = (): Capture => {
  const chunks: string[] = [];
  return {
    write(chunk) {
      chunks.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'));
      return true;
    },
    text() {
      return chunks.join('');
    },
  };
};

export const getFreePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const probe = createNetServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      if (address === null || typeof address === 'string') {
        probe.close();
        reject(new Error('failed to allocate a port'));
        return;
      }
      const { port } = address;
      probe.close(() => resolve(port));
    });
  });

export type RunningServer = {
  readonly port: number;
  readonly server: ReturnType<typeof createServer>;
  close(): Promise<void>;
};

export const listenHttp = async (
  handler: (req: IncomingMessage, res: ServerResponse) => void,
  port = 0,
): Promise<RunningServer> => {
  const server = createServer(handler);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  const actualPort = typeof address === 'object' && address !== null ? address.port : port;
  return {
    port: actualPort,
    server,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
};

export type FakeDaemon = {
  readonly port: number;
  readonly token: string;
  readonly requests: Array<{
    readonly method: string;
    readonly url: string;
    readonly headers: IncomingMessage['headers'];
    readonly body: string;
  }>;
  readonly wsConnections: Array<{
    readonly protocols: string | undefined;
    readonly origin: string | undefined;
  }>;
  close(): Promise<void>;
};

export const startFakeDaemon = async (
  options: {
    readonly token?: string;
    readonly inspectorBody?: string;
  } = {},
): Promise<FakeDaemon> => {
  const token = options.token ?? 'a'.repeat(64);
  const inspectorBody = options.inspectorBody ?? '/* inspector */\n';
  const requests: FakeDaemon['requests'] = [];
  const wsConnections: FakeDaemon['wsConnections'] = [];

  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      requests.push({
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        headers: req.headers,
        body,
      });
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/inspector.js') {
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Length': String(Buffer.byteLength(inspectorBody)),
        });
        res.end(inspectorBody);
        return;
      }
      if (url.pathname === '/health') {
        if (req.headers[TOKEN_HEADER] === undefined) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'unauthorized' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            service: 'csspicker-daemon',
            version: '0.1.0',
            pendingCount: 0,
            claimedCount: 0,
          }),
        );
        return;
      }
      if (url.pathname === '/unauthorized') {
        res.writeHead(401, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ error: 'unauthorized', repairRequired: true }));
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': 'http://localhost:3000',
      });
      res.end(
        JSON.stringify({
          method: req.method,
          path: url.pathname,
          search: url.search,
          body,
          hasToken: req.headers[TOKEN_HEADER] !== undefined,
          tokenMatches: req.headers[TOKEN_HEADER] === token,
        }),
      );
    });
  });

  const wss = new WebSocketServer({
    noServer: true,
    handleProtocols: (protocols) => (protocols.has(WS_PROTOCOL) ? WS_PROTOCOL : false),
  });
  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    if (pathname !== WS_PATH) {
      socket.destroy();
      return;
    }
    const protocolHeader = req.headers['sec-websocket-protocol'];
    const protocols = typeof protocolHeader === 'string' ? protocolHeader : undefined;
    if (
      protocols === undefined ||
      !protocols.split(',').some((item) => item.trim().startsWith(WS_TOKEN_PROTOCOL_PREFIX))
    ) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }
    wsConnections.push({
      protocols,
      origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
    });
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.on('message', (data) => {
        ws.send(`echo:${String(data)}`);
      });
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  const port = typeof address === 'object' && address !== null ? address.port : 0;
  return {
    port,
    token,
    requests,
    wsConnections,
    close: async () => {
      for (const client of wss.clients) {
        client.terminate();
      }
      wss.close();
      await new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      });
    },
  };
};
