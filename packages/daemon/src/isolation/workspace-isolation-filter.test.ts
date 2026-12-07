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
        candidateFiles: [insideButton, sshConfig],
      },
    });

    const result = await filter.apply([item], projRoot);
    expect(result.included).toHaveLength(1);
    const sanitized = result.included[0];
    expect(JSON.stringify(result)).not.toContain(sshConfig);
    expect(sanitized?.reactTarget.componentChain[0]?.location).toEqual({
      file: insideButton,
      line: 4,
      column: 7,
      source: 'debugSource',
    });
    expect(sanitized?.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
    expect(sanitized?.verification?.candidateFiles).toEqual([insideButton]);

    // 스토어 원본 불변 확인
    expect(item.reactTarget.componentChain[0]?.location?.rawFile).toBe(`file://${sshConfig}`);
    expect(item.reactTarget.componentChain[0]?.definitionLocation?.file).toBe(sshConfig);
    expect(item.verification?.candidateFiles).toEqual([insideButton, sshConfig]);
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
