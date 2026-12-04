import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PendingChange, SourceAnchorVerification } from '@csspicker/shared';
import { createCodeAnchorVerifier } from '../anchor/code-anchor-verifier.js';
import { nodeFsDeps } from '../fs-deps.js';
import { draftInput, pendingChange } from '../testing/fixtures.js';
import {
  createWorkspaceIsolationFilter,
  type IsolationFs,
  type WorkspaceIsolationFilter,
} from './workspace-isolation-filter.js';

// spec §6.6.5 · FR-12 — 격리 필터 단위 테스트(실제 임시 트리, realpath 절대경로)
const BUTTON_TSX = [
  'export function Button() {',
  '  return (',
  '    <div>',
  '      <button className="btn">Save</button>',
  '    </div>',
  '  );',
  '}',
  '',
].join('\n');

describe('createWorkspaceIsolationFilter', () => {
  let base: string;
  let projectA: string;
  let projectB: string;
  let filter: WorkspaceIsolationFilter;

  const write = (path: string, content: string): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-isolation-')));
    projectA = join(base, 'project-a');
    projectB = join(base, 'project-b');
    for (const root of [projectA, projectB, `${projectA}-other`]) {
      write(join(root, 'package.json'), '{}');
      write(join(root, 'src', 'components', 'Button.tsx'), BUTTON_TSX);
    }
    write(join(projectA, 'apps', 'web', 'package.json'), '{}');
    filter = createWorkspaceIsolationFilter({
      fs: nodeFsDeps,
      verify: createCodeAnchorVerifier(nodeFsDeps),
      runtime: 'darwin',
    });
  });
  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const confirmed = (projectRoot: string): PendingChange =>
    pendingChange({
      verification: {
        confidence: 'exact',
        projectRoot,
        rootResolutionSource: 'manual-binding',
        originalLine: 4,
        originalColumn: 1,
        matchCount: 1,
      },
    });

  const unresolved = (
    file: string,
    overrides: Partial<SourceAnchorVerification> = {},
    source: PendingChange['reactTarget']['location']['source'] = 'debugSource',
  ): PendingChange => {
    const input = draftInput();
    return pendingChange({
      reactTarget: { ...input.reactTarget, location: { file, line: 4, column: 7, source } },
      verification: {
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 0,
        reason: 'file-not-found',
        ...overrides,
      },
    });
  };

  const ids = (changes: readonly PendingChange[]): string[] => changes.map((change) => change.id);

  it('returns everything with workspace-root-not-provided only when workspaceRoot is omitted', () => {
    const changes = [confirmed(projectA), confirmed(projectB)];
    const result = filter.apply(changes);
    expect(ids(result.included)).toEqual(ids(changes));
    expect(result.updated).toEqual([]);
    expect(result.warnings?.map((w) => w.code)).toEqual(['workspace-root-not-provided']);
    expect(filter.apply(changes, projectA).warnings).toBeUndefined();
  });

  it('includes confirmed items with the same or nested projectRoot and excludes other projects', () => {
    const a = confirmed(projectA);
    const b = confirmed(projectB);
    const nested = confirmed(join(projectA, 'apps', 'web'));
    const prefixSibling = confirmed(`${projectA}-other`);
    const changes = [a, b, nested, prefixSibling];
    expect(ids(filter.apply(changes, projectA).included)).toEqual([a.id, nested.id]);
    // workspaceRoot 가 projectRoot 하위여도 포함 관계로 인정
    expect(ids(filter.apply(changes, join(projectA, 'apps', 'web')).included)).toEqual([
      a.id,
      nested.id,
    ]);
    expect(ids(filter.apply(changes, projectB).included)).toEqual([b.id]);
  });

  it('realpaths workspaceRoot (symlink · trailing slash) before comparing', () => {
    const link = join(base, 'link-to-a');
    symlinkSync(projectA, link, 'dir');
    const a = confirmed(projectA);
    const b = confirmed(projectB);
    expect(ids(filter.apply([a, b], link).included)).toEqual([a.id]);
    expect(ids(filter.apply([a, b], `${projectA}/`).included)).toEqual([a.id]);
  });

  it('excludes everything for a relative, missing or non-directory workspaceRoot (no cwd fallback)', () => {
    const a = confirmed(projectA);
    for (const root of [
      'project-a',
      './project-a',
      join(base, 'missing'),
      join(projectA, 'package.json'),
    ]) {
      expect(filter.apply([a], root)).toEqual({ included: [], updated: [] });
    }
    expect(filter.normalizeWorkspaceRoot('project-a')).toBeNull();
  });

  it('cross-confirms unresolved items that exist under workspaceRoot and re-verifies the anchor', () => {
    const item = unresolved('src/components/Button.tsx');
    const result = filter.apply([item], projectA);
    expect(ids(result.included)).toEqual([item.id]);
    expect(result.updated).toEqual(result.included);
    const [updated] = result.updated;
    expect(updated?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: projectA,
      rootResolutionSource: 'workspace-root-cross-check',
      resolvedFile: join(projectA, 'src', 'components', 'Button.tsx'),
      resolvedRelativeFile: 'src/components/Button.tsx',
      resolvedLine: 4,
    });
    expect(updated?.reactTarget.location).toMatchObject({
      file: 'src/components/Button.tsx',
      line: 4,
    });
    expect(updated?.status).toBe(item.status);
    // 입력 객체는 변경하지 않는다
    expect(item.verification?.rootResolutionSource).toBe('unresolved');
  });

  it('does not cross-confirm when the anchor re-verification is ambiguous (excluded, not updated)', () => {
    const item = unresolved('src/components/Button.tsx');
    const shifted = {
      ...item,
      reactTarget: {
        ...item.reactTarget,
        location: { ...item.reactTarget.location, line: 7 },
        fingerprint: { ...item.reactTarget.fingerprint, staticClassTokens: ['nope'] },
      },
    };
    expect(filter.apply([shifted], projectA)).toEqual({ included: [], updated: [] });
    expect(shifted.verification?.rootResolutionSource).toBe('unresolved');
  });

  it('same relative path in A and B: only the project whose anchor matches cross-confirms', () => {
    write(join(projectB, 'src', 'App.tsx'), BUTTON_TSX);
    write(join(projectA, 'src', 'App.tsx'), 'export const App = () => <main className="app" />;\n');
    const item = unresolved('src/App.tsx');
    expect(filter.apply([item], projectA)).toEqual({ included: [], updated: [] });
    const result = filter.apply([item], projectB);
    expect(ids(result.included)).toEqual([item.id]);
    expect(result.updated[0]?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: projectB,
      rootResolutionSource: 'workspace-root-cross-check',
    });
  });

  it('excludes unresolved items that do not exist under workspaceRoot, non-local origins and unresolved locations', () => {
    const missing = unresolved('src/components/Missing.tsx');
    const escape = unresolved('../project-b/src/components/Button.tsx');
    const nonLocal = unresolved('src/components/Button.tsx', { reason: 'non-local-origin' });
    const bundle = unresolved('http://localhost:5173/assets/index.js', {}, 'unresolved');
    const noVerification = { ...unresolved('src/components/Button.tsx') };
    delete noVerification.verification;
    const result = filter.apply([missing, escape, nonLocal, bundle, noVerification], projectA);
    expect(ids(result.included)).toEqual([noVerification.id]);
    expect(result.updated[0]?.verification?.rootResolutionSource).toBe(
      'workspace-root-cross-check',
    );
  });

  it('normalizes a Windows-form workspaceRoot to the WSL runtime form before realpath (WSL equivalence)', () => {
    const DRIVE = '/mnt/c/work';
    const toReal = (path: string): string =>
      path.startsWith(DRIVE) ? `${base}${path.slice(DRIVE.length)}` : path;
    const fromReal = (path: string): string =>
      path.startsWith(base) ? `${DRIVE}${path.slice(base.length)}` : path;
    const wslFs: IsolationFs = {
      existsSync: (path) => nodeFsDeps.existsSync(toReal(path)),
      realpathSync: (path) => fromReal(nodeFsDeps.realpathSync(toReal(path))),
      readFileSync: (path, encoding) => nodeFsDeps.readFileSync(toReal(path), encoding),
      readdirSync: (path) => nodeFsDeps.readdirSync(toReal(path)),
      statSync: (path) => nodeFsDeps.statSync(toReal(path)),
    };
    const wslFilter = createWorkspaceIsolationFilter({
      fs: wslFs,
      verify: createCodeAnchorVerifier(wslFs),
      runtime: 'wsl',
    });
    const a = confirmed(`${DRIVE}/project-a`);
    const b = confirmed(`${DRIVE}/project-b`);
    expect(wslFilter.normalizeWorkspaceRoot('C:\\work\\project-a')).toBe(`${DRIVE}/project-a`);
    expect(ids(wslFilter.apply([a, b], 'C:\\work\\project-a').included)).toEqual([a.id]);
    expect(ids(wslFilter.apply([a, b], 'c:/work/project-b/').included)).toEqual([b.id]);
  });
});
