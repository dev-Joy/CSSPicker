import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeFsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { PACKAGE_DIR, createProjectTree, type ProjectTree } from '../testing/project-tree.js';
import { createManualBindingStore, type ManualBindingStore } from './manual-bindings.js';
import type { CwdQuery, CwdQueryResult } from './os-adapters/types.js';
import { createProjectRootResolver, loopbackPortOf } from './project-root-resolver.js';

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
