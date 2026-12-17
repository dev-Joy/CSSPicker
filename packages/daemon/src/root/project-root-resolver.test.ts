import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeFsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { runtimeDirPath } from '../runtime-file.js';
import { PACKAGE_DIR, createProjectTree, type ProjectTree } from '../testing/project-tree.js';
import { createManualBindingStore, type ManualBindingStore } from './manual-bindings.js';
import type { CwdQuery, CwdQueryResult } from './os-adapters/types.js';
import {
  createProjectRootResolver,
  loopbackPortOf,
  type ResolverFs,
} from './project-root-resolver.js';

describe('createProjectRootResolver (spec §6.6.1 3단 확정)', () => {
  let tree: ProjectTree;
  let manual: ManualBindingStore;
  let clock: number;
  let cwdResult: CwdQueryResult | null;
  let cwdCalls: number[];
  const cwdQuery: CwdQuery = async (port) => {
    cwdCalls.push(port);
    return cwdResult;
  };

  beforeEach(async () => {
    tree = createProjectTree();
    manual = await createManualBindingStore({
      homeDir: join(tree.base, 'home'),
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
    clock = 1_000;
    cwdResult = null;
    cwdCalls = [];
  });
  afterEach(() => tree.remove());

  const create = () =>
    createProjectRootResolver({
      manual,
      cwdQuery,
      fs: nodeFsDeps,
      homeDir: join(tree.base, 'home'),
      runtime: 'darwin',
      now: () => clock,
    });

  it('priority: manual > port cwd (with in-root hint refinement) > workspaceRoot cross-check', async () => {
    const resolver = create();
    const input = {
      origin: 'http://localhost:5173',
      absolutePathHints: [tree.files.uiButton],
      relativePath: 'src/App.tsx',
      workspaceRoot: tree.root,
    };
    cwdResult = { cwd: join(tree.root, 'apps', 'web'), source: 'port-process-cwd' };

    await manual.set('http://localhost:5173', tree.outside);
    expect(await resolver.resolve(input)).toEqual({
      projectRoot: tree.outside,
      source: 'manual-binding',
    });
    expect(cwdCalls).toEqual([]);
    await manual.delete('http://localhost:5173');

    // ① 포트 cwd 로 모노레포 루트를 먼저 확정한 뒤, 루트 내부 힌트로 정밀화
    expect(await resolver.resolve(input)).toEqual({
      projectRoot: tree.root,
      source: 'absolute-path-walkup',
    });
    expect(cwdCalls).toEqual([5173]);

    // 힌트 없으면 캐시된 포트 cwd 결과 반환(힌트 결과는 캐시하지 않음)
    expect(await resolver.resolve({ ...input, absolutePathHints: [] })).toEqual({
      projectRoot: tree.root,
      source: 'port-process-cwd',
    });
    expect(cwdCalls).toEqual([5173]);

    // ② 교차 확인
    cwdResult = null;
    resolver.invalidate();
    expect(await resolver.resolve({ ...input, absolutePathHints: [] })).toEqual({
      projectRoot: tree.root,
      source: 'workspace-root-cross-check',
    });

    // 모두 실패
    expect(await resolver.resolve({ origin: 'http://localhost:5173' })).toEqual({
      source: 'unresolved',
    });
  });

  it('cross-check requires a unique match under workspaceRoot', async () => {
    const resolver = create();
    expect(
      await resolver.resolve({
        origin: 'http://localhost:4000',
        relativePath: 'src/components/Button.tsx',
        workspaceRoot: tree.root,
      }),
    ).toEqual({ source: 'unresolved' });
    expect(
      await resolver.resolve({
        origin: 'http://localhost:4000',
        relativePath: 'src/app/page.tsx',
        workspaceRoot: tree.root,
      }),
    ).toEqual({ projectRoot: tree.root, source: 'workspace-root-cross-check' });
  });

  it('non-local origins only consult manual bindings (E-07)', async () => {
    const resolver = create();
    cwdResult = { cwd: tree.root, source: 'port-process-cwd' };
    const input = { origin: 'http://192.168.0.10:3000', absolutePathHints: [tree.files.appTsx] };
    expect(await resolver.resolve(input)).toEqual({
      source: 'unresolved',
      reason: 'non-local-origin',
    });
    expect(await resolver.resolve({ origin: 'not a url' })).toEqual({
      source: 'unresolved',
      reason: 'non-local-origin',
    });
    expect(cwdCalls).toEqual([]);
    await manual.set('http://192.168.0.10:3000', tree.root);
    expect(await resolver.resolve(input)).toEqual({
      projectRoot: tree.root,
      source: 'manual-binding',
    });
  });

  it('caches port cwd per origin key for 10s and invalidates on manual binding change', async () => {
    const resolver = create();
    cwdResult = { cwd: tree.root, source: 'port-process-cwd' };
    await resolver.resolve({ origin: 'http://localhost:5173' });
    await resolver.resolve({ origin: 'http://127.0.0.1:5173' });
    expect(cwdCalls).toEqual([5173]);
    await resolver.resolve({ origin: 'http://localhost:3000' });
    expect(cwdCalls).toEqual([5173, 3000]);

    clock += 10_001;
    await resolver.resolve({ origin: 'http://localhost:5173' });
    expect(cwdCalls).toEqual([5173, 3000, 5173]);

    await manual.set('http://localhost:5173', tree.root);
    await manual.delete('http://localhost:5173');
    await resolver.resolve({ origin: 'http://localhost:5173' });
    expect(cwdCalls).toEqual([5173, 3000, 5173, 5173]);
  });

  it('falls back to the port cwd when no workspace markers exist (FR-1)', async () => {
    const resolver = create();
    cwdResult = { cwd: join(tree.base, 'missing'), source: 'port-process-cwd' };
    expect(await resolver.resolve({ origin: 'http://localhost:5173' })).toEqual({
      source: 'unresolved',
    });
    resolver.invalidate('http://localhost:5173');
    cwdResult = { cwd: tree.unrelated, source: 'port-process-cwd' };
    expect(await resolver.resolve({ origin: 'http://localhost:5173' })).toEqual({
      projectRoot: tree.unrelated,
      source: 'port-cwd-fallback',
    });
  });

  it('keeps unresolved when the port cwd is the home directory or its ancestor (E-1 · E-3)', async () => {
    const homeDir = join(tree.base, 'home');
    mkdirSync(homeDir, { recursive: true });
    const resolver = create();
    for (const cwd of [homeDir, tree.base, '/']) {
      resolver.invalidate('http://localhost:5173');
      cwdResult = { cwd, source: 'port-process-cwd' };
      expect(await resolver.resolve({ origin: 'http://localhost:5173' })).toEqual({
        source: 'unresolved',
      });
    }
  });

  it('is independent of the daemon working directory (NFR-03)', async () => {
    const resolver = create();
    process.chdir(tree.unrelated);
    try {
      expect(
        await resolver.resolve({
          origin: 'http://localhost:5173',
          absolutePathHints: ['src/App.tsx'],
          relativePath: 'src/App.tsx',
          workspaceRoot: 'monorepo',
        }),
      ).toEqual({ source: 'unresolved' });
      process.chdir(tree.base);
      // cwd 기준이면 'monorepo' 가 해석되겠지만 상대 workspaceRoot 는 거부된다
      expect(
        await resolver.resolve({
          origin: 'http://localhost:5173',
          relativePath: 'src/App.tsx',
          workspaceRoot: 'monorepo',
        }),
      ).toEqual({ source: 'unresolved' });
      expect(
        await resolver.resolve({
          origin: 'http://localhost:5173',
          relativePath: 'src/App.tsx',
          workspaceRoot: tree.root,
        }),
      ).toEqual({ projectRoot: tree.root, source: 'workspace-root-cross-check' });
    } finally {
      process.chdir(PACKAGE_DIR);
    }
  });
});

describe('loopbackPortOf', () => {
  it('extracts the port of loopback origin keys only', () => {
    expect(loopbackPortOf('http://127.0.0.1:5173')).toBe(5173);
    expect(loopbackPortOf('https://example.com:443')).toBeNull();
    expect(loopbackPortOf('nope')).toBeNull();
  });
});

describe('createProjectRootResolver FR-6 attack scenarios (AC-1 · AC-2)', () => {
  let base: string;
  let homeRoot: string;
  let projRoot: string;
  let otherRoot: string;
  let sshConfig: string;
  let manual: ManualBindingStore;
  let cwdResult: CwdQueryResult | null;

  beforeEach(async () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-root-attack-')));
    homeRoot = join(base, 'home');
    projRoot = join(homeRoot, 'proj');
    otherRoot = join(homeRoot, 'other');
    sshConfig = join(homeRoot, '.ssh', 'config');

    for (const root of [homeRoot, projRoot, otherRoot]) {
      mkdirSync(join(root, '.git'), { recursive: true });
      writeFileSync(join(root, 'package.json'), '{}');
    }
    mkdirSync(join(homeRoot, '.ssh'), { recursive: true });
    writeFileSync(sshConfig, 'Host *\n');

    manual = await createManualBindingStore({
      homeDir: join(base, 'daemon-home'),
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
    cwdResult = null;
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const create = () =>
    createProjectRootResolver({
      manual,
      cwdQuery: async () => cwdResult,
      fs: nodeFsDeps,
      homeDir: homeRoot,
      runtime: 'darwin',
    });

  it('AC-1: outside absolutePathHint cannot override port-process-cwd to an ancestor root', async () => {
    const resolver = create();
    cwdResult = { cwd: projRoot, source: 'port-process-cwd' };

    const result = await resolver.resolve({
      origin: 'http://localhost:5173',
      absolutePathHints: [sshConfig],
    });

    expect(result.projectRoot).toBe(projRoot);
    expect(result.projectRoot).not.toBe(homeRoot);
    expect(result.source).toBe('port-process-cwd');
  });

  it('AC-2: outside absolutePathHint is ignored when port cwd lookup is unavailable', async () => {
    const resolver = create();
    cwdResult = null;

    const result = await resolver.resolve({
      origin: 'http://localhost:5173',
      absolutePathHints: [sshConfig],
    });

    expect(result.projectRoot).not.toBe(homeRoot);
    expect(result.source).toBe('unresolved');
  });

  it('AC-5: adopts in-root nested package hint inside port-process-cwd root', async () => {
    const subRoot = join(projRoot, 'packages', 'sub');
    const subFile = join(subRoot, 'src', 'index.ts');
    mkdirSync(join(subRoot, '.git'), { recursive: true });
    mkdirSync(join(subRoot, 'src'), { recursive: true });
    writeFileSync(join(subRoot, 'package.json'), '{}');
    writeFileSync(subFile, 'export const ok = true;\n');

    const resolver = create();
    cwdResult = { cwd: projRoot, source: 'port-process-cwd' };

    const result = await resolver.resolve({
      origin: 'http://localhost:5173',
      absolutePathHints: [subFile],
    });

    expect(result).toEqual({
      projectRoot: subRoot,
      source: 'absolute-path-walkup',
    });
  });

  it('E-1/E-3: ignores a symlink inside port root that points outside the root', async () => {
    const outsideFile = join(otherRoot, 'secret.ts');
    writeFileSync(outsideFile, 'export const secret = 1;\n');
    const linkPath = join(projRoot, 'linked-secret.ts');
    symlinkSync(outsideFile, linkPath);

    const resolver = create();
    cwdResult = { cwd: projRoot, source: 'port-process-cwd' };

    const result = await resolver.resolve({
      origin: 'http://localhost:5173',
      absolutePathHints: [linkPath],
    });

    expect(result).toEqual({
      projectRoot: projRoot,
      source: 'port-process-cwd',
    });
  });

  it('E-8: falls back to portRoot without crashing when realpath throws on a hint', async () => {
    const blockedHint = join(projRoot, 'unreadable.ts');
    writeFileSync(blockedHint, 'export {};\n');

    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => ({ cwd: projRoot, source: 'port-process-cwd' }),
      fs: {
        ...nodeFsDeps,
        realpath: async (path) => {
          if (path === blockedHint) {
            throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
          }
          return nodeFsDeps.realpath(path);
        },
      },
      homeDir: homeRoot,
      runtime: 'darwin',
    });

    const result = await resolver.resolve({
      origin: 'http://localhost:5173',
      absolutePathHints: [blockedHint],
    });

    expect(result).toEqual({
      projectRoot: projRoot,
      source: 'port-process-cwd',
    });
  });
});

const createMappedFs = (
  mounts: ReadonlyArray<{ readonly virtual: string; readonly real: string }>,
): { fs: ResolverFs; virtualOf: (realPath: string) => string } => {
  const ordered = [...mounts].sort((left, right) => right.virtual.length - left.virtual.length);
  const toReal = (path: string): string => {
    // posix path.join(`//wsl$/...`, ...) collapses the leading double slash.
    const candidate = path.startsWith('/wsl$/') ? `//${path.slice(1)}` : path;
    for (const mount of ordered) {
      if (candidate === mount.virtual) {
        return mount.real;
      }
      if (candidate.startsWith(`${mount.virtual}/`)) {
        return join(mount.real, candidate.slice(mount.virtual.length + 1));
      }
    }
    return path;
  };
  const toVirtual = (realPath: string): string => {
    for (const mount of ordered) {
      if (realPath === mount.real) {
        return mount.virtual;
      }
      if (realPath.startsWith(`${mount.real}/`)) {
        return `${mount.virtual}/${realPath.slice(mount.real.length + 1)}`;
      }
    }
    return realPath;
  };
  return {
    virtualOf: toVirtual,
    fs: {
      exists: (path) => nodeFsDeps.exists(toReal(path)),
      realpath: async (path) => toVirtual(await nodeFsDeps.realpath(toReal(path))),
      readFile: (path, encoding) => nodeFsDeps.readFile(toReal(path), encoding),
      readdir: (path) => nodeFsDeps.readdir(toReal(path)),
      stat: (path) => nodeFsDeps.stat(toReal(path)),
    },
  };
};

const makeMarkerProject = (base: string, name: string): { root: string; file: string } => {
  const root = join(base, name);
  mkdirSync(join(root, '.git'), { recursive: true });
  writeFileSync(join(root, 'package.json'), '{}');
  const file = join(root, 'src', 'components', 'Button.tsx');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, 'export function Button() { return null; }\n');
  return { root, file };
};

describe('createProjectRootResolver page-hint-walkup (INT-20261217-182318 AC-01·AC-02·AC-06)', () => {
  let base: string;
  let manualHome: string;
  let manual: ManualBindingStore;
  const removes: string[] = [];

  beforeEach(async () => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-hint-resolver-')));
    manualHome = join(base, 'daemon-home');
    manual = await createManualBindingStore({
      homeDir: manualHome,
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
  });

  afterEach(() => {
    for (const path of removes.splice(0)) {
      rmSync(path, { recursive: true, force: true });
    }
    rmSync(base, { recursive: true, force: true });
  });

  it('AC-01: priority manual > port/absolute walkup > page-hint > workspace cross-check > unresolved', async () => {
    const hintProject = makeMarkerProject(base, 'hint-project');
    const wsProject = makeMarkerProject(base, 'ws-project');
    const portProject = makeMarkerProject(base, 'port-project');
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'darwin',
    });
    const baseInput = {
      origin: 'http://localhost:5173',
      sourcePathHints: [hintProject.file],
      workspaceRoot: wsProject.root,
      relativePath: 'src/components/Button.tsx',
    };

    // page-hint > workspaceRoot cross-check
    expect(await resolver.resolve(baseInput)).toEqual({
      projectRoot: hintProject.root,
      source: 'page-hint-walkup',
    });

    // port cwd > page-hint
    const withPort = createProjectRootResolver({
      manual,
      cwdQuery: async () => ({ cwd: portProject.root, source: 'port-process-cwd' }),
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'darwin',
    });
    expect(await withPort.resolve(baseInput)).toEqual({
      projectRoot: portProject.root,
      source: 'port-process-cwd',
    });

    // manual > port > page-hint
    await manual.set('http://localhost:5173', wsProject.root);
    expect(await withPort.resolve(baseInput)).toEqual({
      projectRoot: wsProject.root,
      source: 'manual-binding',
    });
    await manual.delete('http://localhost:5173');

    // no hints → workspace cross-check, then unresolved
    expect(await resolver.resolve({ ...baseInput, sourcePathHints: [] })).toEqual({
      projectRoot: wsProject.root,
      source: 'workspace-root-cross-check',
    });
    expect(await resolver.resolve({ origin: 'http://localhost:5173' })).toEqual({
      source: 'unresolved',
    });
  });

  it('AC-01: non-local origin ignores sourcePathHints (non-local-origin)', async () => {
    const hintProject = makeMarkerProject(base, 'hint-project');
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'darwin',
    });
    expect(
      await resolver.resolve({
        origin: 'http://192.168.0.10:3000',
        sourcePathHints: [hintProject.file],
      }),
    ).toEqual({ source: 'unresolved', reason: 'non-local-origin' });
    expect(
      await resolver.inspect({
        origin: 'http://192.168.0.10:3000',
        sourcePathHints: [hintProject.file],
      }),
    ).toEqual({
      resolution: { source: 'unresolved', reason: 'non-local-origin' },
      candidates: [],
    });
  });

  it('AC-02: runtime wsl converts a Windows drive hint and auto-resolves a unique marker root', async () => {
    const project = makeMarkerProject(base, 'win-project');
    const virtualRoot = '/mnt/c/dev/proj';
    const { fs } = createMappedFs([{ virtual: virtualRoot, real: project.root }]);
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs,
      homeDir: '/home/me',
      runtime: 'wsl',
    });
    const hint = 'C:\\dev\\proj\\src\\components\\Button.tsx';
    expect(
      await resolver.resolve({ origin: 'http://localhost:5173', sourcePathHints: [hint] }),
    ).toEqual({ projectRoot: virtualRoot, source: 'page-hint-walkup' });
    expect(
      await resolver.inspect({ origin: 'http://localhost:5173', sourcePathHints: [hint] }),
    ).toEqual({
      resolution: { projectRoot: virtualRoot, source: 'page-hint-walkup' },
      candidates: [{ projectRoot: virtualRoot, source: 'page-hint-walkup', hint }],
    });
  });

  it('AC-02: runtime win32 converts a WSL POSIX hint with wslDistro', async () => {
    const project = makeMarkerProject(base, 'wsl-project');
    const virtualRoot = '//wsl$/Ubuntu/home/me/proj';
    const { fs } = createMappedFs([{ virtual: virtualRoot, real: project.root }]);
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs,
      homeDir: '/home/me',
      runtime: 'win32',
      wslDistro: 'Ubuntu',
    });
    const hint = '/home/me/proj/src/components/Button.tsx';
    expect(
      await resolver.resolve({ origin: 'http://localhost:5173', sourcePathHints: [hint] }),
    ).toEqual({ projectRoot: virtualRoot, source: 'page-hint-walkup' });
  });

  it('AC-02: runtime wsl converts a `\\\\wsl$` UNC hint without explicit wslDistro', async () => {
    const project = makeMarkerProject(base, 'unc-project');
    const virtualRoot = '/home/me/proj';
    const { fs } = createMappedFs([{ virtual: virtualRoot, real: project.root }]);
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs,
      homeDir: '/home/me',
      runtime: 'wsl',
    });
    const hint = '\\\\wsl$\\Ubuntu\\home\\me\\proj\\src\\components\\Button.tsx';
    expect(
      await resolver.resolve({ origin: 'http://localhost:5173', sourcePathHints: [hint] }),
    ).toEqual({ projectRoot: virtualRoot, source: 'page-hint-walkup' });
  });

  it('AC-02: multiple distinct candidates are not auto-resolved (ambiguous)', async () => {
    const first = makeMarkerProject(base, 'first-project');
    const second = makeMarkerProject(base, 'second-project');
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'darwin',
    });
    const hints = [first.file, second.file];
    expect(
      await resolver.resolve({ origin: 'http://localhost:5173', sourcePathHints: hints }),
    ).toEqual({ source: 'unresolved' });
    const inspection = await resolver.inspect({
      origin: 'http://localhost:5173',
      sourcePathHints: hints,
    });
    expect(inspection.resolution).toEqual({ source: 'unresolved' });
    expect(inspection.candidates).toEqual([
      { projectRoot: first.root, source: 'page-hint-walkup', hint: first.file },
      { projectRoot: second.root, source: 'page-hint-walkup', hint: second.file },
    ]);
  });

  it('AC-02: conversion failures, relative/empty hints, missing markers and non-existent paths are ignored', async () => {
    const project = makeMarkerProject(base, 'valid-project');
    const markerless = join(base, 'markerless');
    mkdirSync(markerless, { recursive: true });
    writeFileSync(join(markerless, 'index.ts'), 'export {};\n');
    const linuxResolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'linux',
    });
    const badHints = [
      '',
      '   ',
      'src/components/Button.tsx',
      'C:\\dev\\proj\\src\\Button.tsx',
      '\\\\server\\share\\project',
      join(base, 'missing', 'Button.tsx'),
      join(markerless, 'index.ts'),
    ];
    expect(
      await linuxResolver.resolve({
        origin: 'http://localhost:5173',
        sourcePathHints: badHints,
      }),
    ).toEqual({ source: 'unresolved' });
    expect(
      (await linuxResolver.inspect({ origin: 'http://localhost:5173', sourcePathHints: badHints }))
        .candidates,
    ).toEqual([]);

    // runtime win32 Linux root without wslDistro → null (E-15, no guessing)
    const winResolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'win32',
    });
    expect(
      await winResolver.resolve({
        origin: 'http://localhost:5173',
        sourcePathHints: ['/home/me/proj/src/components/Button.tsx'],
      }),
    ).toEqual({ source: 'unresolved' });

    // runtime wsl non-WSL UNC → null
    const wslResolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'wsl',
    });
    expect(
      await wslResolver.resolve({
        origin: 'http://localhost:5173',
        sourcePathHints: [`\\\\server\\share\\project`],
      }),
    ).toEqual({ source: 'unresolved' });

    // valid hint still works on that resolver
    expect(
      await linuxResolver.resolve({
        origin: 'http://localhost:5173',
        sourcePathHints: [project.file],
      }),
    ).toEqual({ projectRoot: project.root, source: 'page-hint-walkup' });
  });

  it('AC-02: guard-blocked root (home or its ancestor) is excluded from auto-resolve and candidates', async () => {
    const home = join(base, 'real-home');
    mkdirSync(join(home, '.git'), { recursive: true });
    writeFileSync(join(home, 'package.json'), '{}');
    const file = join(home, 'src', 'App.tsx');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, 'export {};\n');
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: home,
      runtime: 'darwin',
    });
    expect(
      await resolver.resolve({ origin: 'http://localhost:5173', sourcePathHints: [file] }),
    ).toEqual({ source: 'unresolved' });
    expect(
      await resolver.inspect({ origin: 'http://localhost:5173', sourcePathHints: [file] }),
    ).toEqual({ resolution: { source: 'unresolved' }, candidates: [] });
  });

  it('inspect dedupes by realpath while preserving first hint, and prefers port candidate order', async () => {
    const tree = createProjectTree();
    try {
      const resolver = createProjectRootResolver({
        manual,
        cwdQuery: async () => null,
        fs: nodeFsDeps,
        homeDir: manualHome,
        runtime: 'darwin',
      });
      const deduped = await resolver.inspect({
        origin: 'http://localhost:5173',
        sourcePathHints: [tree.files.appTsx, tree.files.webPage, tree.files.appTsx],
      });
      expect(deduped).toEqual({
        resolution: { projectRoot: tree.root, source: 'page-hint-walkup' },
        candidates: [
          { projectRoot: tree.root, source: 'page-hint-walkup', hint: tree.files.appTsx },
        ],
      });

      // port candidate equals hint candidate → deduped to port candidate (hint omitted)
      const withSamePort = createProjectRootResolver({
        manual,
        cwdQuery: async () => ({ cwd: join(tree.root, 'apps', 'web'), source: 'port-process-cwd' }),
        fs: nodeFsDeps,
        homeDir: manualHome,
        runtime: 'darwin',
      });
      const same = await withSamePort.inspect({
        origin: 'http://localhost:5173',
        sourcePathHints: [tree.files.appTsx],
      });
      expect(same.candidates).toEqual([{ projectRoot: tree.root, source: 'port-process-cwd' }]);

      // port and hint distinct roots → port candidate first, then hint candidate
      const other = makeMarkerProject(base, 'other-project');
      const distinct = await withSamePort.inspect({
        origin: 'http://localhost:5173',
        sourcePathHints: [other.file],
      });
      expect(distinct.candidates).toEqual([
        { projectRoot: tree.root, source: 'port-process-cwd' },
        { projectRoot: other.root, source: 'page-hint-walkup', hint: other.file },
      ]);
      expect(distinct.resolution).toEqual({
        projectRoot: tree.root,
        source: 'port-process-cwd',
      });

      // manual binding wins resolution, candidates still list port/hint
      await manual.set('http://localhost:5173', tree.outside);
      const manualViewed = await resolver.inspect({
        origin: 'http://localhost:5173',
        sourcePathHints: [tree.files.appTsx],
      });
      expect(manualViewed.resolution).toEqual({
        projectRoot: tree.outside,
        source: 'manual-binding',
      });
      expect(manualViewed.candidates).toEqual([
        { projectRoot: tree.root, source: 'page-hint-walkup', hint: tree.files.appTsx },
      ]);
    } finally {
      tree.remove();
    }
  });

  it('AC-06: page-hint results use the 10s TTL memory cache, invalidate on hint/manual changes, and are never persisted', async () => {
    let clock = 1_000;
    const project = makeMarkerProject(base, 'volatile-project');
    const other = makeMarkerProject(base, 'other-hint-project');
    const resolver = createProjectRootResolver({
      manual,
      cwdQuery: async () => null,
      fs: nodeFsDeps,
      homeDir: manualHome,
      runtime: 'darwin',
      now: () => clock,
    });
    const input = { origin: 'http://localhost:5173', sourcePathHints: [project.file] };
    expect(await resolver.resolve(input)).toEqual({
      projectRoot: project.root,
      source: 'page-hint-walkup',
    });
    expect(await resolver.inspect(input)).toEqual({
      resolution: { projectRoot: project.root, source: 'page-hint-walkup' },
      candidates: [{ projectRoot: project.root, source: 'page-hint-walkup', hint: project.file }],
    });
    expect(existsSync(join(runtimeDirPath(manualHome), 'project-roots.json'))).toBe(false);
    expect(manual.list()).toEqual([]);

    // 동일 힌트는 TTL 내 재사용 — 마커 제거 직후에도 이전 확정·후보 유지
    rmSync(join(project.root, '.git'), { recursive: true, force: true });
    rmSync(join(project.root, 'package.json'), { force: true });
    expect(await resolver.resolve(input)).toEqual({
      projectRoot: project.root,
      source: 'page-hint-walkup',
    });
    expect(await resolver.inspect(input)).toEqual({
      resolution: { projectRoot: project.root, source: 'page-hint-walkup' },
      candidates: [{ projectRoot: project.root, source: 'page-hint-walkup', hint: project.file }],
    });

    // 힌트 변경 시 즉시 재계산(별도 캐시 키)
    const otherInput = { origin: 'http://localhost:5173', sourcePathHints: [other.file] };
    expect(await resolver.resolve(otherInput)).toEqual({
      projectRoot: other.root,
      source: 'page-hint-walkup',
    });

    // TTL(10_000ms) 경과 후 재계산되어 마커 제거가 반영된다
    clock += 10_001;
    expect(await resolver.resolve(input)).toEqual({ source: 'unresolved' });
    expect(await resolver.inspect(input)).toEqual({
      resolution: { source: 'unresolved' },
      candidates: [],
    });

    // manual set/delete 변경 시 해당 Origin 캐시 무효화
    const cachedOther = await resolver.resolve(otherInput);
    expect(cachedOther).toEqual({ projectRoot: other.root, source: 'page-hint-walkup' });
    // 자동 추론 결과는 project-roots.json 에 영속화되지 않는다
    expect(existsSync(join(runtimeDirPath(manualHome), 'project-roots.json'))).toBe(false);
    rmSync(join(other.root, '.git'), { recursive: true, force: true });
    rmSync(join(other.root, 'package.json'), { force: true });
    await manual.set('http://localhost:5173', base);
    expect(await resolver.resolve(otherInput)).toEqual({
      projectRoot: base,
      source: 'manual-binding',
    });
    await manual.delete('http://localhost:5173');
    expect(await resolver.resolve(otherInput)).toEqual({ source: 'unresolved' });
    expect(manual.list()).toEqual([]);
  });
});
