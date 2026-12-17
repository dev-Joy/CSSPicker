import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeFsDeps, type FsStatsLike } from '../fs-deps.js';
import type { RuntimeEnv } from '../path/wsl-path-bridge.js';
import { isFallbackEligibleCwd, type CwdGuardDeps } from './cwd-root-guard.js';

// spec §6.2 8단계 판정 — AC-2 · AC-8. 형식 단계(2·3·5)는 fs stub 주입으로 검증해
// darwin CI 에서 UNC·`C:\` realpath 실패가 오탐을 만들지 않게 한다.

const DIRECTORY_STATS: FsStatsLike = {
  size: 0,
  mode: 0o755,
  mtimeMs: 0,
  ino: 0,
  isFile: () => false,
  isDirectory: () => true,
};

const stubFs = (mapping: Readonly<Record<string, string>>): CwdGuardDeps['fs'] => ({
  realpath: async (path) => {
    const mapped = mapping[path];
    if (mapped === undefined) {
      throw new Error(`ENOENT: no such file or directory, realpath '${path}'`);
    }
    return mapped;
  },
  stat: async () => DIRECTORY_STATS,
});

describe('isFallbackEligibleCwd (spec §6.2)', () => {
  let base: string;
  let home: string;
  let work: string;
  let sibling: string;

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-cwd-guard-')));
    home = join(base, 'home');
    work = join(home, 'site', 'demo');
    sibling = join(base, 'sibling');
    for (const dir of [home, work, sibling]) {
      mkdirSync(dir, { recursive: true });
    }
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const deps = (homeDir: string = home, runtime: RuntimeEnv = 'darwin'): CwdGuardDeps => ({
    fs: nodeFsDeps,
    homeDir,
    runtime,
  });

  it('blocks empty and whitespace-only cwd values', async () => {
    await expect(isFallbackEligibleCwd('', deps())).resolves.toBe(false);
    await expect(isFallbackEligibleCwd('   ', deps())).resolves.toBe(false);
  });

  it('blocks win32 drive-relative values before realpath (E-4)', async () => {
    await expect(isFallbackEligibleCwd('C:', deps(home, 'win32'))).resolves.toBe(false);
    await expect(isFallbackEligibleCwd('c:', deps(home, 'win32'))).resolves.toBe(false);
  });

  it('blocks UNC roots but allows a UNC project subdirectory (E-5)', async () => {
    const share = '\\\\server\\share';
    const distro = '\\\\wsl$\\Ubuntu';
    await expect(isFallbackEligibleCwd(share, deps(home, 'win32'))).resolves.toBe(false);
    await expect(isFallbackEligibleCwd(distro, deps(home, 'win32'))).resolves.toBe(false);
    await expect(isFallbackEligibleCwd(`${distro}\\`, deps(home, 'win32'))).resolves.toBe(false);

    const project = '\\\\wsl$\\Ubuntu\\home\\me\\demo';
    await expect(
      isFallbackEligibleCwd(project, {
        fs: stubFs({ [project]: '/srv/apps/demo' }),
        homeDir: '/Users/me',
        runtime: 'win32',
      }),
    ).resolves.toBe(true);
  });

  it('blocks relative paths before touching the filesystem', async () => {
    await expect(isFallbackEligibleCwd('relative/dir', deps())).resolves.toBe(false);
    await expect(isFallbackEligibleCwd('./site', deps())).resolves.toBe(false);
    await expect(isFallbackEligibleCwd('../parent', deps())).resolves.toBe(false);
  });

  it('blocks filesystem roots', async () => {
    await expect(isFallbackEligibleCwd('/', deps())).resolves.toBe(false);
    await expect(isFallbackEligibleCwd('C:\\', deps(home, 'win32'))).resolves.toBe(false);
    await expect(isFallbackEligibleCwd('D:\\', deps(home, 'win32'))).resolves.toBe(false);
    await expect(isFallbackEligibleCwd('\\\\wsl$\\Ubuntu\\', deps(home, 'win32'))).resolves.toBe(
      false,
    );
  });

  it('blocks the home directory itself', async () => {
    await expect(isFallbackEligibleCwd(home, deps())).resolves.toBe(false);
  });

  it('blocks every ancestor of the home directory (E-3)', async () => {
    await expect(isFallbackEligibleCwd(base, deps())).resolves.toBe(false);
    await expect(isFallbackEligibleCwd(dirname(base), deps())).resolves.toBe(false);
    await expect(
      isFallbackEligibleCwd('/Users', {
        fs: stubFs({ '/Users': '/Users' }),
        homeDir: '/Users/me',
        runtime: 'darwin',
      }),
    ).resolves.toBe(false);
    await expect(
      isFallbackEligibleCwd('/home', {
        fs: stubFs({ '/home': '/home' }),
        homeDir: '/home/me',
        runtime: 'linux',
      }),
    ).resolves.toBe(false);
  });

  it('allows a markerless directory under home and a sibling of home', async () => {
    await expect(isFallbackEligibleCwd(work, deps())).resolves.toBe(true);
    await expect(isFallbackEligibleCwd(sibling, deps())).resolves.toBe(true);
    await expect(isFallbackEligibleCwd(work, deps(home, 'linux'))).resolves.toBe(true);
  });

  it('blocks a symlink that resolves to the home directory (E-7)', async () => {
    const link = join(base, 'home-link');
    symlinkSync(home, link, 'dir');
    await expect(isFallbackEligibleCwd(link, deps())).resolves.toBe(false);
  });

  it('blocks missing paths and regular files (E-7 · E-8)', async () => {
    await expect(isFallbackEligibleCwd(join(base, 'missing'), deps())).resolves.toBe(false);
    const file = join(base, 'index.html');
    writeFileSync(file, '<!doctype html>\n');
    await expect(isFallbackEligibleCwd(file, deps())).resolves.toBe(false);
  });

  it('downgrades fs failures to false without throwing', async () => {
    const realpathThrows: CwdGuardDeps['fs'] = {
      realpath: async () => {
        throw new Error('EACCES');
      },
      stat: async () => DIRECTORY_STATS,
    };
    await expect(
      isFallbackEligibleCwd(work, { fs: realpathThrows, homeDir: home, runtime: 'darwin' }),
    ).resolves.toBe(false);

    const statThrows: CwdGuardDeps['fs'] = {
      realpath: async (path) => nodeFsDeps.realpath(path),
      stat: async () => {
        throw new Error('EIO');
      },
    };
    await expect(
      isFallbackEligibleCwd(work, { fs: statThrows, homeDir: home, runtime: 'darwin' }),
    ).resolves.toBe(false);
  });
});
