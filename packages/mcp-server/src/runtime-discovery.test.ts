import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DAEMON_START_HINT } from './errors.js';
import { isPidAlive, loadRuntime, runtimeFilePath } from './runtime-discovery.js';
import {
  FAKE_TOKEN,
  createTempHome,
  removeTempHome,
  writeRuntimeJson,
} from './testing/mcp-test-utils.js';

describe('loadRuntime (§6.4.3 · E-17 · E-21)', () => {
  let home: string;
  beforeEach(() => {
    home = createTempHome();
  });
  afterEach(() => {
    removeTempHome(home);
  });

  const expectNotRunning = (result: ReturnType<typeof loadRuntime>): string => {
    if (result.ok) {
      throw new Error('expected daemon-not-running');
    }
    expect(result.error.code).toBe('daemon-not-running');
    expect(result.error.hint).toBe(DAEMON_START_HINT);
    expect(result.error.message).not.toContain(FAKE_TOKEN);
    return result.error.message;
  };

  it('returns the runtime file when present and the pid is alive', () => {
    writeRuntimeJson(home, { pid: process.pid, port: 45678, token: FAKE_TOKEN });
    expect(loadRuntime(home)).toEqual({
      ok: true,
      runtime: { pid: process.pid, port: 45678, token: FAKE_TOKEN },
    });
  });

  it('missing runtime.json → daemon-not-running', () => {
    expect(expectNotRunning(loadRuntime(home))).toContain('not found');
  });

  it('invalid JSON or schema mismatch → daemon-not-running without leaking contents', () => {
    writeRuntimeJson(home, `{ "token": "${FAKE_TOKEN}"`);
    expect(expectNotRunning(loadRuntime(home))).toContain('not valid JSON');
    writeRuntimeJson(home, { pid: process.pid, port: 0, token: FAKE_TOKEN });
    expect(expectNotRunning(loadRuntime(home))).toContain('schema');
  });

  it('stale runtime.json (pid not alive) → daemon-not-running', () => {
    writeRuntimeJson(home, { pid: 424242, port: 45678, token: FAKE_TOKEN });
    expect(expectNotRunning(loadRuntime(home, { isPidAlive: () => false }))).toContain('stale');
  });

  it('unreadable file → daemon-not-running with the error code', () => {
    const result = loadRuntime(home, {
      readFile: () => {
        throw Object.assign(new Error('denied'), { code: 'EACCES' });
      },
    });
    expect(expectNotRunning(result)).toContain('EACCES');
  });

  it('rejects a relative homeDir', () => {
    expect(() => runtimeFilePath('relative/home')).toThrow('absolute');
  });

  it('isPidAlive detects the current process and rejects invalid pids', () => {
    expect(isPidAlive(process.pid)).toBe(true);
    expect(isPidAlive(0)).toBe(false);
    expect(isPidAlive(-1)).toBe(false);
  });
});
