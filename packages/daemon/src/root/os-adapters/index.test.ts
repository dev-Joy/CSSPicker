import { describe, expect, it } from 'vitest';
import { errnoError, mockExecFile } from '../../testing/mock-exec-file.js';
import { createCwdQuery } from './index.js';

const throwingFs = {
  readFile: async () => {
    throw errnoError('EACCES');
  },
  readdir: async () => {
    throw errnoError('EACCES');
  },
  readlink: async () => {
    throw errnoError('EACCES');
  },
};

describe('createCwdQuery dispatch', () => {
  it('uses lsof on darwin', async () => {
    const { execFile, calls } = mockExecFile((_f, args) =>
      args.includes('-Fp') ? 'p1\n' : 'n/app\n',
    );
    const query = createCwdQuery({ runtime: 'darwin', execFile, fs: throwingFs });
    expect(await query(5173)).toEqual({ cwd: '/app', source: 'port-process-cwd' });
    expect(calls.map((call) => call.file)).toEqual(['lsof', 'lsof']);
  });

  it('on win32, falls back to the WSL bridge when the native listener is wslrelay.exe', async () => {
    const { execFile, calls } = mockExecFile((file, args) => {
      if (file === 'powershell.exe') {
        return JSON.stringify({ ProcessId: 9, Name: 'wslrelay.exe', CommandLine: 'wslrelay.exe' });
      }
      if (args[1] === 'ss') {
        return 'users:(("node",pid=33,fd=1))';
      }
      return args[1] === 'readlink' ? '/home/dev/app\n' : '\\\\wsl$\\Ubuntu\\home\\dev\\app\n';
    });
    const query = createCwdQuery({ runtime: 'win32', execFile, fs: throwingFs });
    expect(await query(5173)).toEqual({
      cwd: '\\\\wsl$\\Ubuntu\\home\\dev\\app',
      source: 'wsl-bridge-cwd',
    });
    expect(calls.map((call) => call.file)).toEqual([
      'powershell.exe',
      'wsl.exe',
      'wsl.exe',
      'wsl.exe',
    ]);
    // win32 네이티브만 5s, bridge(wsl.exe)는 기존 2s 유지
    expect(calls.map((call) => call.timeout)).toEqual([5000, 2000, 2000, 2000]);
  });

  it('on win32, injected native execFile failure falls back to the bridge, then null (Q-2(B))', async () => {
    const { execFile, calls } = mockExecFile(() => errnoError('ENOENT'));
    const query = createCwdQuery({ runtime: 'win32', execFile, fs: throwingFs });
    await expect(query(5173)).resolves.toBeNull();
    expect(calls[0]?.file).toBe('powershell.exe');
    expect(calls.slice(1).length).toBeGreaterThan(0);
    expect(calls.slice(1).every((call) => call.file === 'wsl.exe')).toBe(true);
  });

  it.each(['darwin', 'win32', 'wsl', 'linux'] as const)(
    '%s: tool missing / EACCES / timeout → null, never throws',
    async (runtime) => {
      for (const code of ['ENOENT', 'EACCES', 'ETIMEDOUT'] as const) {
        const { execFile } = mockExecFile(() => errnoError(code));
        expect(await createCwdQuery({ runtime, execFile, fs: throwingFs })(3000)).toBeNull();
      }
    },
  );

  it('swallows synchronous adapter exceptions', async () => {
    const execFile = () => {
      throw new Error('boom');
    };
    expect(await createCwdQuery({ runtime: 'darwin', execFile, fs: throwingFs })(3000)).toBeNull();
  });

  it('rejects invalid ports', async () => {
    const { execFile, calls } = mockExecFile(() => 'p1\n');
    expect(await createCwdQuery({ runtime: 'linux', execFile, fs: throwingFs })(70_000)).toBeNull();
    expect(calls).toEqual([]);
  });
});
