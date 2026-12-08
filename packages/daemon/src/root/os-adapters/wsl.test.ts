import { describe, expect, it } from 'vitest';
import { errnoError, mockExecFile } from '../../testing/mock-exec-file.js';
import { createWslBridgeCwdQuery, createWslDaemonCwdQuery } from './wsl.js';

const noProcFs = {
  readFile: async () => {
    throw errnoError('ENOENT');
  },
  readdir: async () => {
    throw errnoError('ENOENT');
  },
  readlink: async () => {
    throw errnoError('EACCES');
  },
};

describe('createWslBridgeCwdQuery (Windows daemon → WSL listener)', () => {
  it('chains wsl.exe ss → readlink → wslpath -w with argument arrays', async () => {
    const { execFile, calls } = mockExecFile((_file, args) => {
      if (args[1] === 'ss') {
        return 'LISTEN 0 511 *:5173 *:* users:(("node",pid=321,fd=19))\n';
      }
      if (args[1] === 'readlink') {
        return '/home/dev/app\n';
      }
      return '\\\\wsl.localhost\\Ubuntu\\home\\dev\\app\r\n';
    });
    const query = createWslBridgeCwdQuery({ execFile });
    expect(await query(5173)).toEqual({
      cwd: '\\\\wsl.localhost\\Ubuntu\\home\\dev\\app',
      source: 'wsl-bridge-cwd',
    });
    expect(calls).toEqual([
      { file: 'wsl.exe', args: ['-e', 'ss', '-ltnpH', 'sport = :5173'], timeout: 2000 },
      { file: 'wsl.exe', args: ['-e', 'readlink', '/proc/321/cwd'], timeout: 2000 },
      { file: 'wsl.exe', args: ['-e', 'wslpath', '-w', '/home/dev/app'], timeout: 2000 },
    ]);
  });

  it('falls back to lsof inside WSL when ss finds nothing', async () => {
    const { execFile, calls } = mockExecFile((_file, args) => {
      if (args[1] === 'ss') {
        return '';
      }
      if (args[1] === 'lsof') {
        return 'p55\n';
      }
      return args[1] === 'readlink' ? '/srv/app\n' : '\\\\wsl$\\Debian\\srv\\app\n';
    });
    expect(await createWslBridgeCwdQuery({ execFile })(3000)).toEqual({
      cwd: '\\\\wsl$\\Debian\\srv\\app',
      source: 'wsl-bridge-cwd',
    });
    expect(calls[1]?.args).toEqual(['-e', 'lsof', '-nP', '-iTCP:3000', '-sTCP:LISTEN', '-Fp']);
  });

  it.each(['ENOENT', 'EACCES', 'ETIMEDOUT'] as const)('returns null on %s', async (code) => {
    const { execFile } = mockExecFile(() => errnoError(code));
    expect(await createWslBridgeCwdQuery({ execFile })(3000)).toBeNull();
  });
});

describe('createWslDaemonCwdQuery (WSL daemon)', () => {
  it('prefers the Linux query', async () => {
    const { execFile } = mockExecFile(() => 'p7\n');
    const query = createWslDaemonCwdQuery({
      execFile,
      fs: { ...noProcFs, readlink: async () => '/home/dev/app' },
    });
    expect(await query(5173)).toEqual({ cwd: '/home/dev/app', source: 'port-process-cwd' });
  });

  it('falls back to powershell.exe interop + wslpath -u', async () => {
    const { execFile, calls } = mockExecFile((file, args) => {
      if (file === 'lsof' || file === 'ss') {
        return errnoError('ENOENT');
      }
      if (file === 'powershell.exe') {
        return String(args.at(-1)).startsWith('Get-NetTCPConnection')
          ? '900\n'
          : JSON.stringify({
              Name: 'node.exe',
              CommandLine: 'node C:\\Users\\dev\\app\\node_modules\\vite\\bin\\vite.js',
            });
      }
      return '/mnt/c/Users/dev/app\n';
    });
    const query = createWslDaemonCwdQuery({ execFile, fs: noProcFs });
    expect(await query(5173)).toEqual({ cwd: '/mnt/c/Users/dev/app', source: 'wsl-bridge-cwd' });
    expect(calls.at(-1)).toEqual({
      file: 'wslpath',
      args: ['-u', 'C:\\Users\\dev\\app'],
      timeout: 2000,
    });
  });

  it('uses the rule table when wslpath fails', async () => {
    const { execFile } = mockExecFile((file, args) => {
      if (file === 'powershell.exe') {
        return String(args.at(-1)).startsWith('Get-NetTCPConnection')
          ? '900\n'
          : JSON.stringify({ Name: 'node.exe', CommandLine: 'node D:\\w\\node_modules\\x\\y.js' });
      }
      return errnoError('ENOENT');
    });
    expect(await createWslDaemonCwdQuery({ execFile, fs: noProcFs })(5173)).toEqual({
      cwd: '/mnt/d/w',
      source: 'wsl-bridge-cwd',
    });
  });
});
