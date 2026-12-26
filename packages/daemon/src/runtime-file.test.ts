import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RUNTIME_FILE_NAME } from '@csspicker/shared';
import { applyOwnerOnlyDirAcl, type AclDeps } from './file-permissions.js';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';
import {
  ensureRuntimeDir,
  isPidAlive,
  readRuntimeFile,
  removeRuntimeFile,
  runtimeDirPath,
  runtimeFilePath,
  writePrivateFileAtomic,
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

  it('writes runtime.json { pid, port, version } with mode 0600 inside a 0700 directory', async () => {
    const data = { pid: 4242, port: 19525, version: '0.1.0' };
    const path = await writeRuntimeFile(home, data);
    expect(path).toBe(runtimeFilePath(home));
    if (process.platform !== 'win32') {
      expect(statSync(path).mode & 0o777).toBe(0o600);
      expect(statSync(runtimeDirPath(home)).mode & 0o777).toBe(0o700);
    }
    expect(readdirSync(runtimeDirPath(home))).toEqual(['runtime.json']);
    expect(await readRuntimeFile(home)).toEqual(data);
  });

  it('never writes a token into runtime.json, even if one is passed', async () => {
    await writeRuntimeFile(home, {
      pid: 1,
      port: 19520,
      version: '0.1.0',
      token: 'must-not-be-written',
    } as unknown as Parameters<typeof writeRuntimeFile>[1]);
    const raw = readFileSync(runtimeFilePath(home), 'utf8');
    expect(raw).not.toContain('token');
    expect(raw).not.toContain('must-not-be-written');
    expect(JSON.parse(raw)).toEqual({ pid: 1, port: 19520, version: '0.1.0' });
  });

  it('writes atomically: tmp file → chmod 0600 → rename', async () => {
    const calls: string[] = [];
    const fs: FsDeps = {
      ...nodeFsDeps,
      mkdir: async (p, o) => {
        calls.push(`mkdir:${p.endsWith('.tmp') ? 'tmp' : 'other'}:${o.mode?.toString(8)}`);
        await nodeFsDeps.mkdir(p, o);
      },
      writeFile: async (p, d, o) => {
        calls.push(`write:${p.endsWith('.tmp') ? 'tmp' : 'target'}:${o.mode?.toString(8)}`);
        await nodeFsDeps.writeFile(p, d, o);
      },
      chmod: async (p, m) => {
        calls.push(`chmod:${p.endsWith('.tmp') ? 'tmp' : 'other'}:${m.toString(8)}`);
        await nodeFsDeps.chmod(p, m);
      },
      rename: async (a, b) => {
        calls.push(
          `rename:${a.endsWith('.tmp') ? 'tmp' : 'other'}->${b.endsWith('runtime.json') ? 'target' : 'other'}`,
        );
        await nodeFsDeps.rename(a, b);
      },
    };
    await writeRuntimeFile(home, { pid: 1, port: 19520, version: '0.1.0' }, fs);
    expect(calls).toEqual([
      'mkdir:other:700',
      'chmod:other:700',
      'write:tmp:600',
      'chmod:tmp:600',
      'rename:tmp->target',
    ]);
  });

  it('applies the owner-only ACL to the tmp file before rename on win32 (INT-20261217-193006 FR-1)', async () => {
    const calls: string[] = [];
    const argsSeen: Array<readonly string[]> = [];
    const fs: FsDeps = {
      ...nodeFsDeps,
      mkdir: async (p, o) => {
        calls.push(`mkdir:${p.endsWith('.tmp') ? 'tmp' : 'other'}:${o.mode?.toString(8)}`);
        await nodeFsDeps.mkdir(p, o);
      },
      writeFile: async (p, d, o) => {
        calls.push(`write:${p.endsWith('.tmp') ? 'tmp' : 'target'}:${o.mode?.toString(8)}`);
        await nodeFsDeps.writeFile(p, d, o);
      },
      chmod: async (p, m) => {
        calls.push(`chmod:${p.endsWith('.tmp') ? 'tmp' : 'other'}:${m.toString(8)}`);
        await nodeFsDeps.chmod(p, m);
      },
      rename: async (a, b) => {
        calls.push(
          `rename:${a.endsWith('.tmp') ? 'tmp' : 'other'}->${b.endsWith('runtime.json') ? 'target' : 'other'}`,
        );
        await nodeFsDeps.rename(a, b);
      },
    };
    const aclDeps: AclDeps = {
      platform: 'win32',
      user: 'me',
      execFile: async (_file, args) => {
        calls.push(`acl:${String(args[0]).endsWith('.tmp') ? 'tmp' : 'other'}`);
        argsSeen.push(args);
      },
    };
    await writePrivateFileAtomic(home, RUNTIME_FILE_NAME, '{}\n', fs, aclDeps);
    expect(calls).toEqual([
      'mkdir:other:700',
      'chmod:other:700',
      'write:tmp:600',
      'chmod:tmp:600',
      'acl:tmp',
      'rename:tmp->target',
    ]);
    expect(argsSeen[0]).toEqual([
      join(runtimeDirPath(home), `runtime.json.${process.pid}.tmp`),
      '/inheritance:r',
      '/grant:r',
      'me:F',
    ]);
  });

  it('waits for the pending tmp ACL before rename (INT-20261225-003527 E-2)', async () => {
    const events: string[] = [];
    const fs: FsDeps = {
      ...nodeFsDeps,
      rename: async (a, b) => {
        events.push('rename');
        await nodeFsDeps.rename(a, b);
      },
    };
    const aclDeps: AclDeps = {
      platform: 'win32',
      user: 'me',
      execFile: async () => {
        events.push('acl:start');
        await new Promise((resolve) => setTimeout(resolve, 50));
        events.push('acl:end');
      },
    };
    await writePrivateFileAtomic(home, RUNTIME_FILE_NAME, '{}\n', fs, aclDeps);
    expect(events).toEqual(['acl:start', 'acl:end', 'rename']);
  });

  it('still writes the file when the tmp ACL call throws', async () => {
    const aclDeps: AclDeps = {
      platform: 'win32',
      user: 'me',
      execFile: () => {
        throw new Error('icacls denied');
      },
    };
    await expect(
      writePrivateFileAtomic(home, RUNTIME_FILE_NAME, '{}\n', nodeFsDeps, aclDeps),
    ).resolves.toBe(runtimeFilePath(home));
    expect(readdirSync(runtimeDirPath(home))).toEqual(['runtime.json']);
  });

  it('removes the tmp file and rethrows when rename fails', async () => {
    const fs: FsDeps = {
      ...nodeFsDeps,
      rename: async () => {
        throw new Error('rename failed');
      },
    };
    await expect(
      writeRuntimeFile(home, { pid: 1, port: 19520, version: '0.1.0' }, fs),
    ).rejects.toThrow('rename failed');
    expect(readdirSync(runtimeDirPath(home))).toEqual([]);
  });

  it('rejects invalid data without leaking any secret-looking value', async () => {
    const secret = 'short-token';
    await expect(
      writeRuntimeFile(home, { pid: 1, port: 0, version: secret } as unknown as Parameters<
        typeof writeRuntimeFile
      >[1]),
    ).rejects.toMatchObject({ message: expect.not.stringContaining(secret) as unknown });
  });

  it('returns null for missing, corrupt or invalid runtime.json', async () => {
    expect(await readRuntimeFile(home)).toBeNull();
    mkdirSync(runtimeDirPath(home), { recursive: true });
    writeFileSync(runtimeFilePath(home), '{not json');
    expect(await readRuntimeFile(home)).toBeNull();
    writeFileSync(runtimeFilePath(home), JSON.stringify({ pid: 1, port: 1 }));
    expect(await readRuntimeFile(home)).toBeNull();
    writeFileSync(
      runtimeFilePath(home),
      JSON.stringify({ pid: 1, port: 1, version: '0.1.0', token: 'x' }),
    );
    expect(await readRuntimeFile(home)).not.toBeNull();
  });

  it('removes runtime.json only when the pid matches', async () => {
    await writeRuntimeFile(home, { pid: 77, port: 19520, version: '0.1.0' });
    expect(await removeRuntimeFile(home, 78)).toBe(false);
    expect(await readRuntimeFile(home)).not.toBeNull();
    expect(await removeRuntimeFile(home, 77)).toBe(true);
    expect(await readRuntimeFile(home)).toBeNull();
    expect(await removeRuntimeFile(home, 77)).toBe(false);
  });

  it('requires an absolute homeDir', () => {
    expect(() => runtimeFilePath(join('relative', 'home'))).toThrow('absolute');
  });
});

describe('runtime-file async write failures (FR-8 · AC-7)', () => {
  let home: string;
  beforeEach(async () => {
    home = await createTempHome();
  });
  afterEach(async () => {
    await removeTempHome(home);
  });

  const errno = (code: string) => Object.assign(new Error(code), { code });
  const data = { pid: 1, port: 19520, version: '0.1.0' };
  const tmpFiles = (): string[] =>
    readdirSync(runtimeDirPath(home)).filter((name) => name.endsWith('.tmp'));

  it('rejects on writeFile EACCES without leaving tmp or target', async () => {
    const fs: FsDeps = {
      ...nodeFsDeps,
      writeFile: async () => {
        throw errno('EACCES');
      },
    };
    await expect(writeRuntimeFile(home, data, fs)).rejects.toMatchObject({ code: 'EACCES' });
    expect(tmpFiles()).toEqual([]);
    expect(existsSync(runtimeFilePath(home))).toBe(false);
  });

  it('rejects on tmp chmod EPERM and removes the tmp file', async () => {
    const fs: FsDeps = {
      ...nodeFsDeps,
      chmod: async (p, m) => {
        if (p.endsWith('.tmp')) {
          throw errno('EPERM');
        }
        await nodeFsDeps.chmod(p, m);
      },
    };
    await expect(writeRuntimeFile(home, data, fs)).rejects.toMatchObject({ code: 'EPERM' });
    expect(tmpFiles()).toEqual([]);
    expect(existsSync(runtimeFilePath(home))).toBe(false);
  });

  it('rejects on ENOSPC after a partial write and removes the tmp file', async () => {
    const fs: FsDeps = {
      ...nodeFsDeps,
      writeFile: async (p, d, o) => {
        await nodeFsDeps.writeFile(p, d.slice(0, 3), o);
        throw errno('ENOSPC');
      },
    };
    await expect(writeRuntimeFile(home, data, fs)).rejects.toMatchObject({ code: 'ENOSPC' });
    expect(tmpFiles()).toEqual([]);
    expect(existsSync(runtimeFilePath(home))).toBe(false);
  });

  it('rejects on rename EXDEV and keeps the existing runtime.json intact', async () => {
    const previous = { pid: 2, port: 19521, version: '0.0.9' };
    await writeRuntimeFile(home, previous);
    const before = readFileSync(runtimeFilePath(home), 'utf8');
    const fs: FsDeps = {
      ...nodeFsDeps,
      rename: async () => {
        throw errno('EXDEV');
      },
    };
    await expect(writeRuntimeFile(home, data, fs)).rejects.toMatchObject({ code: 'EXDEV' });
    expect(tmpFiles()).toEqual([]);
    expect(readFileSync(runtimeFilePath(home), 'utf8')).toBe(before);
    expect(await readRuntimeFile(home)).toEqual(previous);
  });

  it('rethrows the original error when tmp cleanup also fails', async () => {
    const fs: FsDeps = {
      ...nodeFsDeps,
      rename: async () => {
        throw errno('EXDEV');
      },
      unlink: async () => {
        throw errno('EBUSY');
      },
    };
    await expect(writeRuntimeFile(home, data, fs)).rejects.toMatchObject({ code: 'EXDEV' });
    expect(existsSync(runtimeFilePath(home))).toBe(false);
  });

  it('rejects on runtime dir mkdir EACCES', async () => {
    const fs: FsDeps = {
      ...nodeFsDeps,
      mkdir: async () => {
        throw errno('EACCES');
      },
    };
    await expect(writeRuntimeFile(home, data, fs)).rejects.toMatchObject({ code: 'EACCES' });
    expect(existsSync(runtimeDirPath(home))).toBe(false);
  });

  it('never uses synchronous fs for write → read → remove', async () => {
    let syncCalls = 0;
    const forbidden = (): never => {
      syncCalls += 1;
      throw new Error('synchronous fs must not be used by runtime-file');
    };
    const fs: FsDeps = {
      ...nodeFsDeps,
      existsSync: forbidden,
      realpathSync: forbidden,
      readFileSync: forbidden,
      statSync: forbidden,
      readlinkSync: forbidden,
      readdirSync: forbidden,
      writeFileSync: forbidden,
      renameSync: forbidden,
      chmodSync: forbidden,
      mkdirSync: forbidden,
      unlinkSync: forbidden,
    };
    const runtime = { pid: 88, port: 19522, version: '0.1.0' };
    await writeRuntimeFile(home, runtime, fs);
    expect(await readRuntimeFile(home, fs)).toEqual(runtime);
    expect(await removeRuntimeFile(home, 88, fs)).toBe(true);
    expect(await readRuntimeFile(home, fs)).toBeNull();
    expect(syncCalls).toBe(0);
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

describe.runIf(process.platform === 'win32')(
  'owner-only ACL on Windows (INT-20261217-193006 AC-6)',
  () => {
    let home: string;
    beforeEach(async () => {
      home = await createTempHome();
    });
    afterEach(async () => {
      await removeTempHome(home);
    });

    const icacls = (p: string): string[] =>
      execFileSync('icacls', [p], { encoding: 'latin1' })
        .split(/\r?\n/)
        .filter((line) => line.trim() !== '');

    it('closes the written file to the current user without inherited entries', async () => {
      const target = await writePrivateFileAtomic(home, 'pairing-token', 'dummy\n');
      const lines = icacls(target);
      expect(lines.some((line) => line.includes('(I)'))).toBe(false);
      expect(lines.some((line) => line.includes(`${process.env.USERNAME}:(F)`))).toBe(true);
    });

    it('closes the runtime directory with inheritable owner-only entries', async () => {
      const dir = await ensureRuntimeDir(home);
      expect((await applyOwnerOnlyDirAcl(dir)).ok).toBe(true);
      const lines = icacls(dir);
      expect(lines.some((line) => line.includes('(I)'))).toBe(false);
      expect(lines.some((line) => line.includes(`${process.env.USERNAME}:(OI)(CI)(F)`))).toBe(true);
    });
  },
);
