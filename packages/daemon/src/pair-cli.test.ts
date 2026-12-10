import { writeFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { runPairCli } from './pair-cli.js';
import { writeRuntimeFile } from './runtime-file.js';
import { pairingTokenFilePath } from './token.js';
import {
  createTempHome,
  getFreePort,
  removeTempHome,
  startTestDaemon,
  type TestDaemon,
} from './testing/daemon-harness.js';

describe('runPairCli (§6.4.3 · E-28)', () => {
  let daemon: TestDaemon | undefined;
  let home: string | undefined;
  const cleanups: Array<() => Promise<void> | void> = [];

  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
    for (const cleanup of cleanups.splice(0)) {
      await cleanup();
    }
    if (home !== undefined) {
      removeTempHome(home);
      home = undefined;
    }
  });

  const newHome = async (): Promise<string> => {
    home = await createTempHome();
    return home;
  };

  const run = (
    homeDir: string,
    isTTY: boolean,
  ): { code: Promise<number>; stdout: string[]; stderr: string[] } => {
    const stdout: string[] = [];
    const stderr: string[] = [];
    const code = runPairCli({
      homeDir,
      isTTY,
      write: (text) => stdout.push(text),
      writeErr: (text) => stderr.push(text),
    });
    return { code, stdout, stderr };
  };

  it('prints the /pair?code= URL to a TTY and the code is redeemable once', async () => {
    const homeDir = await newHome();
    daemon = await startTestDaemon({ homeDir });
    const { code, stdout, stderr } = run(homeDir, true);
    expect(await code).toBe(0);
    expect(stderr).toEqual([]);
    const output = stdout.join('');
    expect(output).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/pair\?code=[0-9a-f]+\n$/);
    expect(output).not.toContain(daemon.handle.token);

    const url = output.trim();
    const response = await fetch(url);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain(`value="${daemon.handle.token}"`);
  });

  it('refuses to print the code when stdout is not a TTY (exit 1)', async () => {
    const homeDir = await newHome();
    daemon = await startTestDaemon({ homeDir });
    const { code, stdout, stderr } = run(homeDir, false);
    expect(await code).toBe(1);
    expect(stdout).toEqual([]);
    expect(stderr.join('')).toContain('not a TTY');
    expect(stderr.join('')).not.toContain(daemon.handle.token);
  });

  it('exits 1 when the daemon is not running (missing runtime.json)', async () => {
    const homeDir = await newHome();
    const { code, stdout, stderr } = run(homeDir, true);
    expect(await code).toBe(1);
    expect(stdout).toEqual([]);
    expect(stderr.join('')).toContain('not running');
  });

  it('exits 1 when runtime.json is stale, the token is missing or the daemon rejects it (401)', async () => {
    const staleHome = await newHome();
    await writeRuntimeFile(staleHome, { pid: 999_999, port: 4000, version: '0.1.0' });
    expect(await run(staleHome, true).code).toBe(1);

    home = undefined;
    removeTempHome(staleHome);

    const homeDir = await newHome();
    const started = await startTestDaemon({ homeDir });
    daemon = started;
    writeFileSync(pairingTokenFilePath(homeDir), `${'f'.repeat(64)}\n`);
    const wrong = run(homeDir, true);
    expect(await wrong.code).toBe(1);
    expect(wrong.stdout).toEqual([]);
    expect(wrong.stderr.join('')).toContain('401');
  });

  it('exits 1 when the daemon port is closed (ECONNREFUSED)', async () => {
    const homeDir = await newHome();
    await writeRuntimeFile(homeDir, {
      pid: process.pid,
      port: await getFreePort(),
      version: '0.1.0',
    });
    writeFileSync(pairingTokenFilePath(homeDir), `${'a'.repeat(64)}\n`);
    const { code, stderr } = run(homeDir, true);
    expect(await code).toBe(1);
    expect(stderr.join('')).toContain('could not reach');
  });
});
