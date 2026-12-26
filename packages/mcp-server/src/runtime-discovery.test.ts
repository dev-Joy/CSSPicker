import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DAEMON_START_HINT } from './errors.js';
import {
  isPidAlive,
  loadRuntime,
  pairingTokenFilePath,
  runtimeFilePath,
} from './runtime-discovery.js';
import {
  FAKE_TOKEN,
  createTempHome,
  removeTempHome,
  writePairingToken,
  writeRuntimeJson,
} from './testing/mcp-test-utils.js';

describe('loadRuntime (§6.4.3 · §6.5-5 · E-17 · E-21)', () => {
  let home: string;
  beforeEach(() => {
    home = createTempHome();
  });
  afterEach(() => {
    removeTempHome(home);
  });

  const expectNotRunning = (result: Awaited<ReturnType<typeof loadRuntime>>): string => {
    if (result.ok) {
      throw new Error('expected daemon-not-running');
    }
    expect(result.error.code).toBe('daemon-not-running');
    expect(result.error.hint).toBe(DAEMON_START_HINT);
    expect(result.error.message).not.toContain(FAKE_TOKEN);
    return result.error.message;
  };

  it('reads { pid, port, version } and the token from pairing-token', async () => {
    writeRuntimeJson(home, { pid: process.pid, port: 45678, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    expect(await loadRuntime(home)).toEqual({
      ok: true,
      runtime: { pid: process.pid, port: 45678, version: '0.1.0' },
      token: FAKE_TOKEN,
    });
  });

  it('missing runtime.json → daemon-not-running', async () => {
    writePairingToken(home, FAKE_TOKEN);
    expect(expectNotRunning(await loadRuntime(home))).toContain('not found');
  });

  it('invalid JSON or schema mismatch → daemon-not-running without leaking contents', async () => {
    writePairingToken(home, FAKE_TOKEN);
    writeRuntimeJson(home, `{ "token": "${FAKE_TOKEN}"`);
    expect(expectNotRunning(await loadRuntime(home))).toContain('not valid JSON');
    writeRuntimeJson(home, { pid: process.pid, port: 0, version: '0.1.0' });
    expect(expectNotRunning(await loadRuntime(home))).toContain('schema');
  });

  it('never reads the token from runtime.json (missing pairing-token → daemon-not-running)', async () => {
    writeRuntimeJson(home, {
      pid: process.pid,
      port: 45678,
      version: '0.1.0',
      token: FAKE_TOKEN,
    });
    expect(expectNotRunning(await loadRuntime(home))).toContain('pairing token');
  });

  it('stale runtime.json (pid not alive) → daemon-not-running', async () => {
    writeRuntimeJson(home, { pid: 424242, port: 45678, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    expect(expectNotRunning(await loadRuntime(home, { isPidAlive: () => false }))).toContain(
      'stale',
    );
  });

  it('unreadable file → daemon-not-running with the error code', async () => {
    const result = await loadRuntime(home, {
      readFile: async () => {
        throw Object.assign(new Error('denied'), { code: 'EACCES' });
      },
    });
    expect(expectNotRunning(result)).toContain('EACCES');
  });

  it('rejects a relative homeDir', () => {
    expect(() => runtimeFilePath('relative/home')).toThrow('absolute');
    expect(() => pairingTokenFilePath('relative/home')).toThrow('absolute');
  });

  it('isPidAlive detects the current process and rejects invalid pids', () => {
    expect(isPidAlive(process.pid)).toBe(true);
    expect(isPidAlive(0)).toBe(false);
    expect(isPidAlive(-1)).toBe(false);
  });
});
