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

  beforeEach(() => {
    tree = createProjectTree();
    manual = createManualBindingStore({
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
    createProjectRootResolver({ manual, cwdQuery, fs: nodeFsDeps, now: () => clock });

  it('priority: manual > absolute walkup > port cwd > workspaceRoot cross-check', async () => {
    const resolver = create();
    const input = {
      origin: 'http://localhost:5173',
      absolutePathHints: [tree.files.uiButton],
      relativePath: 'src/App.tsx',
      workspaceRoot: tree.root,
    };
    cwdResult = { cwd: join(tree.root, 'apps', 'web'), source: 'port-process-cwd' };

    manual.set('http://localhost:5173', tree.outside);
    expect(await resolver.resolve(input)).toEqual({
      projectRoot: tree.outside,
      source: 'manual-binding',
    });
    manual.delete('http://localhost:5173');

    // ① packages/ui/package.json 에서 멈추지 않고 워크스페이스 루트까지
    expect(await resolver.resolve(input)).toEqual({
      projectRoot: tree.root,
      source: 'absolute-path-walkup',
    });
    expect(cwdCalls).toEqual([]);

    // ② 포트 cwd(apps/web) → 워크스페이스 루트로 승격
    expect(await resolver.resolve({ ...input, absolutePathHints: [] })).toEqual({
      projectRoot: tree.root,
      source: 'port-process-cwd',
    });
    expect(cwdCalls).toEqual([5173]);

    // ③ 교차 확인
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
    manual.set('http://192.168.0.10:3000', tree.root);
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

    manual.set('http://localhost:5173', tree.root);
    manual.delete('http://localhost:5173');
    await resolver.resolve({ origin: 'http://localhost:5173' });
    expect(cwdCalls).toEqual([5173, 3000, 5173, 5173]);
  });

  it('ignores cwd results that are missing or have no workspace markers', async () => {
    const resolver = create();
    cwdResult = { cwd: join(tree.base, 'missing'), source: 'port-process-cwd' };
    expect(await resolver.resolve({ origin: 'http://localhost:5173' })).toEqual({
      source: 'unresolved',
    });
    resolver.invalidate('http://localhost:5173');
    cwdResult = { cwd: tree.unrelated, source: 'port-process-cwd' };
    expect(await resolver.resolve({ origin: 'http://localhost:5173' })).toEqual({
      source: 'unresolved',
    });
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
