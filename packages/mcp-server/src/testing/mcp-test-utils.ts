import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import {
  McpToolErrorSchema,
  PAIRING_TOKEN_FILE_NAME,
  RUNTIME_DIR_NAME,
  RUNTIME_FILE_NAME,
  type McpToolError,
} from '@csspicker/shared';

// 테스트 전용(빌드 제외): 임시 홈·runtime.json 위조·pairing-token 주입·SDK in-memory 클라이언트
export const createTempHome = (): string => mkdtempSync(join(tmpdir(), 'csspicker-mcp-'));

export const removeTempHome = (dir: string): void => {
  rmSync(dir, { recursive: true, force: true });
};

export const writeRuntimeJson = (homeDir: string, data: unknown): string => {
  const dir = join(homeDir, RUNTIME_DIR_NAME);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, RUNTIME_FILE_NAME);
  writeFileSync(path, typeof data === 'string' ? data : `${JSON.stringify(data)}\n`, {
    mode: 0o600,
  });
  return path;
};

/** ~/.csspicker/pairing-token 을 0600 으로 기록한다(기본값은 64자 hex). */
export const writePairingToken = (homeDir: string, token: string = FAKE_TOKEN): string => {
  const dir = join(homeDir, RUNTIME_DIR_NAME);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, PAIRING_TOKEN_FILE_NAME);
  writeFileSync(path, `${token}\n`, { mode: 0o600 });
  return path;
};

/** 64자 hex 형태의 가짜 영속 토큰. */
export const FAKE_TOKEN = 'f'.repeat(64);

export type ConnectedClient = {
  readonly client: Client;
  call(name: string, args?: Record<string, unknown>): Promise<CallToolResult>;
  close(): Promise<void>;
};

export const connectClient = async (server: McpServer): Promise<ConnectedClient> => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'csspicker-mcp-test', version: '0.0.0' });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    call: async (name, args) =>
      (await client.callTool({
        name,
        ...(args === undefined ? {} : { arguments: args }),
      })) as CallToolResult,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
};

export const firstText = (result: CallToolResult): string => {
  const item = result.content.find((entry) => entry.type === 'text');
  if (item === undefined || item.type !== 'text') {
    throw new Error('tool result has no text content');
  }
  return item.text;
};

export const toolError = (result: CallToolResult): McpToolError => {
  if (result.isError !== true) {
    throw new Error(`expected an error result, got ${firstText(result)}`);
  }
  return McpToolErrorSchema.parse(JSON.parse(firstText(result)));
};
