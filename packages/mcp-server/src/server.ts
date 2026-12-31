import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createDaemonClient, type FetchFn } from './daemon-client.js';
import type { Logger } from './logger.js';
import type { RuntimeDiscoveryDeps } from './runtime-discovery.js';
import { registerTools } from './tools.js';
import type { ZloomDetectorDeps } from './zloom-detector.js';

declare const __CSSPICKER_VERSION__: string | undefined;

// FR-13 — CSSPicker MCP stdio 프록시 서버 조립(전송 계층은 index.ts·테스트가 연결)
export const MCP_SERVER_NAME = 'csspicker';

// INT-20261231-155156 — 중립적 확인 우선 규칙(정적 문구만, D-06③)
export const MCP_SERVER_INSTRUCTIONS = [
  'When list_pending_changes returns workflowHint with confirmBeforeApply: true, do not modify source files immediately.',
  'First ask the user whether to (a) apply the code changes directly or (b) create an intent with workflowHint.suggestedSkill (for example, /z-intent-create).',
  'If the user chooses intent creation, after the intent is created call mark_changes_applied with ids: [] and skipped: [{ id, reason: "<skipReasonPrefix><INT-ID>" }] (include claimToken when claimed) to close those pending items.',
  'If workflowHint is absent, follow the standard apply workflow.',
].join(' ');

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
  readonly zloomDetector?: Partial<ZloomDetectorDeps>;
  readonly version?: string;
};

export const createCssPickerMcpServer = (options: CreateCssPickerMcpServerOptions): McpServer => {
  const server = new McpServer(
    {
      name: MCP_SERVER_NAME,
      version: options.version ?? readMcpServerVersion(),
    },
    { instructions: MCP_SERVER_INSTRUCTIONS },
  );
  const client = createDaemonClient(options);
  registerTools(server, client, options.logger, options.zloomDetector);
  return server;
};
