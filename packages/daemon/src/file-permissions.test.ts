import { describe, expect, it } from 'vitest';
import { applyOwnerOnlyAcl, buildIcaclsCommand, type ExecFileFn } from './file-permissions.js';

describe('applyOwnerOnlyAcl (D-20 · AC-04)', () => {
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
