import assert from 'node:assert/strict';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { stringEnv } from '../support/env';
import { repoRoot } from '../support/paths';

const EXPECTED_TOOLS = [
  'clear_preview',
  'get_preview_status',
  'get_screenshot',
  'list_pending_changes',
  'mark_changes_applied',
  'preview_styles',
  'release_changes',
  'renew_changes',
] as const;

export type McpClient = {
  readonly client: Client;
  readonly toolNames: readonly string[];
  callTool<T>(name: string, args: Record<string, unknown>): Promise<T>;
  close(): Promise<void>;
};

export const connectMcpClient = async (options: {
  readonly home: string;
}): Promise<McpClient> => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(repoRoot, 'packages/mcp-server/dist/index.js')],
    env: { ...stringEnv(), HOME: options.home, USERPROFILE: options.home },
    stderr: 'pipe',
    cwd: repoRoot,
  });
  const client = new Client({ name: 'csspicker-e2e', version: '0.0.0' }, { capabilities: {} });

  try {
    await client.connect(transport);
    const listed = await client.listTools();
    const toolNames = listed.tools.map((tool) => tool.name).sort();
    assert.deepEqual(
      toolNames,
      [...EXPECTED_TOOLS],
      'MCP tool list must expose exactly the eight CSSPicker tools (spec §6.5)',
    );

    return {
      client,
      toolNames,
      callTool: async <T>(name: string, args: Record<string, unknown>): Promise<T> => {
        const result = await client.callTool({ name, arguments: args });
        const record = result as unknown as {
          isError?: boolean;
          structuredContent?: unknown;
          content?: Array<{ type: string; text?: string }>;
        };
        if (record.isError === true) {
          throw new Error(`MCP tool ${name} returned an error: ${record.content?.[0]?.text ?? ''}`);
        }
        if (record.structuredContent === undefined) {
          throw new Error(`MCP tool ${name} returned no structuredContent`);
        }
        return record.structuredContent as T;
      },
      close: async () => {
        await client.close().catch(() => undefined);
      },
    };
  } catch (error) {
    await client.close().catch(() => undefined);
    throw new Error(
      `MCP stdio client failed (stdout must carry JSON-RPC only — spec §7 X-11): ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  }
};
