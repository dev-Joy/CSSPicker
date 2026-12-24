import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { LATEST_PROTOCOL_VERSION } from '@modelcontextprotocol/sdk/types.js';
import { startTestDaemon, type TestDaemon } from '../../daemon/src/testing/daemon-harness.js';
import { createTempHome, removeTempHome } from './testing/mcp-test-utils.js';
import { TOOL_NAMES } from './tools.js';

// AC-10 — 빌드 산출 dist/index.js 를 stdio 로 실행: stdout 은 JSON-RPC 만, 토큰 0건(임시 HOME)
const DIST_ENTRY = fileURLToPath(new URL('../dist/index.js', import.meta.url));

type JsonRpcMessage = { jsonrpc: string; id?: number; result?: unknown; error?: unknown };

describe('stdio entry (dist/index.js)', () => {
  let home: string | undefined;
  let daemon: TestDaemon | undefined;
  let child: ChildProcessWithoutNullStreams | undefined;
  afterEach(async () => {
    child?.kill();
    child = undefined;
    await daemon?.stop();
    daemon = undefined;
    if (home !== undefined) {
      removeTempHome(home);
      home = undefined;
    }
  });

  it.skipIf(!existsSync(DIST_ENTRY))(
    'speaks only JSON-RPC on stdout and never prints the token',
    async () => {
      home = createTempHome();
      daemon = await startTestDaemon({ homeDir: home });
      const proc = spawn(process.execPath, [DIST_ENTRY], {
        env: { ...process.env, HOME: home, USERPROFILE: home },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      child = proc;
      let stdout = '';
      let stderr = '';
      const messages: JsonRpcMessage[] = [];
      const waiters = new Map<number, (message: JsonRpcMessage) => void>();
      proc.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf8');
      });
      proc.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf8');
        const complete = stdout.slice(0, stdout.lastIndexOf('\n') + 1);
        const lines = complete.split('\n').filter((line) => line.length > 0);
        for (const line of lines.slice(messages.length)) {
          const message = JSON.parse(line) as JsonRpcMessage;
          messages.push(message);
          if (message.id !== undefined) {
            waiters.get(message.id)?.(message);
          }
        }
      });
      const send = (message: Record<string, unknown>): void => {
        proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`);
      };
      const request = (id: number, method: string, params: unknown): Promise<JsonRpcMessage> =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`timed out: ${method}`)), 15_000);
          waiters.set(id, (message) => {
            clearTimeout(timer);
            resolve(message);
          });
          send({ id, method, params });
        });

      const init = await request(1, 'initialize', {
        protocolVersion: LATEST_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'stdio-test', version: '0.0.0' },
      });
      expect(init.error).toBeUndefined();
      send({ method: 'notifications/initialized' });
      const list = await request(2, 'tools/list', {});
      const tools = (list.result as { tools: Array<{ name: string }> }).tools;
      expect(tools.map((tool) => tool.name).sort()).toEqual([...TOOL_NAMES].sort());
      const call = await request(3, 'tools/call', {
        name: 'list_pending_changes',
        arguments: { claim: true },
      });
      expect(call.result).toMatchObject({ structuredContent: { changes: [] } });
      expect((call.result as { isError?: boolean }).isError).toBeUndefined();

      proc.stdin.end();
      await new Promise<void>((resolve) => {
        if (proc.exitCode !== null) {
          resolve();
          return;
        }
        proc.once('exit', () => resolve());
        setTimeout(() => {
          proc.kill();
        }, 2_000);
      });

      const lines = stdout.split('\n').filter((line) => line.length > 0);
      expect(lines.length).toBeGreaterThanOrEqual(3);
      for (const line of lines) {
        expect((JSON.parse(line) as JsonRpcMessage).jsonrpc).toBe('2.0');
      }
      expect(stdout.endsWith('\n')).toBe(true);
      expect(stdout).not.toContain(daemon.handle.token);
      expect(stderr).not.toContain(daemon.handle.token);
      expect(stderr).toContain('[csspicker-mcp]');
    },
    20_000,
  );
});
