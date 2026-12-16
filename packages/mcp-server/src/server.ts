import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createDaemonClient, type FetchFn } from './daemon-client.js';
import type { Logger } from './logger.js';
import type { RuntimeDiscoveryDeps } from './runtime-discovery.js';
import { registerTools } from './tools.js';

declare const __CSSPICKER_VERSION__: string | undefined;

// FR-13 — CSSPicker MCP stdio 프록시 서버 조립(전송 계층은 index.ts·테스트가 연결)
export const MCP_SERVER_NAME = 'csspicker';

export const readMcpServerVersion = (): string => {
  if (typeof __CSSPICKER_VERSION__ === 'string') {
    return __CSSPICKER_VERSION__;
  }
  const raw: unknown = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  );
  const version = (raw as { version?: unknown }).version;
  return typeof version === 'string' ? version : '0.0.0';
};

export type CreateCssPickerMcpServerOptions = {
  readonly homeDir: string;
  readonly fetchFn?: FetchFn;
  readonly timeoutMs?: number;
  readonly logger?: Logger;
  readonly discovery?: Partial<RuntimeDiscoveryDeps>;
  readonly version?: string;
};

export const createCssPickerMcpServer = (options: CreateCssPickerMcpServerOptions): McpServer => {
  const server = new McpServer({
    name: MCP_SERVER_NAME,
    version: options.version ?? readMcpServerVersion(),
  });
  const client = createDaemonClient(options);
  registerTools(server, client, options.logger);
  return server;
};
