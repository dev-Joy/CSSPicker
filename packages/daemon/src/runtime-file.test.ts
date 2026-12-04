import { readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { generateToken } from './token.js';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';
import {
  isPidAlive,
  readRuntimeFile,
  removeRuntimeFile,
  runtimeDirPath,
  runtimeFilePath,
  writeRuntimeFile,
} from './runtime-file.js';
import { createTempHome, removeTempHome } from './testing/daemon-harness.js';

describe('runtime-file', () => {
  let home: string;
  beforeEach(async () => {
    home = await createTempHome();
  });
  afterEach(async () => {
    await removeTempHome(home);
  });

  it('writes runtime.json with mode 0600 inside a 0700 directory and leaves no tmp file', () => {
    const data = { pid: 4242, port: 19525, token: generateToken() };
    const path = writeRuntimeFile(home, data);
    expect(path).toBe(runtimeFilePath(home));
    expect(statSync(path).mode & 0o777).toBe(0o600);
    expect(statSync(runtimeDirPath(home)).mode & 0o777).toBe(0o700);
    expect(readdirSync(runtimeDirPath(home))).toEqual(['runtime.json']);
    expect(readRuntimeFile(home)).toEqual(data);
  });

  it('writes atomically: tmp file → chmod 0600 → rename', () => {
    const calls: string[] = [];
    const fs: FsDeps = {
      ...nodeFsDeps,
      writeFileSync: (p, d, o) => {
        calls.push(`write:${p.endsWith('.tmp') ? 'tmp' : 'target'}:${o.mode?.toString(8)}`);
        nodeFsDeps.writeFileSync(p, d, o);
      },
      chmodSync: (p, m) => {
        calls.push(`chmod:${p.endsWith('.tmp') ? 'tmp' : 'other'}:${m.toString(8)}`);
        nodeFsDeps.chmodSync(p, m);
      },
      renameSync: (a, b) => {
        calls.push(
          `rename:${a.endsWith('.tmp') ? 'tmp' : 'other'}->${b.endsWith('runtime.json') ? 'target' : 'other'}`,
        );
        nodeFsDeps.renameSync(a, b);
      },
    };
    writeRuntimeFile(home, { pid: 1, port: 19520, token: generateToken() }, fs);
    expect(calls).toEqual([
      'chmod:other:700',
      'write:tmp:600',
      'chmod:tmp:600',
      'rename:tmp->target',
    ]);
  });

  it('removes the tmp file and rethrows when rename fails', () => {
    const fs: FsDeps = {
      ...nodeFsDeps,
      renameSync: () => {
        throw new Error('rename failed');
      },
    };
    expect(() =>
      writeRuntimeFile(home, { pid: 1, port: 19520, token: generateToken() }, fs),
    ).toThrow('rename failed');
    expect(readdirSync(runtimeDirPath(home))).toEqual([]);
  });

  it('rejects invalid data without leaking the token', () => {
    const token = 'short-token';
    expect(() => writeRuntimeFile(home, { pid: 1, port: 0, token })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(token) as unknown }),
    );
  });

  it('returns null for missing, corrupt or invalid runtime.json', () => {
    expect(readRuntimeFile(home)).toBeNull();
    mkdirSync(runtimeDirPath(home), { recursive: true });
    writeFileSync(runtimeFilePath(home), '{not json');
    expect(readRuntimeFile(home)).toBeNull();
    writeFileSync(runtimeFilePath(home), JSON.stringify({ pid: 1, port: 1 }));
    expect(readRuntimeFile(home)).toBeNull();
  });

  it('removes runtime.json only when the pid matches', () => {
    writeRuntimeFile(home, { pid: 77, port: 19520, token: generateToken() });
    expect(removeRuntimeFile(home, 78)).toBe(false);
    expect(readRuntimeFile(home)).not.toBeNull();
    expect(removeRuntimeFile(home, 77)).toBe(true);
    expect(readRuntimeFile(home)).toBeNull();
    expect(removeRuntimeFile(home, 77)).toBe(false);
  });

  it('requires an absolute homeDir', () => {
    expect(() => runtimeFilePath(join('relative', 'home'))).toThrow('absolute');
  });
});

describe('isPidAlive', () => {
  it('treats the current process as alive', () => {
    expect(isPidAlive(process.pid)).toBe(true);
  });

  it('maps ESRCH to dead and EPERM to alive', () => {
    const fail = (code: string) => () => {
      throw Object.assign(new Error(code), { code });
    };
    expect(isPidAlive(123, fail('ESRCH'))).toBe(false);
    expect(isPidAlive(123, fail('EPERM'))).toBe(true);
  });

  it('rejects non-positive pids', () => {
    expect(isPidAlive(0)).toBe(false);
    expect(isPidAlive(-1)).toBe(false);
  });
});
