import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  isDomMovePendingChange,
  isTextChangePendingChange,
  type PendingChange,
  type SourceAnchorVerification,
  type StylePendingChange,
} from '@csspicker/shared';
import { createCodeAnchorVerifier } from '../anchor/code-anchor-verifier.js';
import { nodeFsDeps } from '../fs-deps.js';
import {
  domMovePendingChange,
  draftInput,
  pendingChange,
  textChangePendingChange,
} from '../testing/fixtures.js';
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

  it('returns everything with workspace-root-not-provided only when workspaceRoot is omitted', async () => {
    const changes = [confirmed(projectA), confirmed(projectB)];
    const result = await filter.apply(changes);
    expect(ids(result.included)).toEqual(ids(changes));
    expect(result.updated).toEqual([]);
    expect(result.warnings?.map((w) => w.code)).toEqual(['workspace-root-not-provided']);
    expect((await filter.apply(changes, projectA)).warnings).toBeUndefined();
  });

  it('includes confirmed items with the same or nested projectRoot and excludes other projects', async () => {
    const a = confirmed(projectA);
    const b = confirmed(projectB);
    const nested = confirmed(join(projectA, 'apps', 'web'));
    const prefixSibling = confirmed(`${projectA}-other`);
    const changes = [a, b, nested, prefixSibling];
    expect(ids((await filter.apply(changes, projectA)).included)).toEqual([a.id, nested.id]);
    // workspaceRoot 가 projectRoot 하위이면 상위 루트 항목(a)은 제외(FR-4 · AC-6)
    expect(ids((await filter.apply(changes, join(projectA, 'apps', 'web'))).included)).toEqual([
      nested.id,
    ]);
    expect(ids((await filter.apply(changes, projectB)).included)).toEqual([b.id]);
  });

  it('realpaths workspaceRoot (symlink · trailing slash) before comparing', async () => {
    const link = join(base, 'link-to-a');
    symlinkSync(projectA, link, 'dir');
    const a = confirmed(projectA);
    const b = confirmed(projectB);
    expect(ids((await filter.apply([a, b], link)).included)).toEqual([a.id]);
    expect(ids((await filter.apply([a, b], `${projectA}/`)).included)).toEqual([a.id]);
  });

  it('excludes everything for a relative, missing or non-directory workspaceRoot (no cwd fallback)', async () => {
    const a = confirmed(projectA);
    for (const root of [
      'project-a',
      './project-a',
      join(base, 'missing'),
      join(projectA, 'package.json'),
    ]) {
      expect(await filter.apply([a], root)).toEqual({ included: [], updated: [] });
    }
    expect(await filter.normalizeWorkspaceRoot('project-a')).toBeNull();
  });

  it('cross-confirms unresolved items that exist under workspaceRoot and re-verifies the anchor', async () => {
    const item = unresolved('src/components/Button.tsx');
    const result = await filter.apply([item], projectA);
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

  it('does not cross-confirm when the anchor re-verification is ambiguous (excluded, not updated)', async () => {
    const item = unresolved('src/components/Button.tsx');
    const shifted = {
      ...item,
      reactTarget: {
        ...item.reactTarget,
        location: { ...item.reactTarget.location, line: 7 },
        fingerprint: { ...item.reactTarget.fingerprint, staticClassTokens: ['nope'] },
      },
    };
    expect(await filter.apply([shifted], projectA)).toEqual({ included: [], updated: [] });
    expect(shifted.verification?.rootResolutionSource).toBe('unresolved');
  });

  it('same relative path in A and B: only the project whose anchor matches cross-confirms', async () => {
    write(join(projectB, 'src', 'App.tsx'), BUTTON_TSX);
    write(join(projectA, 'src', 'App.tsx'), 'export const App = () => <main className="app" />;\n');
    const item = unresolved('src/App.tsx');
    expect(await filter.apply([item], projectA)).toEqual({ included: [], updated: [] });
    const result = await filter.apply([item], projectB);
    expect(ids(result.included)).toEqual([item.id]);
    expect(result.updated[0]?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: projectB,
      rootResolutionSource: 'workspace-root-cross-check',
    });
  });

  it('excludes unresolved items that do not exist under workspaceRoot, non-local origins and unresolved locations', async () => {
    const missing = unresolved('src/components/Missing.tsx');
    const escape = unresolved('../project-b/src/components/Button.tsx');
    const nonLocal = unresolved('src/components/Button.tsx', { reason: 'non-local-origin' });
    const bundle = unresolved('http://localhost:5173/assets/index.js', {}, 'unresolved');
    const noVerification = { ...unresolved('src/components/Button.tsx') };
    delete noVerification.verification;
    const result = await filter.apply(
      [missing, escape, nonLocal, bundle, noVerification],
      projectA,
    );
    expect(ids(result.included)).toEqual([noVerification.id]);
    expect(result.updated[0]?.verification?.rootResolutionSource).toBe(
      'workspace-root-cross-check',
    );
  });

  describe('documentTarget items (spec §6.1.11, INT-20261211-140648)', () => {
    const documentTarget = {
      kind: 'single-html' as const,
      documentPath: '/',
      selector: '#cta',
      selectorUnique: true,
      matchCount: 1,
      classTokens: ['btn'],
      styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
    };
    const singleHtml = (verification: SourceAnchorVerification): PendingChange => {
      const input = draftInput();
      return pendingChange({
        reactTarget: {
          ...input.reactTarget,
          fiberKey: 'unknown',
          componentChain: [],
          location: { file: '', line: 1, column: 1, source: 'unresolved' },
        },
        documentTarget,
        verification,
      });
    };

    it('(a) includes an unresolved-location item whose projectRoot is confirmed and keeps documentTarget', async () => {
      const item = singleHtml({
        confidence: 'ambiguous',
        projectRoot: projectA,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
        reason: 'file-not-found',
      });
      const result = await filter.apply([item], projectA);
      expect(ids(result.included)).toEqual([item.id]);
      expect(result.included[0]?.documentTarget).toEqual(documentTarget);
      expect(ids((await filter.apply([item], projectB)).included)).toEqual([]);
    });

    it('(b) excludes an item without a confirmed projectRoot (filter-level behavior)', async () => {
      const item = singleHtml({
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
        reason: 'file-not-found',
      });
      expect(ids((await filter.apply([item], projectA)).included)).toEqual([]);
      // workspaceRoot 생략 시에는 반환되며 documentTarget 도 보존된다.
      const omitted = await filter.apply([item]);
      expect(omitted.included[0]?.documentTarget).toEqual(documentTarget);
    });

    it('(c) includes a port-cwd-fallback item under its own root and excludes it from a sibling root', async () => {
      const item = singleHtml({
        confidence: 'ambiguous',
        projectRoot: projectA,
        rootResolutionSource: 'port-cwd-fallback',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
        reason: 'file-not-found',
      });
      expect(ids((await filter.apply([item], projectA)).included)).toEqual([item.id]);
      expect(ids((await filter.apply([item], projectB)).included)).toEqual([]);
    });
  });

  const nestedProject = (): { repo: string; app: string } => {
    const app = join(projectA, 'apps', 'web');
    write(join(app, 'package.json'), '{}');
    write(join(app, 'src', 'components', 'Button.tsx'), BUTTON_TSX);
    return { repo: projectA, app };
  };

  const monorepoItem = (app: string): PendingChange => {
    const input = draftInput();
    return pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: { file: 'src/components/Button.tsx', line: 4, column: 7, source: 'debugSource' },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: 'src/components/Button.tsx',
              line: 4,
              column: 7,
              source: 'debugSource',
            },
            definitionLocation: {
              file: 'src/components/Button.tsx',
              line: 3,
              column: 1,
              source: 'debugSource',
            },
          },
        ],
      },
      verification: {
        confidence: 'exact',
        projectRoot: app,
        rootResolutionSource: 'manual-binding',
        resolvedFile: join(app, 'src', 'components', 'Button.tsx'),
        resolvedRelativeFile: 'src/components/Button.tsx',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 1,
      },
    });
  };

  it('AC-03/E-02·E-03: rebases all location paths to workspaceRoot without mutating the store item', async () => {
    const { repo, app } = nestedProject();
    const item = monorepoItem(app);
    const snapshot = structuredClone(item);

    const fromRepo = await filter.apply([item], repo);
    expect(fromRepo.included).toHaveLength(1);
    const rebased = fromRepo.included[0];
    expect(rebased?.reactTarget.location.file).toBe('apps/web/src/components/Button.tsx');
    expect(rebased?.reactTarget.componentChain[0]?.location?.file).toBe(
      'apps/web/src/components/Button.tsx',
    );
    expect(rebased?.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(
      'apps/web/src/components/Button.tsx',
    );
    expect(rebased?.verification?.resolvedRelativeFile).toBe('apps/web/src/components/Button.tsx');
    expect(rebased?.verification?.resolvedFile).toBe(join(app, 'src', 'components', 'Button.tsx'));

    const fromApp = await filter.apply([item], app);
    expect(fromApp.included[0]?.reactTarget.location.file).toBe('src/components/Button.tsx');
    expect(fromApp.included[0]?.verification?.resolvedRelativeFile).toBe(
      'src/components/Button.tsx',
    );

    // 연속 조회 후에도 스토어 원본(projectRoot 기준 상대경로)은 불변이다(FR-04).
    expect(item).toEqual(snapshot);
  });

  it('AC-04/E-05: strips only outside auxiliary fields and keeps the item', async () => {
    const { repo, app } = nestedProject();
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: { file: 'src/components/Button.tsx', line: 4, column: 7, source: 'debugSource' },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: { file: '../outside.tsx', line: 1, column: 1, source: 'debugSource' },
            definitionLocation: { file: '/etc/passwd', line: 1, column: 1, source: 'debugSource' },
          },
        ],
      },
      verification: {
        confidence: 'exact',
        projectRoot: app,
        rootResolutionSource: 'manual-binding',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 1,
      },
    });
    const snapshot = structuredClone(item);

    const withRoot = await filter.apply([item], repo);
    expect(withRoot.included).toHaveLength(1);
    expect(withRoot.included[0]?.reactTarget.location.file).toBe(
      'apps/web/src/components/Button.tsx',
    );
    expect(withRoot.included[0]?.reactTarget.componentChain[0]?.location).toBeUndefined();
    expect(withRoot.included[0]?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();

    const omitted = await filter.apply([item]);
    expect(omitted.included).toHaveLength(1);
    expect(omitted.included[0]?.reactTarget.location.file).toBe('src/components/Button.tsx');
    expect(omitted.included[0]?.reactTarget.componentChain[0]?.location).toBeUndefined();
    expect(omitted.included[0]?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();

    expect(item).toEqual(snapshot);
  });

  it('E-06: excludes a main location with a parent segment in both modes', async () => {
    const { repo, app } = nestedProject();
    const input = draftInput();
    const escape = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: { file: '../outside.tsx', line: 1, column: 1, source: 'debugSource' },
      },
      verification: {
        confidence: 'exact',
        projectRoot: app,
        rootResolutionSource: 'manual-binding',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 1,
      },
    });
    expect((await filter.apply([escape], repo)).included).toEqual([]);
    expect((await filter.apply([escape])).included).toEqual([]);
  });

  it('AC-04: strips a definitionLocation whose relative path realpaths outside workspaceRoot', async () => {
    const { repo, app } = nestedProject();
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-isolation-outside-')));
    try {
      writeFileSync(join(outside, 'Real.tsx'), BUTTON_TSX);
      symlinkSync(join(outside, 'Real.tsx'), join(app, 'src', 'components', 'Linked.tsx'));
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            line: 4,
            column: 7,
            source: 'debugSource',
          },
          componentChain: [
            {
              name: 'Button',
              isUserCode: true,
              location: {
                file: 'src/components/Button.tsx',
                line: 4,
                column: 7,
                source: 'debugSource',
              },
              definitionLocation: {
                file: 'src/components/Linked.tsx',
                line: 1,
                column: 1,
                source: 'debugSource',
              },
            },
          ],
        },
        verification: {
          confidence: 'exact',
          projectRoot: app,
          rootResolutionSource: 'manual-binding',
          originalLine: 4,
          originalColumn: 7,
          matchCount: 1,
        },
      });

      const result = await filter.apply([item], repo);
      expect(result.included).toHaveLength(1);
      expect(result.included[0]?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
      expect(result.included[0]?.reactTarget.componentChain[0]?.location?.file).toBe(
        'apps/web/src/components/Button.tsx',
      );
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('AC-04/D-01: strips a rawFile whose relative path realpaths outside workspaceRoot in designated mode', async () => {
    const { repo, app } = nestedProject();
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-isolation-outside-')));
    try {
      writeFileSync(join(outside, 'Real.tsx'), BUTTON_TSX);
      symlinkSync(join(outside, 'Real.tsx'), join(app, 'src', 'components', 'Linked.tsx'));
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            rawFile: 'src/components/Linked.tsx',
            line: 4,
            column: 7,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'exact',
          projectRoot: app,
          rootResolutionSource: 'manual-binding',
          originalLine: 4,
          originalColumn: 7,
          matchCount: 1,
        },
      });
      const snapshot = structuredClone(item);

      const result = await filter.apply([item], repo);
      expect(result.included).toHaveLength(1);
      expect(result.included[0]?.reactTarget.location.rawFile).toBeUndefined();
      expect(result.included[0]?.reactTarget.location.file).toBe(
        'apps/web/src/components/Button.tsx',
      );
      // 스토어 원본은 불변이다(FR-04).
      expect(item).toEqual(snapshot);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('AC-04/D-01: removes only the workspaceRoot-escaping symlink entry from candidateFiles in designated mode', async () => {
    const { repo, app } = nestedProject();
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-isolation-outside-')));
    try {
      writeFileSync(join(outside, 'Real.tsx'), BUTTON_TSX);
      symlinkSync(join(outside, 'Real.tsx'), join(app, 'src', 'components', 'Linked.tsx'));
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            line: 4,
            column: 7,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'exact',
          projectRoot: app,
          rootResolutionSource: 'manual-binding',
          originalLine: 4,
          originalColumn: 7,
          matchCount: 1,
          candidateFiles: ['src/components/Button.tsx', 'src/components/Linked.tsx'],
        },
      });
      const snapshot = structuredClone(item);

      const result = await filter.apply([item], repo);
      expect(result.included).toHaveLength(1);
      expect(result.included[0]?.verification?.candidateFiles).toEqual([
        'src/components/Button.tsx',
      ]);
      // 스토어 원본은 불변이다(FR-04).
      expect(item).toEqual(snapshot);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('AC-04/D-01: keeps a relative symlink to a sibling package inside workspaceRoot (no false positive)', async () => {
    const { repo, app } = nestedProject();
    const sibling = join(repo, 'packages', 'shared', 'src', 'Shared.tsx');
    write(sibling, BUTTON_TSX);
    // 링크 디렉터리(app/src/components) 기준 상대 symlink — 모노레포 형제 패키지를 가리킨다.
    symlinkSync(
      '../../../../packages/shared/src/Shared.tsx',
      join(app, 'src', 'components', 'SiblingLink.tsx'),
    );
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: 'src/components/Button.tsx',
          rawFile: 'src/components/SiblingLink.tsx',
          line: 4,
          column: 7,
          source: 'debugSource',
        },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: 'src/components/Button.tsx',
              line: 4,
              column: 7,
              source: 'debugSource',
            },
            definitionLocation: {
              file: 'src/components/SiblingLink.tsx',
              line: 3,
              column: 1,
              source: 'debugSource',
            },
          },
        ],
      },
      verification: {
        confidence: 'exact',
        projectRoot: app,
        rootResolutionSource: 'manual-binding',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 1,
        candidateFiles: ['src/components/Button.tsx', 'src/components/SiblingLink.tsx'],
      },
    });

    const result = await filter.apply([item], repo);
    expect(result.included).toHaveLength(1);
    expect(result.included[0]?.reactTarget.location.rawFile).toBe('src/components/SiblingLink.tsx');
    expect(result.included[0]?.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(
      'apps/web/src/components/SiblingLink.tsx',
    );
    expect(result.included[0]?.verification?.candidateFiles).toEqual([
      'src/components/Button.tsx',
      'src/components/SiblingLink.tsx',
    ]);
  });

  it('AC-04/D-01: strips definitionLocation·rawFile·candidateFiles symlink escapes in omitted mode', async () => {
    const { app } = nestedProject();
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-isolation-outside-')));
    try {
      writeFileSync(join(outside, 'Real.tsx'), BUTTON_TSX);
      symlinkSync(join(outside, 'Real.tsx'), join(app, 'src', 'components', 'Linked.tsx'));
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            line: 4,
            column: 7,
            source: 'debugSource',
            rawFile: 'src/components/Linked.tsx',
          },
          componentChain: [
            {
              name: 'Button',
              isUserCode: true,
              location: {
                file: 'src/components/Button.tsx',
                line: 4,
                column: 7,
                source: 'debugSource',
              },
              definitionLocation: {
                file: 'src/components/Linked.tsx',
                line: 1,
                column: 1,
                source: 'debugSource',
              },
            },
          ],
        },
        verification: {
          confidence: 'exact',
          projectRoot: app,
          rootResolutionSource: 'manual-binding',
          originalLine: 4,
          originalColumn: 7,
          matchCount: 1,
          candidateFiles: ['src/components/Button.tsx', 'src/components/Linked.tsx'],
        },
      });
      const snapshot = structuredClone(item);

      const result = await filter.apply([item]);
      expect(result.included).toHaveLength(1);
      const included = result.included[0];
      expect(included?.reactTarget.location.file).toBe('src/components/Button.tsx');
      expect(included?.reactTarget.location.rawFile).toBeUndefined();
      expect(included?.reactTarget.componentChain[0]?.location?.file).toBe(
        'src/components/Button.tsx',
      );
      expect(included?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
      expect(included?.verification?.candidateFiles).toEqual(['src/components/Button.tsx']);
      expect(result.warnings?.map((warning) => warning.code)).toEqual([
        'workspace-root-not-provided',
      ]);
      // 스토어 원본은 불변이다(FR-04).
      expect(item).toEqual(snapshot);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('AC-04/D-01: excludes an item whose main location realpaths outside projectRoot in omitted mode', async () => {
    const { app } = nestedProject();
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-isolation-outside-')));
    try {
      writeFileSync(join(outside, 'Real.tsx'), BUTTON_TSX);
      symlinkSync(join(outside, 'Real.tsx'), join(app, 'src', 'components', 'Linked.tsx'));
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Linked.tsx',
            line: 1,
            column: 1,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'exact',
          projectRoot: app,
          rootResolutionSource: 'manual-binding',
          originalLine: 1,
          originalColumn: 1,
          matchCount: 1,
        },
      });
      expect((await filter.apply([item])).included).toEqual([]);
      // 지정 모드에서도 동일하게 제외됨을 유지한다(회귀 방지).
      expect((await filter.apply([item], projectA)).included).toEqual([]);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('AC-04/D-01: keeps projectRoot-internal symlinks in omitted mode (no false positive)', async () => {
    const { app } = nestedProject();
    symlinkSync(
      join(app, 'src', 'components', 'Button.tsx'),
      join(app, 'src', 'components', 'InsideLink.tsx'),
    );
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: { file: 'src/components/Button.tsx', line: 4, column: 7, source: 'debugSource' },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: 'src/components/InsideLink.tsx',
              line: 4,
              column: 7,
              source: 'debugSource',
            },
            definitionLocation: {
              file: 'src/components/InsideLink.tsx',
              line: 3,
              column: 1,
              source: 'debugSource',
            },
          },
        ],
      },
      verification: {
        confidence: 'exact',
        projectRoot: app,
        rootResolutionSource: 'manual-binding',
        resolvedFile: join(app, 'src', 'components', 'Button.tsx'),
        resolvedRelativeFile: 'src/components/Button.tsx',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 1,
      },
    });

    const result = await filter.apply([item]);
    expect(result.included).toHaveLength(1);
    expect(result.included[0]?.reactTarget.location.file).toBe('src/components/Button.tsx');
    expect(result.included[0]?.reactTarget.componentChain[0]?.location?.file).toBe(
      'src/components/InsideLink.tsx',
    );
    expect(result.included[0]?.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(
      'src/components/InsideLink.tsx',
    );
    expect(result.included[0]?.verification?.resolvedRelativeFile).toBe(
      'src/components/Button.tsx',
    );
  });

  it('AC-06/E-08: keeps projectRoot-relative paths and the warning when workspaceRoot is omitted', async () => {
    const { app } = nestedProject();
    const item = monorepoItem(app);
    const result = await filter.apply([item]);
    expect(result.included).toHaveLength(1);
    expect(result.included[0]?.reactTarget.location.file).toBe('src/components/Button.tsx');
    expect(result.included[0]?.verification?.resolvedRelativeFile).toBe(
      'src/components/Button.tsx',
    );
    expect(result.warnings?.map((warning) => warning.code)).toEqual([
      'workspace-root-not-provided',
    ]);
  });

  it('E-09: cross-confirms an unresolved nested path under workspaceRoot and keeps root-relative paths', async () => {
    const { repo } = nestedProject();
    const item = unresolved('apps/web/src/components/Button.tsx');
    const result = await filter.apply([item], repo);
    expect(result.included).toHaveLength(1);
    expect(result.included[0]?.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: repo,
      rootResolutionSource: 'workspace-root-cross-check',
      resolvedRelativeFile: 'apps/web/src/components/Button.tsx',
    });
    expect(result.included[0]?.reactTarget.location.file).toBe(
      'apps/web/src/components/Button.tsx',
    );
  });

  it('normalizes a Windows-form workspaceRoot to the WSL runtime form before realpath (WSL equivalence)', async () => {
    const DRIVE = '/mnt/c/work';
    const toReal = (path: string): string =>
      path.startsWith(DRIVE) ? `${base}${path.slice(DRIVE.length)}` : path;
    const fromReal = (path: string): string =>
      path.startsWith(base) ? `${DRIVE}${path.slice(base.length)}` : path;
    const wslFs: IsolationFs = {
      exists: async (path) => nodeFsDeps.exists(toReal(path)),
      realpath: async (path) => fromReal(await nodeFsDeps.realpath(toReal(path))),
      readFile: async (path, encoding) => nodeFsDeps.readFile(toReal(path), encoding),
      readdir: async (path) => nodeFsDeps.readdir(toReal(path)),
      stat: async (path) => nodeFsDeps.stat(toReal(path)),
    };
    const wslFilter = createWorkspaceIsolationFilter({
      fs: wslFs,
      verify: createCodeAnchorVerifier(wslFs),
      runtime: 'wsl',
    });
    const a = confirmed(`${DRIVE}/project-a`);
    const b = confirmed(`${DRIVE}/project-b`);
    expect(await wslFilter.normalizeWorkspaceRoot('C:\\work\\project-a')).toBe(
      `${DRIVE}/project-a`,
    );
    expect(ids((await wslFilter.apply([a, b], 'C:\\work\\project-a')).included)).toEqual([a.id]);
    expect(ids((await wslFilter.apply([a, b], 'c:/work/project-b/')).included)).toEqual([b.id]);
  });

  it('keeps the item, rebases an inside styleReference and nulls the rest (INT-20261225-011037)', async () => {
    const root = join(projectA, 'apps', 'web');
    const base = confirmed(root);
    const withFile = (file: string, source: 'debugSource' | 'unresolved' = 'debugSource') => ({
      ...base,
      styleReference: {
        location: { file, line: 1, column: 1, source },
        classTokens: [],
        groups: ['color' as const],
        tokens: [],
        previewed: false,
      },
    });
    const locate = async (change: PendingChange, workspaceRoot?: string) => {
      const [first] = (await filter.apply([change], workspaceRoot)).included;
      if (first === undefined || isDomMovePendingChange(first) || isTextChangePendingChange(first)) {
        throw new Error('expected the style item to be kept');
      }
      return first.styleReference?.location;
    };
    expect(await locate(withFile('src/Ref.tsx'), projectA)).toMatchObject({
      file: 'apps/web/src/Ref.tsx',
    });
    for (const outside of [
      withFile(join(projectB, 'src', 'components', 'Button.tsx')),
      withFile('../../../project-b/src/components/Button.tsx'),
      withFile('http://localhost:5173/ref.js', 'unresolved'),
    ]) {
      expect(await locate(outside, root)).toBeNull();
      expect(await locate(outside)).toBeNull();
    }
  });

  describe('parentChange (INT-20261225-011031 AC-15)', () => {
    const withParent = (item: PendingChange, file: string, reason?: string): PendingChange =>
      ({
        ...item,
        parentChange: {
          reactTarget: {
            ...item.reactTarget,
            location: { file, line: 4, column: 7, source: 'debugSource' },
          },
          changes: [{ property: 'gap', before: null, beforeComputed: 'normal', after: '10px' }],
          affectedCount: 2,
          ...(item.verification === undefined
            ? {}
            : {
                verification: {
                  ...item.verification,
                  resolvedRelativeFile: file,
                  candidateFiles: [file, join(projectB, 'x.tsx')],
                  ...(reason === undefined ? {} : { reason }),
                },
              }),
        },
      }) as PendingChange;
    const parentOf = (change: PendingChange | undefined) =>
      change === undefined || isDomMovePendingChange(change) || isTextChangePendingChange(change)
        ? undefined
        : change.parentChange;

    it('rebases an inside parent and drops the whole item when the parent is outside', async () => {
      const root = join(projectA, 'apps', 'web');
      const base = confirmed(root);
      const { included } = await filter.apply([withParent(base, 'src/Row.tsx')], projectA);
      expect(parentOf(included[0])).toMatchObject({
        reactTarget: { location: { file: 'apps/web/src/Row.tsx' } },
        verification: {
          resolvedRelativeFile: 'apps/web/src/Row.tsx',
          candidateFiles: ['src/Row.tsx'],
        },
      });
      for (const outside of [
        withParent(base, join(projectB, 'src', 'components', 'Button.tsx')),
        withParent(base, '../../../project-b/src/components/Button.tsx'),
        withParent(base, 'src/Row.tsx', 'path-outside-project-root'),
      ]) {
        expect((await filter.apply([outside], root)).included).toEqual([]);
        expect((await filter.apply([outside])).included).toEqual([]);
      }
    });

    it('cross-confirms the parent and keeps the item when only the parent is uncertain', async () => {
      const { repo } = nestedProject();
      const file = 'apps/web/src/components/Button.tsx';
      const item = unresolved(file);
      const both = await filter.apply([withParent(item, file)], repo);
      expect(parentOf(both.updated[0])?.verification).toMatchObject({
        confidence: 'exact',
        rootResolutionSource: 'workspace-root-cross-check',
      });
      const uncertain = await filter.apply([withParent(item, 'src/Missing.tsx')], repo);
      expect(uncertain.included).toHaveLength(1);
      expect(parentOf(uncertain.included[0])?.verification).toMatchObject({
        confidence: 'ambiguous',
      });
    });

    describe('structuredParent (INT-20261225-011034 AC-18)', () => {
      /** withParent 와 같은 부모를 `structuredParent` 로 둔다. both 면 parentChange 도 남긴다. */
      const structured = (item: PendingChange, both = false): PendingChange => {
        const { parentChange, ...rest } = item as StylePendingChange;
        const { changes: _changes, ...structuredParent } = parentChange!;
        return {
          ...rest,
          structuredRequests: [
            {
              kind: 'responsive',
              target: 'parent',
              viewport: { maxWidth: 768 },
              declarations: [{ property: 'display', value: 'flex' }],
              text: '768px 이하에서 세로로',
            },
          ],
          structuredParent,
          ...(both ? { parentChange } : {}),
        };
      };
      const structuredOf = (change: PendingChange | undefined) =>
        change === undefined || isDomMovePendingChange(change) || isTextChangePendingChange(change)
          ? undefined
          : change.structuredParent;

      it('rebases an inside parent and drops the whole item when the parent is outside', async () => {
        const root = join(projectA, 'apps', 'web');
        const base = confirmed(root);
        for (const both of [false, true]) {
          const { included } = await filter.apply(
            [structured(withParent(base, 'src/Row.tsx'), both)],
            projectA,
          );
          expect(structuredOf(included[0])).toMatchObject({
            reactTarget: { location: { file: 'apps/web/src/Row.tsx' } },
            verification: {
              resolvedRelativeFile: 'apps/web/src/Row.tsx',
              candidateFiles: ['src/Row.tsx'],
            },
          });
          expect(parentOf(included[0])?.verification).toEqual(
            both ? structuredOf(included[0])?.verification : undefined,
          );
          expect(included[0]).toMatchObject({ structuredRequests: [{ kind: 'responsive' }] });
        }
        for (const outside of [
          withParent(base, join(projectB, 'src', 'components', 'Button.tsx')),
          withParent(base, '../../../project-b/src/components/Button.tsx'),
          withParent(base, 'src/Row.tsx', 'path-outside-project-root'),
        ]) {
          expect((await filter.apply([structured(outside)], root)).included).toEqual([]);
          expect((await filter.apply([structured(outside)])).included).toEqual([]);
        }
      });

      it('cross-confirms the parent and keeps the item when only the parent is uncertain', async () => {
        const { repo } = nestedProject();
        const file = 'apps/web/src/components/Button.tsx';
        const item = unresolved(file);
        for (const both of [false, true]) {
          const { updated } = await filter.apply([structured(withParent(item, file), both)], repo);
          expect(structuredOf(updated[0])).toMatchObject({
            affectedCount: 2,
            verification: { confidence: 'exact' },
          });
          expect(parentOf(updated[0])?.verification).toEqual(
            both ? structuredOf(updated[0])?.verification : undefined,
          );
        }
        const uncertain = await filter.apply(
          [structured(withParent(item, 'src/Missing.tsx'))],
          repo,
        );
        expect(structuredOf(uncertain.included[0])?.verification).toMatchObject({
          confidence: 'ambiguous',
        });
      });
    });
  });
});

describe('createWorkspaceIsolationFilter FR-6 attack scenarios (AC-3 · AC-4 · AC-6)', () => {
  let base: string;
  let homeRoot: string;
  let projRoot: string;
  let otherRoot: string;
  let sshConfig: string;
  let filter: WorkspaceIsolationFilter;

  const write = (path: string, content: string): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-isolation-attack-')));
    homeRoot = join(base, 'home');
    projRoot = join(homeRoot, 'proj');
    otherRoot = join(homeRoot, 'other');
    sshConfig = join(homeRoot, '.ssh', 'config');

    for (const root of [homeRoot, projRoot, otherRoot]) {
      mkdirSync(join(root, '.git'), { recursive: true });
      write(join(root, 'package.json'), '{}');
    }
    write(join(projRoot, 'src', 'components', 'Button.tsx'), BUTTON_TSX);
    write(sshConfig, 'Host *\n');

    filter = createWorkspaceIsolationFilter({
      fs: nodeFsDeps,
      verify: createCodeAnchorVerifier(nodeFsDeps),
      runtime: 'darwin',
    });
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const confirmedAt = (projectRoot: string): PendingChange =>
    pendingChange({
      verification: {
        confidence: 'exact',
        projectRoot,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 1,
      },
    });

  it('AC-3/AC-6: excludes confirmed item whose projectRoot is an ancestor of workspaceRoot', async () => {
    const item = confirmedAt(homeRoot);
    expect((await filter.apply([item], otherRoot)).included).toEqual([]);
  });

  it('AC-4: blocks path-outside-project-root items from MCP results with and without workspaceRoot', async () => {
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: sshConfig,
          rawFile: `file://${sshConfig}`,
          line: 1,
          column: 1,
          source: 'debugSource',
        },
      },
      verification: {
        confidence: 'ambiguous',
        projectRoot: projRoot,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
        reason: 'path-outside-project-root',
      },
    });

    for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
      expect(result.included).toEqual([]);
      expect(JSON.stringify(result)).not.toContain(sshConfig);
    }
  });

  it('AC-4: strips/redacts outside paths in auxiliary fields without mutating the source item', async () => {
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: 'src/components/Button.tsx',
          rawFile: `file://${sshConfig}`,
          line: 4,
          column: 7,
          source: 'debugSource',
        },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: sshConfig,
              rawFile: sshConfig,
              line: 1,
              column: 1,
              source: 'debugSource',
            },
          },
        ],
      },
      verification: {
        confidence: 'exact',
        projectRoot: projRoot,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 1,
      },
    });

    for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
      expect(result.included).toHaveLength(1);
      expect(JSON.stringify(result)).not.toContain(sshConfig);
    }

    // 스토어 원본 객체 불변 확인
    expect(item.reactTarget.location.rawFile).toBe(`file://${sshConfig}`);
    expect(item.reactTarget.componentChain[0]?.location?.file).toBe(sshConfig);
    expect(item.reactTarget.componentChain[0]?.location?.rawFile).toBe(sshConfig);
  });

  it('FR-5 (b): excludes confirmed items whose location.file is an outside-root absolute path even without reason', async () => {
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: sshConfig,
          line: 1,
          column: 1,
          source: 'debugSource',
        },
      },
      verification: {
        confidence: 'exact',
        projectRoot: projRoot,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 1,
      },
    });

    for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
      expect(result.included).toEqual([]);
      expect(JSON.stringify(result)).not.toContain(sshConfig);
    }
  });

  it('FR-5 (c): excludes unresolved items with absolute location.file when workspaceRoot is omitted', async () => {
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: `file://${sshConfig}`,
          line: 1,
          column: 1,
          source: 'debugSource',
        },
      },
      verification: {
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
        reason: 'file-not-found',
      },
    });

    const result = await filter.apply([item]);
    expect(result.included).toEqual([]);
    expect(JSON.stringify(result)).not.toContain(sshConfig);
  });

  it('FR-5 D-05: strips outside definitionLocation, rawFile on valid chain location, and outside candidateFiles', async () => {
    const insideButton = join(projRoot, 'src', 'components', 'Button.tsx');
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: 'src/components/Button.tsx',
          line: 4,
          column: 7,
          source: 'debugSource',
        },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: insideButton,
              rawFile: `file://${sshConfig}`,
              line: 4,
              column: 7,
              source: 'debugSource',
            },
            definitionLocation: {
              file: sshConfig,
              rawFile: sshConfig,
              line: 1,
              column: 1,
              source: 'debugSource',
            },
          },
        ],
      },
      verification: {
        confidence: 'ambiguous',
        projectRoot: projRoot,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 0,
        candidateFiles: [insideButton, sshConfig, '../outside.tsx'],
      },
    });

    const result = await filter.apply([item], projRoot);
    expect(result.included).toHaveLength(1);
    const sanitized = result.included[0];
    expect(JSON.stringify(result)).not.toContain(sshConfig);
    expect(JSON.stringify(result)).not.toContain('../outside.tsx');
    expect(sanitized?.reactTarget.componentChain[0]?.location).toEqual({
      file: 'src/components/Button.tsx',
      line: 4,
      column: 7,
      source: 'debugSource',
    });
    expect(sanitized?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
    expect(sanitized?.verification?.candidateFiles).toEqual([insideButton]);

    // 스토어 원본 불변 확인
    expect(item.reactTarget.componentChain[0]?.location?.rawFile).toBe(`file://${sshConfig}`);
    expect(item.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(sshConfig);
    expect(item.verification?.candidateFiles).toEqual([insideButton, sshConfig, '../outside.tsx']);
  });

  it('FR-5 / AC-04: strips relative `..` escapes in rawFile (main · chain) in both modes and keeps the item', async () => {
    const input = draftInput();
    const item = pendingChange({
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: 'src/components/Button.tsx',
          rawFile: '../.ssh/config',
          line: 4,
          column: 7,
          source: 'debugSource',
        },
        componentChain: [
          {
            name: 'Button',
            isUserCode: true,
            location: {
              file: 'src/components/Button.tsx',
              rawFile: '../outside.tsx',
              line: 4,
              column: 7,
              source: 'debugSource',
            },
          },
        ],
      },
      verification: {
        confidence: 'exact',
        projectRoot: projRoot,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 1,
      },
    });

    for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
      expect(result.included).toHaveLength(1);
      const sanitized = result.included[0];
      expect(sanitized?.reactTarget.location.rawFile).toBeUndefined();
      expect(sanitized?.reactTarget.location.file).toBe('src/components/Button.tsx');
      expect(sanitized?.reactTarget.componentChain[0]?.location).toEqual({
        file: 'src/components/Button.tsx',
        line: 4,
        column: 7,
        source: 'debugSource',
      });
      expect(JSON.stringify(result)).not.toContain('../outside.tsx');
      expect(JSON.stringify(result)).not.toContain('../.ssh/config');
    }

    // 스토어 원본 불변 확인
    expect(item.reactTarget.location.rawFile).toBe('../.ssh/config');
    expect(item.reactTarget.componentChain[0]?.location?.rawFile).toBe('../outside.tsx');
  });

  it('FR-5 / AC-04: keeps parent-free rawFile and a `..hidden` directory name (no false positive)', async () => {
    const withRawFile = (rawFile: string): PendingChange => {
      const input = draftInput();
      return pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            rawFile,
            line: 4,
            column: 7,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'exact',
          projectRoot: projRoot,
          rootResolutionSource: 'port-process-cwd',
          originalLine: 4,
          originalColumn: 7,
          matchCount: 1,
        },
      });
    };

    for (const rawFile of ['src/components/Button.tsx', 'src/..hidden/x.ts']) {
      for (const result of [
        await filter.apply([withRawFile(rawFile)], projRoot),
        await filter.apply([withRawFile(rawFile)]),
      ]) {
        expect(result.included).toHaveLength(1);
        expect(result.included[0]?.reactTarget.location.rawFile).toBe(rawFile);
      }
    }
  });

  it('FR-5 / AC-4: fail-closes unnormalizable absolute paths (.next traversal via file:// and Windows drive) in location.file', async () => {
    const bypassPaths = [
      `file://${projRoot}/.next/../../.ssh/config`,
      'C:/Users/v/.next/../../.ssh/config',
    ];

    for (const bypassPath of bypassPaths) {
      const input = draftInput();
      const confirmedItem = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: bypassPath,
            line: 1,
            column: 1,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'exact',
          projectRoot: projRoot,
          rootResolutionSource: 'port-process-cwd',
          originalLine: 1,
          originalColumn: 1,
          matchCount: 1,
        },
      });

      const unresolvedItem = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: bypassPath,
            line: 1,
            column: 1,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'ambiguous',
          rootResolutionSource: 'unresolved',
          originalLine: 1,
          originalColumn: 1,
          matchCount: 0,
          reason: 'file-not-found',
        },
      });

      for (const item of [confirmedItem, unresolvedItem]) {
        for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
          expect(result.included).toEqual([]);
          expect(JSON.stringify(result)).not.toContain(bypassPath);
          expect(JSON.stringify(result)).not.toContain('.ssh/config');
        }
      }
    }
  });

  it('FR-5 / AC-4: strips unnormalizable absolute paths (.next traversal via file:// and Windows drive) from auxiliary fields without mutating source', async () => {
    const bypassPaths = [
      `file://${projRoot}/.next/../../.ssh/config`,
      'C:/Users/v/.next/../../.ssh/config',
    ];

    for (const bypassPath of bypassPaths) {
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            rawFile: bypassPath,
            line: 4,
            column: 7,
            source: 'debugSource',
          },
          componentChain: [
            {
              name: 'Button',
              isUserCode: true,
              location: {
                file: bypassPath,
                line: 1,
                column: 1,
                source: 'debugSource',
              },
            },
          ],
        },
        verification: {
          confidence: 'exact',
          projectRoot: projRoot,
          rootResolutionSource: 'port-process-cwd',
          originalLine: 4,
          originalColumn: 7,
          matchCount: 1,
        },
      });

      for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
        expect(result.included).toHaveLength(1);
        const sanitized = result.included[0];
        expect(sanitized?.reactTarget.location.rawFile).toBeUndefined();
        expect(sanitized?.reactTarget.componentChain[0]?.location).toBeUndefined();
        expect(JSON.stringify(result)).not.toContain(bypassPath);
        expect(JSON.stringify(result)).not.toContain('.ssh/config');
      }

      // 스토어 원본 객체 불변 확인
      expect(item.reactTarget.location.rawFile).toBe(bypassPath);
      expect(item.reactTarget.componentChain[0]?.location?.file).toBe(bypassPath);
    }
  });

  it('FR-5 / AC-4: fail-closes turbopack:// .next traversal absolute paths in location.file and preserves relative turbopack:// paths', async () => {
    const turbopackBypassPaths = [
      'turbopack:///Users/v/proj/.next/../../.ssh/config',
      'turbopack://file:///Users/v/proj/.next/../../.ssh/config',
      'turbopack://C:/Users/v/.next/../../.ssh/config',
    ];

    for (const bypassPath of turbopackBypassPaths) {
      const input = draftInput();
      const confirmedItem = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: bypassPath,
            line: 1,
            column: 1,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'exact',
          projectRoot: projRoot,
          rootResolutionSource: 'port-process-cwd',
          originalLine: 1,
          originalColumn: 1,
          matchCount: 1,
        },
      });

      const unresolvedItem = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: bypassPath,
            line: 1,
            column: 1,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'ambiguous',
          rootResolutionSource: 'unresolved',
          originalLine: 1,
          originalColumn: 1,
          matchCount: 0,
          reason: 'file-not-found',
        },
      });

      for (const item of [confirmedItem, unresolvedItem]) {
        for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
          expect(result.included).toEqual([]);
          expect(JSON.stringify(result)).not.toContain(bypassPath);
          expect(JSON.stringify(result)).not.toContain('.ssh/config');
        }
      }
    }

    // 정상 상대경로 turbopack://src/App.tsx 는 오탐 차단되지 않는다
    const relInput = draftInput();
    const relativeItem = pendingChange({
      reactTarget: {
        ...relInput.reactTarget,
        location: {
          file: 'turbopack://src/App.tsx',
          rawFile: 'turbopack://src/App.tsx',
          line: 1,
          column: 1,
          source: 'debugSource',
        },
      },
      verification: {
        confidence: 'exact',
        projectRoot: projRoot,
        rootResolutionSource: 'port-process-cwd',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 1,
      },
    });

    for (const result of [
      await filter.apply([relativeItem], projRoot),
      await filter.apply([relativeItem]),
    ]) {
      expect(result.included).toHaveLength(1);
      expect(result.included[0]?.reactTarget.location.file).toBe('turbopack://src/App.tsx');
      expect(result.included[0]?.reactTarget.location.rawFile).toBe('turbopack://src/App.tsx');
    }
  });

  it('FR-5 / AC-4: strips turbopack:// .next traversal paths from auxiliary fields and strips absolute candidateFiles when workspaceRoot is omitted', async () => {
    const turbopackBypassPaths = [
      'turbopack:///Users/v/proj/.next/../../.ssh/config',
      'turbopack://file:///Users/v/proj/.next/../../.ssh/config',
      'turbopack://C:/Users/v/.next/../../.ssh/config',
    ];

    for (const bypassPath of turbopackBypassPaths) {
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            rawFile: bypassPath,
            line: 4,
            column: 7,
            source: 'debugSource',
          },
          componentChain: [
            {
              name: 'Button',
              isUserCode: true,
              location: {
                file: bypassPath,
                line: 1,
                column: 1,
                source: 'debugSource',
              },
            },
          ],
        },
        verification: {
          confidence: 'exact',
          projectRoot: projRoot,
          rootResolutionSource: 'port-process-cwd',
          originalLine: 4,
          originalColumn: 7,
          matchCount: 1,
        },
      });

      for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
        expect(result.included).toHaveLength(1);
        const sanitized = result.included[0];
        expect(sanitized?.reactTarget.location.rawFile).toBeUndefined();
        expect(sanitized?.reactTarget.componentChain[0]?.location).toBeUndefined();
        expect(JSON.stringify(result)).not.toContain(bypassPath);
        expect(JSON.stringify(result)).not.toContain('.ssh/config');
      }

      // 스토어 원본 객체 불변 확인
      expect(item.reactTarget.location.rawFile).toBe(bypassPath);
      expect(item.reactTarget.componentChain[0]?.location?.file).toBe(bypassPath);
    }

    // workspaceRoot 미지정 + 미확정 항목(baseRoot === undefined)에서도 절대경로 candidateFiles 를 일관되게 strip 한다
    const unresolvedInput = draftInput();
    const unresolvedWithCandidates = pendingChange({
      reactTarget: {
        ...unresolvedInput.reactTarget,
        location: {
          file: 'src/components/Button.tsx',
          line: 4,
          column: 7,
          source: 'debugSource',
        },
      },
      verification: {
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 4,
        originalColumn: 7,
        matchCount: 0,
        candidateFiles: [
          'src/components/Button.tsx',
          sshConfig,
          'turbopack:///Users/v/proj/.next/../../.ssh/config',
        ],
      },
    });

    const omittedResult = await filter.apply([unresolvedWithCandidates]);
    expect(omittedResult.included).toHaveLength(1);
    expect(omittedResult.included[0]?.verification?.candidateFiles).toEqual([
      'src/components/Button.tsx',
    ]);
    expect(JSON.stringify(omittedResult)).not.toContain(sshConfig);
    expect(JSON.stringify(omittedResult)).not.toContain('.ssh/config');
    expect(unresolvedWithCandidates.verification?.candidateFiles).toEqual([
      'src/components/Button.tsx',
      sshConfig,
      'turbopack:///Users/v/proj/.next/../../.ssh/config',
    ]);
  });

  it('FR-5 / AC-4: excludes items with empty or whitespace projectRoot and outside absolute location.file', async () => {
    const outsideFile = '/Users/v/.ssh/config';
    for (const emptyProjectRoot of ['', '   ']) {
      const input = draftInput();
      const item = pendingChange({
        reactTarget: {
          ...input.reactTarget,
          location: {
            file: outsideFile,
            line: 1,
            column: 1,
            source: 'debugSource',
          },
        },
        verification: {
          confidence: 'exact',
          projectRoot: emptyProjectRoot,
          rootResolutionSource: 'port-process-cwd',
          originalLine: 1,
          originalColumn: 1,
          matchCount: 1,
        },
      });

      for (const result of [await filter.apply([item], projRoot), await filter.apply([item])]) {
        expect(result.included).toEqual([]);
        expect(JSON.stringify(result)).not.toContain(outsideFile);
      }
    }
  });
});

describe('createWorkspaceIsolationFilter dom_move multi-location isolation (INT-20261215-140844)', () => {
  let base: string;
  let workspaceRoot: string;
  let subProjectRoot: string;
  let outsideDir: string;
  let filter: WorkspaceIsolationFilter;

  const write = (path: string, content: string): void => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  };

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-dom-move-iso-')));
    workspaceRoot = join(base, 'monorepo');
    subProjectRoot = join(workspaceRoot, 'apps', 'web');
    outsideDir = join(base, 'other-project');
    write(join(subProjectRoot, 'package.json'), '{}');
    write(join(subProjectRoot, 'src', 'components', 'ItemA.tsx'), BUTTON_TSX);
    write(join(subProjectRoot, 'src', 'components', 'ItemB.tsx'), BUTTON_TSX);
    write(join(outsideDir, 'Secret.tsx'), 'export const Secret = () => null;\n');
    filter = createWorkspaceIsolationFilter({
      fs: nodeFsDeps,
      verify: createCodeAnchorVerifier(nodeFsDeps),
      runtime: 'darwin',
    });
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const confirmedVerification = (projectRoot: string): SourceAnchorVerification => ({
    confidence: 'exact',
    projectRoot,
    rootResolutionSource: 'manual-binding',
    originalLine: 4,
    originalColumn: 1,
    matchCount: 1,
  });

  it('excludes dom_move when only movedElementSource is outside workspace', async () => {
    const outsideFile = join(outsideDir, 'Secret.tsx');
    const item = domMovePendingChange({
      reactTarget: {
        reactVersion: '19.0.0',
        fiberKey: '__reactFiber$',
        location: { file: 'src/components/ItemA.tsx', line: 4, column: 1, source: 'debugSource' },
        componentChain: [{ name: 'ItemA', isUserCode: true }],
        slotSelector: 'ul > li:nth-child(2)',
        scope: 'instance',
      },
      mutation: {
        movedElementSource: { file: outsideFile, line: 1, column: 1, source: 'debugSource' },
        referenceElementSource: {
          file: 'src/components/ItemB.tsx',
          line: 4,
          column: 1,
          source: 'debugSource',
        },
      },
      verification: confirmedVerification(subProjectRoot),
    });

    const result = await filter.apply([item], workspaceRoot);
    expect(result.included).toEqual([]);
  });

  it('excludes dom_move when only referenceElementSource escapes via parent segment', async () => {
    const item = domMovePendingChange({
      reactTarget: {
        reactVersion: '19.0.0',
        fiberKey: '__reactFiber$',
        location: { file: 'src/components/ItemA.tsx', line: 4, column: 1, source: 'debugSource' },
        componentChain: [{ name: 'ItemA', isUserCode: true }],
        slotSelector: 'ul > li:nth-child(2)',
        scope: 'instance',
      },
      mutation: {
        movedElementSource: {
          file: 'src/components/ItemA.tsx',
          line: 4,
          column: 1,
          source: 'debugSource',
        },
        referenceElementSource: {
          file: '../../../other-project/Secret.tsx',
          line: 1,
          column: 1,
          source: 'debugSource',
        },
      },
      verification: confirmedVerification(subProjectRoot),
    });

    const result = await filter.apply([item], workspaceRoot);
    expect(result.included).toEqual([]);
  });

  it('rebases both movedElementSource and referenceElementSource to workspaceRoot-relative paths when inside', async () => {
    const item = domMovePendingChange({
      reactTarget: {
        reactVersion: '19.0.0',
        fiberKey: '__reactFiber$',
        location: { file: 'src/components/ItemA.tsx', line: 4, column: 1, source: 'debugSource' },
        componentChain: [{ name: 'ItemA', isUserCode: true }],
        slotSelector: 'ul > li:nth-child(2)',
        scope: 'instance',
      },
      mutation: {
        movedElementSource: {
          file: 'src/components/ItemA.tsx',
          line: 4,
          column: 1,
          source: 'debugSource',
        },
        referenceElementSource: {
          file: join(subProjectRoot, 'src', 'components', 'ItemB.tsx'),
          line: 4,
          column: 1,
          source: 'debugSource',
        },
      },
      verification: confirmedVerification(subProjectRoot),
    });

    const result = await filter.apply([item], workspaceRoot);
    expect(result.included).toHaveLength(1);
    const first = result.included[0];
    expect(first && isDomMovePendingChange(first)).toBe(true);
    if (!first || !isDomMovePendingChange(first)) {
      return;
    }
    expect(first.reactTarget.location.file).toBe('apps/web/src/components/ItemA.tsx');
    expect(first.mutation.movedElementSource?.file).toBe('apps/web/src/components/ItemA.tsx');
    expect(first.mutation.referenceElementSource?.file).toBe('apps/web/src/components/ItemB.tsx');
  });

  it('allows non-React dom_move with null movedElementSource and referenceElementSource', async () => {
    const item = domMovePendingChange({
      reactTarget: {
        reactVersion: '19.0.0',
        fiberKey: '__reactFiber$',
        location: { file: 'src/components/ItemA.tsx', line: 4, column: 1, source: 'debugSource' },
        componentChain: [{ name: 'ItemA', isUserCode: true }],
        slotSelector: 'ul > li:nth-child(2)',
        scope: 'instance',
      },
      mutation: {
        movedElementSource: null,
        referenceElementSource: null,
      },
      verification: confirmedVerification(subProjectRoot),
    });

    const result = await filter.apply([item], workspaceRoot);
    expect(result.included).toHaveLength(1);
    const first = result.included[0];
    expect(first && isDomMovePendingChange(first)).toBe(true);
    if (!first || !isDomMovePendingChange(first)) {
      return;
    }
    expect(first.mutation.movedElementSource).toBeNull();
    expect(first.mutation.referenceElementSource).toBeNull();
  });

  it('rebases confirmed text_change inside workspaceRoot and drops outside text_change (INT-20261225-011038)', async () => {
    const inside = textChangePendingChange({
      reactTarget: {
        reactVersion: '19.0.0',
        fiberKey: '__reactFiber$',
        location: { file: 'src/components/ItemA.tsx', line: 4, column: 1, source: 'debugSource' },
        componentChain: [{ name: 'ItemA', isUserCode: true }],
        slotSelector: 'button',
        scope: 'instance',
      },
      verification: confirmedVerification(subProjectRoot),
    });
    const outside = textChangePendingChange({
      reactTarget: {
        ...inside.reactTarget,
        location: { file: '../outside/Secret.tsx', line: 1, column: 1, source: 'debugSource' },
      },
      verification: confirmedVerification(subProjectRoot),
    });

    const result = await filter.apply([inside, outside], workspaceRoot);
    expect(result.included).toHaveLength(1);
    const first = result.included[0];
    expect(first && isTextChangePendingChange(first)).toBe(true);
    if (!first || !isTextChangePendingChange(first)) {
      return;
    }
    expect(first.reactTarget.location.file).toBe('apps/web/src/components/ItemA.tsx');
    expect(first.textChange).toEqual(inside.textChange);
  });
});
