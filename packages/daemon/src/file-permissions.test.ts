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
  const execFile: ExecFileFn = (file, args, options) => {
    calls.push({ file, args, options });
  };
  return { execFile, calls };
};

describe('applyOwnerOnlyAcl (D-20 · AC-04)', () => {
  it('is a no-op on non-Windows platforms', () => {
    const { execFile, calls } = recorder();
    expect(
      applyOwnerOnlyAcl('/home/me/.csspicker/runtime.json', { platform: 'darwin', execFile }),
    ).toEqual({ ok: true });
    expect(calls).toEqual([]);
  });

  it('calls icacls with owner-only inheritance args on win32 (no token argument)', () => {
    const { execFile, calls } = recorder();
    const result = applyOwnerOnlyAcl('C:\\Users\\me\\.csspicker\\pairing-token', {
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

  it('returns ok:false plus a manual command when icacls fails', () => {
    const execFile: ExecFileFn = () => {
      throw new Error('icacls denied');
    };
    const path = 'C:\\Users\\me\\.csspicker\\runtime.json';
    const result = applyOwnerOnlyAcl(path, { platform: 'win32', user: 'me', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toBe(buildIcaclsCommand(path, 'me'));
    expect(result.command).toContain('/inheritance:r');
    expect(result.command).toContain('me:F');
  });

  it('fails safely when the Windows user is unknown', () => {
    const { execFile, calls } = recorder();
    const result = applyOwnerOnlyAcl('C:\\x', { platform: 'win32', user: '', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toContain('%USERNAME%');
    expect(calls).toEqual([]);
  });
});

describe('applyOwnerOnlyDirAcl (INT-20261217-193006 FR-5)', () => {
  const dir = 'C:\\Users\\me\\.csspicker';

  it('is a no-op on non-Windows platforms', () => {
    const { execFile, calls } = recorder();
    expect(applyOwnerOnlyDirAcl('/home/me/.csspicker', { platform: 'darwin', execFile })).toEqual({
      ok: true,
    });
    expect(calls).toEqual([]);
  });

  it('calls icacls with inheritable owner-only grant on win32', () => {
    const { execFile, calls } = recorder();
    const result = applyOwnerOnlyDirAcl(dir, { platform: 'win32', user: 'me', execFile });
    expect(result.ok).toBe(true);
    expect(calls).toEqual([
      {
        file: 'icacls',
        args: [dir, '/inheritance:r', '/grant:r', 'me:(OI)(CI)F'],
        options: { shell: false },
      },
    ]);
  });

  it('returns ok:false plus a manual directory command when icacls fails', () => {
    const execFile: ExecFileFn = () => {
      throw new Error('icacls denied');
    };
    const result = applyOwnerOnlyDirAcl(dir, { platform: 'win32', user: 'me', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toBe(buildIcaclsDirCommand(dir, 'me'));
    expect(result.command).toContain('(OI)(CI)F');
  });

  it('fails safely when the Windows user is unknown', () => {
    const { execFile, calls } = recorder();
    const result = applyOwnerOnlyDirAcl(dir, { platform: 'win32', user: '', execFile });
    expect(result.ok).toBe(false);
    expect(result.command).toContain('%USERNAME%');
    expect(calls).toEqual([]);
  });
});
