import { describe, expect, it } from 'vitest';
import type { ExecFileFn } from '../root/os-adapters/types.js';
import {
  createWslpath,
  distroFromUncPath,
  detectRuntimeEnv,
  toRuntimePath,
  windowsToWsl,
  wslToWindows,
} from './wsl-path-bridge.js';

describe('WSL conversion table (spec §6.6.3)', () => {
  it('WSL → Windows (drive)', () => {
    expect(wslToWindows('/mnt/c/Users/dev/app/src/App.tsx')).toBe(
      'C:\\Users\\dev\\app\\src\\App.tsx',
    );
    expect(wslToWindows('/mnt/d')).toBe('D:\\');
  });

  it('WSL → Windows (Linux root) needs the distro, never guesses', () => {
    expect(wslToWindows('/home/dev/app/src/App.tsx', 'Ubuntu')).toBe(
      '\\\\wsl$\\Ubuntu\\home\\dev\\app\\src\\App.tsx',
    );
    expect(wslToWindows('/home/dev/app/src/App.tsx')).toBeNull();
    expect(wslToWindows('/home/dev/app', '')).toBeNull();
    expect(wslToWindows('relative/path', 'Ubuntu')).toBeNull();
  });

  it('Windows → WSL (drive)', () => {
    expect(windowsToWsl('C:\\Users\\dev\\app\\src\\App.tsx')).toBe(
      '/mnt/c/Users/dev/app/src/App.tsx',
    );
    expect(windowsToWsl('D:/work/app')).toBe('/mnt/d/work/app');
  });

  it('Windows → WSL (UNC)', () => {
    expect(windowsToWsl('\\\\wsl$\\Ubuntu\\home\\dev\\app\\src\\App.tsx')).toBe(
      '/home/dev/app/src/App.tsx',
    );
    expect(windowsToWsl('//wsl.localhost/Ubuntu-22.04/home/dev/app')).toBe('/home/dev/app');
    expect(windowsToWsl('\\\\server\\share\\x')).toBeNull();
    expect(windowsToWsl('src/App.tsx')).toBeNull();
  });
});

describe('toRuntimePath', () => {
  it('converts per daemon runtime and returns null when not addressable', () => {
    const win = { path: 'C:/Users/dev/app/src/App.tsx', kind: 'abs-win' } as const;
    const unc = { path: '//wsl$/Ubuntu/home/dev/app/a.tsx', kind: 'unc' } as const;
    const mnt = { path: '/mnt/c/Users/dev/app/a.tsx', kind: 'abs-posix' } as const;
    const home = { path: '/home/dev/app/a.tsx', kind: 'abs-posix' } as const;
    const rel = { path: 'src/a.tsx', kind: 'project-relative' } as const;

    expect(toRuntimePath(win, 'wsl')).toEqual({
      path: '/mnt/c/Users/dev/app/src/App.tsx',
      kind: 'abs-posix',
    });
    expect(toRuntimePath(unc, 'wsl')).toEqual({ path: '/home/dev/app/a.tsx', kind: 'abs-posix' });
    expect(toRuntimePath(mnt, 'win32')).toEqual({
      path: 'C:/Users/dev/app/a.tsx',
      kind: 'abs-win',
    });
    expect(toRuntimePath(home, 'win32', 'Ubuntu')).toEqual({
      path: '//wsl$/Ubuntu/home/dev/app/a.tsx',
      kind: 'unc',
    });
    expect(toRuntimePath(home, 'win32')).toBeNull();
    expect(toRuntimePath(win, 'win32')).toBe(win);
    expect(toRuntimePath(win, 'darwin')).toBeNull();
    expect(toRuntimePath(win, 'linux')).toBeNull();
    expect(toRuntimePath(home, 'darwin')).toBe(home);
    expect(toRuntimePath(rel, 'win32')).toBe(rel);
  });
});

describe('createWslpath', () => {
  it('calls wslpath with an argument array and trims the output', async () => {
    const calls: [string, readonly string[], number][] = [];
    const execFile: ExecFileFn = async (file, args, options) => {
      calls.push([file, args, options.timeout]);
      return { stdout: args.includes('-w') ? '\\\\wsl$\\Ubuntu\\home\\dev\r\n' : '/mnt/c/x\n' };
    };
    const bridge = createWslpath(execFile, ['wsl.exe', '-e', 'wslpath']);
    expect(await bridge.toWindows('/home/dev')).toBe('\\\\wsl$\\Ubuntu\\home\\dev');
    expect(await bridge.toWsl('C:\\x')).toBe('/mnt/c/x');
    expect(calls).toEqual([
      ['wsl.exe', ['-e', 'wslpath', '-w', '/home/dev'], 2000],
      ['wsl.exe', ['-e', 'wslpath', '-u', 'C:\\x'], 2000],
    ]);
  });

  it('returns null on failure or empty output', async () => {
    const failing = createWslpath(async () => {
      throw Object.assign(new Error('spawn wslpath ENOENT'), { code: 'ENOENT' });
    });
    expect(await failing.toWindows('/home/dev')).toBeNull();
    const empty = createWslpath(async () => ({ stdout: '\n' }));
    expect(await empty.toWsl('C:\\x')).toBeNull();
    expect(await empty.toWsl('')).toBeNull();
  });
});

describe('detectRuntimeEnv', () => {
  const procVersion = (content: string) => ({
    readFileSync: () => content,
  });

  it('detects darwin, win32, wsl and linux', () => {
    expect(detectRuntimeEnv({ platform: 'darwin' })).toBe('darwin');
    expect(detectRuntimeEnv({ platform: 'win32' })).toBe('win32');
    expect(
      detectRuntimeEnv({
        platform: 'linux',
        fs: procVersion('Linux version 5.15.0-microsoft-standard-WSL2'),
      }),
    ).toBe('wsl');
    expect(detectRuntimeEnv({ platform: 'linux', env: { WSL_DISTRO_NAME: 'Ubuntu' } })).toBe('wsl');
    expect(
      detectRuntimeEnv({ platform: 'linux', fs: procVersion('Linux version 6.8.0-generic') }),
    ).toBe('linux');
    expect(
      detectRuntimeEnv({
        platform: 'linux',
        fs: {
          readFileSync: () => {
            throw new Error('EACCES');
          },
        },
      }),
    ).toBe('linux');
  });
});

describe('distroFromUncPath', () => {
  it('extracts the distro from WSL UNC prefixes only', () => {
    expect(distroFromUncPath('\\\\wsl$\\Ubuntu\\home\\dev\\app')).toBe('Ubuntu');
    expect(distroFromUncPath('//wsl.localhost/Ubuntu-22.04/home')).toBe('Ubuntu-22.04');
    expect(distroFromUncPath('\\\\server\\share')).toBeUndefined();
    expect(distroFromUncPath('C:\\Users')).toBeUndefined();
    expect(distroFromUncPath('/home/dev')).toBeUndefined();
  });
});
