import { describe, expect, it } from 'vitest';
import {
  applyOwnerOnlyAcl,
  applyOwnerOnlyDirAcl,
  buildIcaclsCommand,
  buildIcaclsDirCommand,
  type ExecFileFn,
} from './file-permissions.js';

const recorder = () => {
  const calls: Array<{
    file: string;
    args: readonly string[];
    options: { readonly shell: false };
  }> = [];
  const execFile: ExecFileFn = async (file, args, options) => {
    calls.push({ file, args, options });
  };
  return { execFile, calls };
};

describe('applyOwnerOnlyAcl (D-20 · AC-04)', () => {
  it('is a no-op on non-Windows platforms', async () => {
    const { execFile, calls } = recorder();
    expect(
      await applyOwnerOnlyAcl('/home/me/.csspicker/runtime.json', { platform: 'darwin', execFile }),
    ).toEqual({ ok: true });
    expect(calls).toEqual([]);
  });

  it('calls icacls with owner-only inheritance args on win32 (no token argument)', async () => {
    const { execFile, calls } = recorder();
    const result = await applyOwnerOnlyAcl('C:\\Users\\me\\.csspicker\\pairing-token', {
      platform: 'win32',
      user: 'me',
      execFile,
    });
    expect(result.ok).toBe(true);
    expect(calls).toEqual([
      {
        file: 'icacls',
        args: ['C:\\Users\\me\\.csspicker\\pairing-token', '/inheritance:r', '/grant:r', 'me:F'],
        options: { shell: false },
      },
    ]);
  });

  it('returns ok:false plus a manual command when icacls fails', async () => {
    const execFile: ExecFileFn = () => {
      throw new Error('icacls denied');
    };
    const path = 'C:\\Users\\me\\.csspicker\\runtime.json';
    const result = await applyOwnerOnlyAcl(path, { platform: 'win32', user: 'me', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toBe(buildIcaclsCommand(path, 'me'));
    expect(result.command).toContain('/inheritance:r');
    expect(result.command).toContain('me:F');
  });

  it('returns ok:false plus a manual command when icacls rejects asynchronously', async () => {
    const execFile: ExecFileFn = () => Promise.reject(new Error('icacls denied'));
    await expect(
      applyOwnerOnlyAcl('C:\\x', { platform: 'win32', user: 'me', execFile }),
    ).resolves.toEqual({
      ok: false,
      command: buildIcaclsCommand('C:\\x', 'me'),
    });
  });

  it('fails safely when the Windows user is unknown', async () => {
    const { execFile, calls } = recorder();
    const result = await applyOwnerOnlyAcl('C:\\x', { platform: 'win32', user: '', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toContain('%USERNAME%');
    expect(calls).toEqual([]);
  });
});

describe('applyOwnerOnlyDirAcl (INT-20261217-193006 FR-5)', () => {
  const dir = 'C:\\Users\\me\\.csspicker';

  it('is a no-op on non-Windows platforms', async () => {
    const { execFile, calls } = recorder();
    expect(
      await applyOwnerOnlyDirAcl('/home/me/.csspicker', { platform: 'darwin', execFile }),
    ).toEqual({
      ok: true,
    });
    expect(calls).toEqual([]);
  });

  it('calls icacls with inheritable owner-only grant on win32', async () => {
    const { execFile, calls } = recorder();
    const result = await applyOwnerOnlyDirAcl(dir, { platform: 'win32', user: 'me', execFile });
    expect(result.ok).toBe(true);
    expect(calls).toEqual([
      {
        file: 'icacls',
        args: [dir, '/inheritance:r', '/grant:r', 'me:(OI)(CI)F'],
        options: { shell: false },
      },
    ]);
  });

  it('returns ok:false plus a manual directory command when icacls fails', async () => {
    const execFile: ExecFileFn = () => {
      throw new Error('icacls denied');
    };
    const result = await applyOwnerOnlyDirAcl(dir, { platform: 'win32', user: 'me', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toBe(buildIcaclsDirCommand(dir, 'me'));
    expect(result.command).toContain('(OI)(CI)F');
  });

  it('returns ok:false plus a manual command when icacls rejects asynchronously', async () => {
    const execFile: ExecFileFn = () => Promise.reject(new Error('icacls denied'));
    await expect(
      applyOwnerOnlyDirAcl(dir, { platform: 'win32', user: 'me', execFile }),
    ).resolves.toEqual({
      ok: false,
      command: buildIcaclsDirCommand(dir, 'me'),
    });
  });

  it('fails safely when the Windows user is unknown', async () => {
    const { execFile, calls } = recorder();
    const result = await applyOwnerOnlyDirAcl(dir, { platform: 'win32', user: '', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toContain('%USERNAME%');
    expect(calls).toEqual([]);
  });
});
