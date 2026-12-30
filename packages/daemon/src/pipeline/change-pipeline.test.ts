import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANCHOR_MAX_FILE_BYTES,
  PendingChangeSchema,
  PostChangesResponseSchema,
  isDomMovePendingChange,
  isTextChangePendingChange,
  type ComponentNode,
  type PendingChange,
  type PendingChangeDraftInput,
  type SourceLocation,
  type StylePendingChangeDraftInput,
} from '@csspicker/shared';
import { createCodeAnchorVerifier } from '../anchor/code-anchor-verifier.js';
import { nodeFsDeps } from '../fs-deps.js';
import { createWorkspaceIsolationFilter } from '../isolation/workspace-isolation-filter.js';
import { createLogger } from '../logger.js';
import { createManualBindingStore, type ManualBindingStore } from '../root/manual-bindings.js';
import type { CwdQueryResult } from '../root/os-adapters/types.js';
import {
  createProjectRootResolver,
  type ProjectRootResolver,
} from '../root/project-root-resolver.js';
import {
  createNextLocalSourceMapResolver,
  type NextLocalSourceMapResolver,
} from '../sourcemap/next-eval-sourcemap-resolver.js';
import { createSourceMapResolver } from '../sourcemap/sourcemap-resolver.js';
import { startTestDaemon } from '../testing/daemon-harness.js';
import {
  domMoveDraftInput,
  domMovePendingChange,
  draftInput,
  pendingChange,
  textChangeDraftInput,
} from '../testing/fixtures.js';
import { PACKAGE_DIR, createProjectTree, type ProjectTree } from '../testing/project-tree.js';
import {
  buildEvalChunk,
  buildSourceMap,
  inlineSourceMapComment,
  startSourceMapServer,
  type SourceMapServer,
} from '../testing/sourcemap-server.js';
import {
  createChangePipeline,
  type AnchorVerifier,
  type ChangePipeline,
  type PipelineFs,
} from './change-pipeline.js';

const documentTarget = {
  kind: 'single-html' as const,
  documentPath: '/',
  selector: '#cta',
  selectorUnique: true,
  matchCount: 1,
  classTokens: ['btn'],
  styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
};

const UNRESOLVED_LOCATION: SourceLocation = { file: '', line: 1, column: 1, source: 'unresolved' };

describe('createChangePipeline without resolution deps (Step 3 behavior)', () => {
  it('assigns id, createdAt, pending status and normalizes origin', async () => {
    const pipeline = createChangePipeline({ now: () => 0, randomUUID: () => 'id-1' });
    const input = draftInput({
      origin: 'http://localhost:5173',
      warnings: [{ code: 'x', message: 'y' }],
    });
    const change = await pipeline.process(input);
    expect(change).toMatchObject({
      id: 'id-1',
      createdAt: '1970-01-01T00:00:00.000Z',
      status: 'pending',
      origin: 'http://127.0.0.1:5173',
      clientChangeId: input.clientChangeId,
      pageUrl: input.pageUrl,
      tabId: input.tabId,
      warnings: [{ code: 'x', message: 'y' }],
    });
    expect(change.verification).toBeUndefined();
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('passes documentTarget through unchanged (spec §6.1.11)', async () => {
    const pipeline = createChangePipeline();
    const change = await pipeline.process({ ...draftInput(), documentTarget });
    expect(change.documentTarget).toEqual(documentTarget);
    expect('documentTarget' in (await pipeline.process(draftInput()))).toBe(false);
  });

  it('passes styleProps through unchanged (spec §6.1.12, INT-20261211-140650 AC-9)', async () => {
    const pipeline = createChangePipeline();
    const styleProps = { componentName: 'Paper', variant: 'outlined', sx: { p: 2 } };
    const change = await pipeline.process({ ...draftInput(), styleProps });
    expect(isDomMovePendingChange(change)).toBe(false);
    expect(isTextChangePendingChange(change)).toBe(false);
    if (!isDomMovePendingChange(change) && !isTextChangePendingChange(change)) {
      expect(change.styleProps).toEqual(styleProps);
    }
    expect('styleProps' in (await pipeline.process(draftInput()))).toBe(false);
  });

  it('keeps an unparseable origin as-is and never fills in before (§6.8)', async () => {
    const pipeline = createChangePipeline();
    const change = await pipeline.process(draftInput({ origin: 'not a url' }));
    expect(change.origin).toBe('not a url');
    expect(isDomMovePendingChange(change)).toBe(false);
    expect(isTextChangePendingChange(change)).toBe(false);
    if (!isDomMovePendingChange(change) && !isTextChangePendingChange(change)) {
      expect(change.changes[0]?.before).toBeNull();
    }
  });
});

describe('createChangePipeline Step 4 (FR-10 · FR-11 · AC-06 · AC-07)', () => {
  let tree: ProjectTree;
  let server: SourceMapServer;
  let manual: ManualBindingStore;
  let cwdResult: CwdQueryResult | null;
  let pipeline: ChangePipeline;

  beforeEach(async () => {
    tree = createProjectTree();
    server = await startSourceMapServer();
    manual = await createManualBindingStore({
      homeDir: join(tree.base, 'home'),
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
    cwdResult = null;
    pipeline = createChangePipeline({
      resolution: {
        sourceMap: createSourceMapResolver({ timeoutMs: 500 }),
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => cwdResult,
          fs: nodeFsDeps,
          homeDir: join(tree.base, 'home'),
          runtime: 'darwin',
        }),
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
  });
  afterEach(async () => {
    await server.close();
    tree.remove();
  });

  const withLocation = (
    location: SourceLocation,
    overrides: Partial<StylePendingChangeDraftInput> = {},
  ): StylePendingChangeDraftInput => {
    const base = draftInput({ origin: server.origin.replace('127.0.0.1', 'localhost') });
    return { ...base, ...overrides, reactTarget: { ...base.reactTarget, location } };
  };

  const debugStackLocation = (url: string, line: number, column: number): SourceLocation => ({
    file: url,
    line,
    column,
    source: 'unresolved',
    rawFile: url,
  });

  const serveViteApp = (): string => {
    const map = buildSourceMap([
      {
        source: 'App.tsx',
        generatedLine: 10,
        generatedColumn: 4,
        originalLine: 1,
        originalColumn: 30,
      },
    ]);
    const path = `/@fs${tree.files.appTsx}`;
    server.set(path, { body: `${'\n'.repeat(9)}    x();\n${inlineSourceMapComment(map)}\n` });
    return `${server.origin}${path}?t=1733240000`;
  };

  it('unresolved location + documentTarget: no reverse mapping, location and documentTarget kept (spec §6.1.11)', async () => {
    cwdResult = { cwd: tree.root, source: 'port-process-cwd' };
    const change = await pipeline.process(withLocation(UNRESOLVED_LOCATION, { documentTarget }));
    expect(change.reactTarget.location).toEqual(UNRESOLVED_LOCATION);
    expect(change.documentTarget).toEqual(documentTarget);
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('Vite /@fs/ inline map → original file:line:column, absolute walkup root, rawFile kept', async () => {
    const url = serveViteApp();
    cwdResult = { cwd: tree.root, source: 'port-process-cwd' };
    const change = await pipeline.process(withLocation(debugStackLocation(url, 10, 5)));
    expect(change.reactTarget.location).toEqual({
      file: 'src/App.tsx',
      line: 1,
      column: 31,
      source: 'debugStack+sourcemap',
      rawFile: url,
    });
    expect(change.verification).toMatchObject({
      confidence: 'ambiguous',
      projectRoot: tree.root,
      rootResolutionSource: 'absolute-path-walkup',
      originalLine: 1,
      originalColumn: 31,
      reason: 'no-fingerprint-match',
    });
    expect(change.warnings?.map((w) => w.code)).toEqual(['definition-location-unresolved']);
    expect(change.status).toBe('pending');
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('Next external .map + webpack://_N_E/./ → port cwd root + workspace package candidate', async () => {
    const map = buildSourceMap([
      {
        source: 'webpack://_N_E/./src/app/page.tsx',
        generatedLine: 3,
        generatedColumn: 0,
        originalLine: 1,
        originalColumn: 0,
      },
    ]);
    server.set('/_next/static/chunks/app/page.js', {
      body: '\n\nrender();\n//# sourceMappingURL=page.js.map\n',
    });
    server.set('/_next/static/chunks/app/page.js.map', { body: map });
    cwdResult = { cwd: join(tree.root, 'apps', 'web'), source: 'port-process-cwd' };
    const url = `${server.origin}/_next/static/chunks/app/page.js`;
    const change = await pipeline.process(withLocation(debugStackLocation(url, 3, 1)));
    expect(change.reactTarget.location).toMatchObject({
      file: 'apps/web/src/app/page.tsx',
      line: 1,
      column: 1,
      source: 'debugStack+sourcemap',
      rawFile: url,
    });
    expect(change.verification).toMatchObject({
      projectRoot: tree.root,
      rootResolutionSource: 'port-process-cwd',
    });
  });

  it('E-02: missing .map keeps bundle coordinates in rawFile + sourcemap-unresolved warning', async () => {
    server.set('/_next/static/chunks/b.js', { body: 'x();\n//# sourceMappingURL=b.js.map\n' });
    const url = `${server.origin}/_next/static/chunks/b.js`;
    const input = withLocation(debugStackLocation(url, 1, 1), {
      warnings: [{ code: 'custom', message: 'kept' }],
    });
    const change = await pipeline.process(input);
    expect(change.reactTarget.location).toEqual({ ...input.reactTarget.location, rawFile: url });
    expect(change.warnings).toEqual([
      { code: 'custom', message: 'kept' },
      expect.objectContaining({ code: 'sourcemap-unresolved' }),
    ]);
    expect(change.verification).toMatchObject({
      confidence: 'ambiguous',
      rootResolutionSource: 'unresolved',
    });
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('E-02: webpack-internal scheme frame keeps rawFile, normalizes file and warns', async () => {
    const frame = 'webpack-internal:///(app-pages-browser)/./app/widget.tsx';
    const change = await pipeline.process(
      withLocation({ file: frame, line: 29, column: 95, source: 'unresolved', rawFile: frame }),
    );
    expect(change.reactTarget.location).toEqual({
      file: 'app/widget.tsx',
      line: 29,
      column: 95,
      source: 'unresolved',
      rawFile: frame,
    });
    expect(change.warnings?.map((w) => w.code)).toEqual(['sourcemap-unresolved']);
    expect(change.verification).toBeDefined();
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('E-02: RSC about:// server frame is normalized after nested scheme stripping', async () => {
    const frame = 'about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4';
    const change = await pipeline.process(
      withLocation({ file: frame, line: 7, column: 9, source: 'unresolved', rawFile: frame }),
    );
    expect(change.reactTarget.location).toMatchObject({
      file: 'app/server-shell.tsx',
      rawFile: frame,
    });
    expect(change.warnings?.map((w) => w.code)).toEqual(['sourcemap-unresolved']);
    expect(change.verification).toBeDefined();
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('E-02: defensive rsc:// server frame also warns and normalizes', async () => {
    const frame = 'rsc://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx';
    const change = await pipeline.process(
      withLocation({ file: frame, line: 7, column: 9, source: 'unresolved', rawFile: frame }),
    );
    expect(change.reactTarget.location).toMatchObject({
      file: 'app/server-shell.tsx',
      source: 'unresolved',
      rawFile: frame,
    });
    expect(change.warnings?.map((w) => w.code)).toEqual(['sourcemap-unresolved']);
  });

  it('E-07: non-local origin skips Source Map fetch and port query', async () => {
    let queried = false;
    const local = createChangePipeline({
      resolution: {
        sourceMap: createSourceMapResolver({
          fetchFn: async () => {
            throw new Error('must not fetch');
          },
        }),
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => {
            queried = true;
            return null;
          },
          fs: nodeFsDeps,
          homeDir: join(tree.base, 'home'),
          runtime: 'darwin',
        }),
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const change = await local.process(
      withLocation(debugStackLocation('http://localhost:3000/a.js', 1, 1), {
        origin: 'https://app.example.com',
      }),
    );
    expect(queried).toBe(false);
    expect(change.warnings?.map((w) => w.code)).toEqual(['sourcemap-unresolved']);
    expect(change.verification).toMatchObject({
      rootResolutionSource: 'unresolved',
      reason: 'non-local-origin',
    });
  });

  it('E-03: real node_modules → protected-area warning (no auto skip) and isUserCode corrected by realpath', async () => {
    await manual.set(server.origin, tree.root);
    const libPath = join(tree.root, 'node_modules', 'lib', 'index.js');
    const uiViaSymlink = join(
      tree.root,
      'node_modules',
      '@scope',
      'ui',
      'src',
      'components',
      'Button.tsx',
    );
    const base = withLocation({ file: libPath, line: 1, column: 1, source: 'debugSource' });
    const change = await pipeline.process({
      ...base,
      reactTarget: {
        ...base.reactTarget,
        componentChain: [
          {
            name: 'Lib',
            isUserCode: true,
            location: { file: libPath, line: 1, column: 1, source: 'debugSource' },
          },
          {
            name: 'Button',
            isUserCode: false,
            location: { file: uiViaSymlink, line: 1, column: 1, source: 'debugSource' },
          },
          { name: 'Unknown', isUserCode: true },
        ],
      },
    });
    expect(change.status).toBe('pending');
    expect(change.warnings?.map((w) => w.code)).toEqual([
      'protected-area',
      'definition-location-unresolved',
    ]);
    expect(change.reactTarget.componentChain.map((n) => [n.name, n.isUserCode])).toEqual([
      ['Lib', false],
      ['Button', true],
      ['Unknown', true],
    ]);
    expect(change.reactTarget.componentChain[1]?.location).toMatchObject({
      file: 'packages/ui/src/components/Button.tsx',
      rawFile: uiViaSymlink,
    });
    expect(change.verification).toMatchObject({ rootResolutionSource: 'manual-binding' });
  });

  it('E-14: ../ and external symlink paths are outside the project root', async () => {
    await manual.set(server.origin, tree.root);
    for (const file of ['../outside/secret.tsx', 'linked-outside/secret.tsx']) {
      const change = await pipeline.process(
        withLocation({ file, line: 1, column: 1, source: 'debugSource' }),
      );
      expect(change.verification).toMatchObject({ reason: 'path-outside-project-root' });
      expect(change.warnings?.map((w) => w.code)).toEqual([
        'protected-area',
        'definition-location-unresolved',
      ]);
    }
    const missing = await pipeline.process(
      withLocation({ file: 'src/Missing.tsx', line: 1, column: 1, source: 'debugSource' }),
    );
    expect(missing.verification).toMatchObject({ reason: 'file-not-found' });
    expect(missing.warnings?.map((w) => w.code)).toEqual(['definition-location-unresolved']);
  });

  it('passes multiple same-name candidates to the anchor stub (candidateFiles)', async () => {
    await manual.set(server.origin, tree.root);
    const change = await pipeline.process(
      withLocation({
        file: 'webpack://_N_E/./src/components/Button.tsx',
        line: 1,
        column: 1,
        source: 'debugSource',
      }),
    );
    expect(change.verification?.candidateFiles?.sort()).toEqual(
      [tree.files.uiButton, tree.files.webButton].sort(),
    );
    expect(change.reactTarget.location).toMatchObject({
      file: 'src/components/Button.tsx',
      rawFile: 'webpack://_N_E/./src/components/Button.tsx',
    });
  });

  it('results do not depend on the daemon working directory (process.chdir to an unrelated dir)', async () => {
    const url = serveViteApp();
    const expected = await pipeline.process(withLocation(debugStackLocation(url, 10, 5)));
    process.chdir(tree.unrelated);
    try {
      const change = await pipeline.process(withLocation(debugStackLocation(url, 10, 5)));
      expect(change.reactTarget.location).toEqual(expected.reactTarget.location);
      expect(change.verification).toEqual(expected.verification);
    } finally {
      process.chdir(PACKAGE_DIR);
    }
  });
});

describe('createChangePipeline on a Windows daemon with a WSL dev server (§6.6.3 row 2)', () => {
  const UNC = '//wsl$/Ubuntu';
  let tree: ProjectTree;
  let manual: ManualBindingStore;

  beforeEach(async () => {
    tree = createProjectTree();
    manual = await createManualBindingStore({
      homeDir: join(tree.base, 'home'),
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
  });
  afterEach(() => tree.remove());

  // `\\wsl$\Ubuntu\...`·`\\wsl.localhost\Ubuntu\...`(posix join 이 선행 `//`를 `/`로 축약해도)
  // → mkdtemp 트리로 대응시키는 모의 FS. realpath 는 입력과 같은 UNC 호스트 접두로 돌려준다(Windows 동작).
  const UNC_PREFIX = /^\/{1,2}(wsl\$|wsl\.localhost)\/Ubuntu(?=\/|$)/i;
  const toReal = (path: string): string => path.replace(/\\/g, '/').replace(UNC_PREFIX, tree.base);
  const fromReal = (path: string, host: string): string =>
    path.startsWith(tree.base) ? `//${host}/Ubuntu${path.slice(tree.base.length)}` : path;
  const wslFs = (): PipelineFs => ({
    exists: async (path) => nodeFsDeps.exists(toReal(path)),
    realpath: async (path) => {
      const real = await nodeFsDeps.realpath(toReal(path));
      const host = path.replace(/\\/g, '/').match(UNC_PREFIX)?.[1];
      return host === undefined ? real : fromReal(real, host);
    },
    readFile: async (path, encoding) => nodeFsDeps.readFile(toReal(path), encoding),
    readdir: async (path) => nodeFsDeps.readdir(toReal(path)),
    stat: async (path) => nodeFsDeps.stat(toReal(path)),
  });

  const createWin32Pipeline = (cwd: CwdQueryResult | null): ChangePipeline => {
    const fs = wslFs();
    return createChangePipeline({
      resolution: {
        sourceMap: createSourceMapResolver({
          fetchFn: async () => {
            throw new Error('must not fetch');
          },
        }),
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => cwd,
          fs,
          homeDir: join(tree.base, 'home'),
          runtime: 'win32',
        }),
        fs,
        runtime: 'win32',
      },
    });
  };

  const linuxRootInput = (): PendingChangeDraftInput => {
    const base = draftInput({ origin: 'http://localhost:5173' });
    return {
      ...base,
      reactTarget: {
        ...base.reactTarget,
        location: { file: '/monorepo/src/App.tsx', line: 1, column: 1, source: 'debugSource' },
      },
    };
  };

  it('resolves a Linux-root path via the distro of the wsl-bridge-cwd projectRoot', async () => {
    const pipeline = createWin32Pipeline({
      cwd: `${UNC}/monorepo/apps/web`,
      source: 'wsl-bridge-cwd',
    });
    const change = await pipeline.process(linuxRootInput());
    expect(change.verification).toMatchObject({
      projectRoot: `${UNC}/monorepo`,
      rootResolutionSource: 'wsl-bridge-cwd',
      reason: 'no-fingerprint-match',
    });
    expect(change.reactTarget.location).toEqual({
      file: 'src/App.tsx',
      line: 1,
      column: 1,
      source: 'debugSource',
      rawFile: '/monorepo/src/App.tsx',
    });
    expect(change.warnings?.map((w) => w.code)).toEqual(['definition-location-unresolved']);
  });

  it('resolves against a \\\\wsl.localhost\\ projectRoot (Windows 11 wslpath -w form) without protected-area false positives', async () => {
    const pipeline = createWin32Pipeline({
      cwd: '//wsl.localhost/Ubuntu/monorepo/apps/web',
      source: 'wsl-bridge-cwd',
    });
    const base = linuxRootInput();
    const change = await pipeline.process({
      ...base,
      reactTarget: {
        ...base.reactTarget,
        componentChain: [
          {
            name: 'Button',
            isUserCode: false,
            location: {
              file: '/monorepo/node_modules/@scope/ui/src/components/Button.tsx',
              line: 1,
              column: 1,
              source: 'debugSource',
            },
          },
        ],
      },
    });
    expect(change.verification).toMatchObject({
      projectRoot: '//wsl.localhost/Ubuntu/monorepo',
      rootResolutionSource: 'wsl-bridge-cwd',
      reason: 'no-fingerprint-match',
    });
    expect(change.verification?.candidateFiles).toBeUndefined();
    expect(change.reactTarget.location).toMatchObject({
      file: 'src/App.tsx',
      rawFile: '/monorepo/src/App.tsx',
    });
    expect(change.warnings?.map((w) => w.code)).toEqual(['definition-location-unresolved']);
    expect(change.reactTarget.componentChain[0]).toMatchObject({
      isUserCode: true,
      location: { file: 'packages/ui/src/components/Button.tsx' },
    });
  });

  it('E-15: without an identifiable distro the path stays unconverted (no guessing)', async () => {
    const unresolved = await createWin32Pipeline(null).process(linuxRootInput());
    expect(unresolved.verification).toMatchObject({ rootResolutionSource: 'unresolved' });
    expect(unresolved.reactTarget.location.file).toBe('/monorepo/src/App.tsx');

    await manual.set('http://localhost:5173', tree.root);
    const nonUnc = await createWin32Pipeline(null).process(linuxRootInput());
    // 경로 미변환 → 후보 0건 → 앵커는 file-not-found(Step 5)
    expect(nonUnc.verification).toMatchObject({
      rootResolutionSource: 'manual-binding',
      confidence: 'ambiguous',
      reason: 'file-not-found',
    });
    expect(nonUnc.reactTarget.location.file).toBe('/monorepo/src/App.tsx');
  });
});

describe('POST /changes integration with manual bindings', () => {
  it('uses a PUT /project-roots binding for the next POST /changes', async () => {
    const tree = createProjectTree();
    const daemon = await startTestDaemon();
    try {
      const origin = 'http://localhost:4173';
      const item = draftInput({
        origin,
        reactTarget: {
          ...draftInput().reactTarget,
          location: { file: 'src/App.tsx', line: 1, column: 1, source: 'debugSource' },
        },
      });
      const before = PostChangesResponseSchema.parse(
        (await daemon.json('POST', '/changes', { items: [item] })).json(),
      );
      expect(before.changes[0]?.verification).toMatchObject({ rootResolutionSource: 'unresolved' });

      expect(
        (await daemon.json('PUT', '/project-roots', { origin, projectRoot: tree.root })).status,
      ).toBe(200);
      const after = PostChangesResponseSchema.parse(
        (
          await daemon.json('POST', '/changes', {
            items: [{ ...item, clientChangeId: crypto.randomUUID() }],
          })
        ).json(),
      );
      expect(after.changes[0]?.verification).toMatchObject({
        rootResolutionSource: 'manual-binding',
        projectRoot: tree.root,
      });
      expect(after.changes[0]?.status).toBe('pending');
    } finally {
      await daemon.stop();
      tree.remove();
    }
  });
});

// AC-14 · spec §6.6.6 · FR-15 — 사용자 컴포넌트 노드의 유일 선언 위치(definitionLocation) 부착/경고.
describe('createChangePipeline definitionLocation (FR-15 · AC-14)', () => {
  const BUTTON_TSX = [
    "import { useState } from 'react';",
    '',
    'export function Button() {',
    '  return <button type="button" />;',
    '}',
    '',
  ].join('\n');

  let dir: string;
  let projectRoot: string;

  beforeEach(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-definition-pipeline-')));
    projectRoot = dir;
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  const write = (relative: string, content: string): string => {
    const file = join(projectRoot, relative);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
  };

  // Windows 드라이브·WSL UNC 표기 projectRoot 는 resolveCandidates 의 isAbsolute(플랫폼) 제약으로
  // 파이프라인 레벨에서 실행 불가하므로 path-relative 단위 테스트로 검증한다.

  const createPipeline = (
    options: { readonly fs?: PipelineFs; readonly sources?: readonly string[] } = {},
  ): ChangePipeline =>
    createChangePipeline({
      resolution: {
        sourceMap: {
          resolve: async () => null,
          listSources: async () => options.sources ?? [],
        },
        rootResolver: {
          resolve: async () => ({ projectRoot, source: 'manual-binding' }),
          inspect: async () => ({
            resolution: { projectRoot, source: 'manual-binding' },
            candidates: [],
          }),
          invalidate: () => {},
        } satisfies ProjectRootResolver,
        fs: options.fs ?? nodeFsDeps,
        runtime: 'darwin',
      },
    });

  const inputAt = (
    file: string,
    line: number,
    componentChain: readonly ComponentNode[] = [{ name: 'Button', isUserCode: true }],
    overrides: Partial<SourceLocation> = {},
  ): PendingChangeDraftInput => {
    const base = draftInput({ origin: 'http://localhost:5173' });
    return {
      ...base,
      reactTarget: {
        ...base.reactTarget,
        location: { file, line, column: 1, source: 'debugSource', ...overrides },
        componentChain: [...componentChain],
      },
    };
  };

  const unresolved = createPipeline();

  const expectUnresolved = async (input: PendingChangeDraftInput): Promise<void> => {
    const change = await unresolved.process(input);
    expect(change.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
    expect(change.warnings?.map((warning) => warning.code)).toEqual([
      'definition-location-unresolved',
    ]);
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  };

  it('attaches the unique declaration to the first user-code node (schema §6.1.2 passes)', async () => {
    write('src/components/Button.tsx', BUTTON_TSX);
    const change = await unresolved.process(inputAt('src/components/Button.tsx', 6));
    expect(change.reactTarget.componentChain[0]?.definitionLocation).toEqual({
      file: 'src/components/Button.tsx',
      line: 3,
      column: 8,
      source: 'debugSource',
    });
    expect(change.warnings).toBeUndefined();
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('skips library nodes and uses the first isUserCode node (leaf → ancestor)', async () => {
    write('src/components/Button.tsx', BUTTON_TSX);
    const change = await unresolved.process(
      inputAt('src/components/Button.tsx', 6, [
        { name: 'Inner', isUserCode: false },
        { name: 'Button', isUserCode: true },
        { name: 'App', isUserCode: true },
      ]),
    );
    const chain = change.reactTarget.componentChain;
    expect(chain[0]?.definitionLocation).toBeUndefined();
    expect(chain[1]?.definitionLocation).toMatchObject({
      file: 'src/components/Button.tsx',
      line: 3,
    });
    expect(chain[2]?.definitionLocation).toBeUndefined();
  });

  it('replaces an Extension-supplied definitionLocation with the daemon-resolved one', async () => {
    write('src/components/Button.tsx', BUTTON_TSX);
    const bogus: SourceLocation = {
      file: '/bogus/Button.tsx',
      line: 99,
      column: 1,
      source: 'debugSource',
    };
    const change = await unresolved.process(
      inputAt('src/components/Button.tsx', 6, [
        { name: 'Button', isUserCode: true, definitionLocation: bogus },
      ]),
    );
    expect(change.reactTarget.componentChain[0]?.definitionLocation?.line).toBe(3);
  });

  it('E-30: declaration not found', async () => {
    write('src/pages/App.tsx', 'export const App = () => <main />;\n');
    await expectUnresolved(inputAt('src/pages/App.tsx', 1));
  });

  it('E-30: duplicate declarations of the same name (ambiguous)', async () => {
    write(
      'src/pages/App.tsx',
      [
        'function Button() {}',
        '',
        'function Button() {}',
        '',
        'export const App = () => <main />;',
        '',
      ].join('\n'),
    );
    await expectUnresolved(inputAt('src/pages/App.tsx', 5));
  });

  it('E-30: anonymous HOC (memo/forwardRef) is not a declaration name match', async () => {
    write('src/pages/App.tsx', 'export const Button = memo(() => <button />);\n');
    await expectUnresolved(inputAt('src/pages/App.tsx', 1));
  });

  it('E-30: candidate file missing', async () => {
    await expectUnresolved(inputAt('src/pages/Missing.tsx', 1));
  });

  it('E-30: candidate file over 5MB is not verified', async () => {
    const file = write('src/components/Button.tsx', BUTTON_TSX);
    const bigFs: PipelineFs = {
      ...nodeFsDeps,
      stat: async (path) =>
        path === file
          ? { ...(await nodeFsDeps.stat(path)), size: ANCHOR_MAX_FILE_BYTES + 1 }
          : nodeFsDeps.stat(path),
    };
    const change = await createPipeline({ fs: bigFs }).process(
      inputAt('src/components/Button.tsx', 6),
    );
    expect(change.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
    expect(change.warnings?.map((warning) => warning.code)).toEqual([
      'definition-location-unresolved',
    ]);
  });

  it('E-30: candidate outside projectRoot (path escape) is rejected without a crash', async () => {
    mkdirSync(join(dir, 'outside'), { recursive: true });
    writeFileSync(join(dir, 'outside', 'Button.tsx'), BUTTON_TSX);
    await expectUnresolved(inputAt('../outside/Button.tsx', 1));
  });

  it('adds the warning once per item even when several nodes/attempts fail', async () => {
    write('src/pages/App.tsx', 'export const App = () => <main />;\n');
    const change = await unresolved.process(
      inputAt('src/pages/App.tsx', 1, [
        { name: 'Button', isUserCode: true },
        { name: 'App', isUserCode: true },
      ]),
    );
    expect(
      change.warnings?.filter((w) => w.code === 'definition-location-unresolved'),
    ).toHaveLength(1);
  });

  it('uses Source Map sources to find the defining file when the location file yields no candidate', async () => {
    const declarationFile = write('src/components/Button.tsx', BUTTON_TSX);
    const cardFile = write('src/components/Card.tsx', 'export function Card() {}\n');
    const pipeline = createPipeline({ sources: [declarationFile, cardFile] });
    const change = await pipeline.process(
      inputAt('src/App.tsx', 4, [{ name: 'Button', isUserCode: true }], {
        rawFile: 'http://127.0.0.1:3000/src/App.tsx',
      }),
    );
    expect(change.reactTarget.componentChain[0]?.definitionLocation).toEqual({
      file: 'src/components/Button.tsx',
      line: 3,
      column: 8,
      source: 'debugSource',
    });
  });

  it('AC-05/E-07: stores a backslash-separated location as a "/"-relative definitionLocation', async () => {
    write('src/components/Button.tsx', BUTTON_TSX);
    const change = await unresolved.process(inputAt('src\\components\\Button.tsx', 6));
    expect(change.reactTarget.location.file).toBe('src/components/Button.tsx');
    const definition = change.reactTarget.componentChain[0]?.definitionLocation;
    expect(definition?.file).toBe('src/components/Button.tsx');
    expect(definition?.file).not.toContain('\\');
    expect(definition?.file).not.toMatch(/^[A-Za-z]:/);
  });

  it('E-01/NFR-05: a candidate whose realpath escapes projectRoot is not attached and warns', async () => {
    const outside = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-definition-outside-')));
    try {
      writeFileSync(join(outside, 'Button.tsx'), BUTTON_TSX);
      mkdirSync(join(projectRoot, 'src', 'components'), { recursive: true });
      symlinkSync(
        join(outside, 'Button.tsx'),
        join(projectRoot, 'src', 'components', 'Linked.tsx'),
      );
      const change = await unresolved.process(inputAt('src/components/Linked.tsx', 1));
      expect(change.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
      expect(change.warnings?.map((warning) => warning.code)).toContain(
        'definition-location-unresolved',
      );
      expect(PendingChangeSchema.safeParse(change).success).toBe(true);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('does not warn when projectRoot is unresolved (no candidate verification is possible)', async () => {
    const pipeline = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: {
          resolve: async () => ({ source: 'unresolved' }),
          inspect: async () => ({
            resolution: { source: 'unresolved' },
            candidates: [],
          }),
          invalidate: () => {},
        } satisfies ProjectRootResolver,
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const change = await pipeline.process(inputAt('src/pages/App.tsx', 1));
    expect(change.reactTarget.componentChain[0]?.definitionLocation).toBeUndefined();
    expect(change.warnings).toBeUndefined();
  });
});

describe('createChangePipeline FR-6 E2E attack reproduction (AC-1~AC-4)', () => {
  let base: string;
  let homeRoot: string;
  let projRoot: string;
  let otherRoot: string;
  let sshConfig: string;

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-pipeline-attack-')));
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
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  it('prevents ancestor root escalation and blocks outside-root path from MCP isolation results', async () => {
    const manual = await createManualBindingStore({
      homeDir: join(base, 'daemon-home'),
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
    const pipeline = createChangePipeline({
      resolution: {
        sourceMap: createSourceMapResolver({
          fetchFn: async () => {
            throw new Error('must not fetch');
          },
        }),
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => ({ cwd: projRoot, source: 'port-process-cwd' }),
          fs: nodeFsDeps,
          homeDir: join(base, 'home'),
          runtime: 'darwin',
        }),
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const isolation = createWorkspaceIsolationFilter({
      fs: nodeFsDeps,
      verify: createCodeAnchorVerifier(nodeFsDeps),
      runtime: 'darwin',
    });

    const input = draftInput({ origin: 'http://localhost:5173' });
    const change = await pipeline.process({
      ...input,
      reactTarget: {
        ...input.reactTarget,
        location: {
          file: `file://${sshConfig}`,
          line: 1,
          column: 1,
          source: 'debugSource',
        },
      },
    });

    expect(change.verification?.projectRoot).toBe(projRoot);
    expect(change.verification?.reason).toBe('path-outside-project-root');

    const results = await Promise.all([
      isolation.apply([change], projRoot),
      isolation.apply([change], otherRoot),
      isolation.apply([change]),
    ]);
    for (const result of results) {
      expect(result.included).toEqual([]);
      expect(JSON.stringify(result)).not.toContain(sshConfig);
    }
  });
});

describe('createChangePipeline local .next source map remap (INT-20261206-190005)', () => {
  const PLAN_URL = 'webpack-internal:///(app-pages-browser)/./src/app/plan-card.tsx';
  const PAGE_RSC_URL = 'webpack-internal:///(rsc)/./src/app/page.tsx';
  const PLAN_TSX = [
    "'use client';",
    'export function PlanCard() {',
    '  return (',
    '    <button className="btn">Save</button>',
    '  );',
    '}',
    '',
  ].join('\n');
  const PAGE_TSX = [
    'export default function Page() {',
    '  return (',
    '    <main>',
    '      <button className="btn">Save</button>',
    '    </main>',
    '  );',
    '}',
    '',
  ].join('\n');

  let root: string;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-next-pipeline-')));
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const write = (relative: string, content: string): string => {
    const file = join(root, relative);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
  };

  /** 번들 3:4(0-based) → 원본 4:4(0-based) — 원본 4번째 줄의 `<button`. */
  const evalModule = (sourceUrl: string, relative: string) => ({
    sourceUrl,
    code: 'a();\nb();\n    render();',
    mapJson: buildSourceMap([
      {
        source: join(root, relative),
        generatedLine: 3,
        generatedColumn: 4,
        originalLine: 4,
        originalColumn: 4,
      },
    ]),
  });

  const writeNextApp = (): void => {
    write('src/app/plan-card.tsx', PLAN_TSX);
    write('src/app/page.tsx', PAGE_TSX);
    write(
      '.next/dev/static/chunks/app/page.js',
      buildEvalChunk([
        evalModule(
          'webpack-internal:///(app-pages-browser)/./src/app/other.tsx',
          'src/app/other.tsx',
        ),
        evalModule(PLAN_URL, 'src/app/plan-card.tsx'),
      ]),
    );
    write(
      '.next/dev/server/app/page.js',
      buildEvalChunk([evalModule(PAGE_RSC_URL, 'src/app/page.tsx')]),
    );
  };

  const createPipeline = (nextLocalSourceMap?: NextLocalSourceMapResolver): ChangePipeline =>
    createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: {
          resolve: async () => ({ projectRoot: root, source: 'manual-binding' }),
          inspect: async () => ({
            resolution: { projectRoot: root, source: 'manual-binding' },
            candidates: [],
          }),
          invalidate: () => {},
        } satisfies ProjectRootResolver,
        fs: nodeFsDeps,
        runtime: 'darwin',
        ...(nextLocalSourceMap === undefined ? {} : { nextLocalSourceMap }),
      },
    });

  const inputAt = (
    location: SourceLocation,
    owner: string,
    componentChain: readonly ComponentNode[],
    origin = 'http://localhost:3000',
  ): PendingChangeDraftInput => {
    const base = draftInput({ origin });
    return {
      ...base,
      reactTarget: {
        ...base.reactTarget,
        location,
        componentChain: [...componentChain],
        fingerprint: {
          ownerComponentName: owner,
          jsxTagHint: 'button',
          staticClassTokens: ['btn'],
          textSnippet: 'Save',
        },
      },
    };
  };

  const frameAt = (
    url: string,
    source: SourceLocation['source'] = 'unresolved',
  ): SourceLocation => ({ file: url, line: 3, column: 5, source, rawFile: url });

  it('AC-01/AC-02: Next 16 eval chunk → debugStack+sourcemap original file, chain nodes remapped, no warning', async () => {
    writeNextApp();
    const location = frameAt(PLAN_URL);
    const change = await createPipeline(createNextLocalSourceMapResolver()).process(
      inputAt(location, 'PlanCard', [
        { name: 'PlanCard', isUserCode: true, location },
        {
          name: 'Page',
          isUserCode: true,
          location: frameAt(`about://React/Server/${PAGE_RSC_URL}?4`, 'debugInfo'),
        },
      ]),
    );
    expect(change.reactTarget.location).toEqual({
      file: 'src/app/plan-card.tsx',
      line: 4,
      column: 5,
      source: 'debugStack+sourcemap',
      rawFile: PLAN_URL,
    });
    expect(['exact', 'anchored']).toContain(change.verification?.confidence);
    expect(change.warnings).toBeUndefined();
    expect(change.reactTarget.componentChain.map((node) => node.location)).toEqual([
      {
        file: 'src/app/plan-card.tsx',
        line: 4,
        column: 5,
        source: 'debugStack+sourcemap',
        rawFile: PLAN_URL,
      },
      {
        file: 'src/app/page.tsx',
        line: 4,
        column: 5,
        source: 'debugStack+sourcemap',
        rawFile: `about://React/Server/${PAGE_RSC_URL}?4`,
      },
    ]);
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('AC-04: debugInfo Webpack RSC frame → server chunk eval map', async () => {
    writeNextApp();
    const raw = `about://React/Server/${PAGE_RSC_URL}?4`;
    const change = await createPipeline(createNextLocalSourceMapResolver()).process(
      inputAt(frameAt(raw, 'debugInfo'), 'Page', [{ name: 'Page', isUserCode: true }]),
    );
    expect(change.reactTarget.location).toMatchObject({
      file: 'src/app/page.tsx',
      line: 4,
      source: 'debugStack+sourcemap',
      rawFile: raw,
    });
    expect(change.warnings?.map((w) => w.code) ?? []).not.toContain('sourcemap-unresolved');
  });

  it('AC-05/AC-06: RSC frames without a usable map keep sourcemap-unresolved and are never marked mapped', async () => {
    write('src/app/page.tsx', PAGE_TSX);
    write('.next/dev/server/chunks/ssr/page_x.js', 'render();\n');
    const pipeline = createPipeline(createNextLocalSourceMapResolver());

    const webpackRaw = `about://React/Server/${PAGE_RSC_URL}?4`;
    const webpack = await pipeline.process(
      inputAt(frameAt(webpackRaw), 'Page', [{ name: 'Page', isUserCode: true }]),
    );
    expect(webpack.reactTarget.location).toMatchObject({
      file: 'src/app/page.tsx',
      source: 'unresolved',
      rawFile: webpackRaw,
    });
    expect(webpack.warnings?.map((w) => w.code)).toContain('sourcemap-unresolved');

    const turboRaw = `about://React/Server/file://${root}/.next/dev/server/chunks/ssr/page_x.js`;
    const turbo = await pipeline.process(
      inputAt(frameAt(turboRaw), 'Page', [{ name: 'Page', isUserCode: true }]),
    );
    expect(turbo.reactTarget.location).toMatchObject({ source: 'unresolved', rawFile: turboRaw });
    expect(turbo.verification?.resolvedFile).toBeUndefined();
    expect(turbo.warnings?.map((w) => w.code)).toContain('sourcemap-unresolved');

    // debugInfo 프레임 역매핑 실패(리졸버 호출 후 null): 원 좌표 유지 + sourcemap-unresolved(AC-06)
    const info = await pipeline.process(
      inputAt(frameAt(webpackRaw, 'debugInfo'), 'Page', [{ name: 'Page', isUserCode: true }]),
    );
    expect(info.reactTarget.location).toMatchObject({ source: 'debugInfo', rawFile: webpackRaw });
    expect(info.warnings?.map((w) => w.code)).toContain('sourcemap-unresolved');
  });

  it('AC-06/E-06: debugInfo frame warns when the resolver throws or is skipped (non-loopback)', async () => {
    writeNextApp();
    const raw = `about://React/Server/${PAGE_RSC_URL}?4`;
    const throwing = await createPipeline({
      resolve: async () => {
        throw new Error('boom');
      },
    }).process(inputAt(frameAt(raw, 'debugInfo'), 'Page', []));
    expect(throwing.reactTarget.location).toMatchObject({ source: 'debugInfo', rawFile: raw });
    expect(throwing.warnings?.map((w) => w.code)).toContain('sourcemap-unresolved');

    const resolve = vi.fn<NextLocalSourceMapResolver['resolve']>(async () => null);
    const remote = await createPipeline({ resolve }).process(
      inputAt(frameAt(raw, 'debugInfo'), 'Page', [], 'https://app.example.com'),
    );
    expect(resolve).not.toHaveBeenCalled();
    expect(remote.reactTarget.location).toMatchObject({ source: 'debugInfo', rawFile: raw });
    expect(remote.warnings?.map((w) => w.code)).toContain('sourcemap-unresolved');
  });

  it('FR-06: debugInfo frame warns when projectRoot is unresolved (resolver never called)', async () => {
    writeNextApp();
    const raw = `about://React/Server/${PAGE_RSC_URL}?4`;
    const resolve = vi.fn<NextLocalSourceMapResolver['resolve']>(async () => null);
    const change = await createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: {
          resolve: async () => ({ source: 'unresolved' }),
          inspect: async () => ({
            resolution: { source: 'unresolved' },
            candidates: [],
          }),
          invalidate: () => {},
        } satisfies ProjectRootResolver,
        fs: nodeFsDeps,
        runtime: 'darwin',
        nextLocalSourceMap: { resolve },
      },
    }).process(inputAt(frameAt(raw, 'debugInfo'), 'Page', []));
    expect(resolve).not.toHaveBeenCalled();
    expect(change.reactTarget.location).toMatchObject({ source: 'debugInfo', rawFile: raw });
    expect(change.reactTarget.location.source).not.toBe('debugStack+sourcemap');
    expect(change.warnings?.map((w) => w.code)).toContain('sourcemap-unresolved');
  });

  it('NFR-02: chain nodes share one scan budget per request', async () => {
    write('src/app/page.tsx', PAGE_TSX);
    for (let index = 0; index < 20; index += 1) {
      write(`.next/dev/static/chunks/c${index}.js`, 'unrelated();\n');
    }
    const readFile = vi.fn(nodeFsDeps.readFile);
    const readdir = vi.fn(nodeFsDeps.readdir);
    const resolver = createNextLocalSourceMapResolver({
      fs: { ...nodeFsDeps, readFile, readdir },
      maxScanFiles: 5,
    });
    const chain: ComponentNode[] = Array.from({ length: 6 }, (_, index) => ({
      name: `Missing${index}`,
      isUserCode: true,
      location: frameAt(`webpack-internal:///(app-pages-browser)/./src/missing-${index}.tsx`),
    }));
    await createPipeline(resolver).process(inputAt(frameAt(PLAN_URL), 'PlanCard', chain));
    const chunkReads = readFile.mock.calls.filter(([path]) => path.endsWith('.js')).length;
    expect(chunkReads).toBeLessThanOrEqual(5);
    expect(readdir.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('AC-07: non-loopback origin never calls the local resolver', async () => {
    writeNextApp();
    const resolve = vi.fn<NextLocalSourceMapResolver['resolve']>(async () => null);
    const change = await createPipeline({ resolve }).process(
      inputAt(frameAt(PLAN_URL), 'PlanCard', [], 'https://app.example.com'),
    );
    expect(resolve).not.toHaveBeenCalled();
    expect(change.reactTarget.location.source).toBe('unresolved');
    expect(change.warnings?.map((w) => w.code)).toEqual(['sourcemap-unresolved']);
  });

  it('without an injected resolver keeps the previous E-02 behavior', async () => {
    writeNextApp();
    const change = await createPipeline().process(inputAt(frameAt(PLAN_URL), 'PlanCard', []));
    expect(change.reactTarget.location).toMatchObject({
      file: 'src/app/plan-card.tsx',
      source: 'unresolved',
      rawFile: PLAN_URL,
    });
    expect(change.warnings?.map((w) => w.code)).toEqual(['sourcemap-unresolved']);
  });
});

describe('dataSource resolution and path traversal defense (FR-08)', () => {
  let tree: ProjectTree;
  let manual: ManualBindingStore;

  beforeEach(async () => {
    tree = createProjectTree();
    manual = await createManualBindingStore({
      homeDir: join(tree.base, 'home'),
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
    await manual.set('http://localhost:5173', tree.root);
  });

  afterEach(() => {
    tree.remove();
  });

  const makePipeline = (
    sourceMapResolve = vi.fn(async () => null),
    nextLocalResolve = vi.fn<NextLocalSourceMapResolver['resolve']>(async () => null),
  ) => ({
    sourceMapResolve,
    nextLocalResolve,
    pipeline: createChangePipeline({
      resolution: {
        sourceMap: { resolve: sourceMapResolve },
        nextLocalSourceMap: { resolve: nextLocalResolve },
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => null,
          fs: nodeFsDeps,
          homeDir: join(tree.base, 'home'),
          runtime: 'darwin',
        }),
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    }),
  });

  it('skips sourceMap and nextLocalSourceMap resolvers and verifies anchor for valid dataSource', async () => {
    const { pipeline, sourceMapResolve, nextLocalResolve } = makePipeline();
    const base = draftInput({ origin: 'http://localhost:5173' });
    const change = await pipeline.process({
      ...base,
      reactTarget: {
        ...base.reactTarget,
        location: { file: 'src/App.tsx', line: 1, column: 26, source: 'dataSource' },
        fingerprint: {
          jsxTagHint: 'main',
          staticClassTokens: ['app'],
        },
      },
    });

    expect(sourceMapResolve).not.toHaveBeenCalled();
    expect(nextLocalResolve).not.toHaveBeenCalled();
    expect(change.reactTarget.location).toEqual({
      file: 'src/App.tsx',
      line: 1,
      column: 26,
      source: 'dataSource',
    });
    expect(change.verification).toMatchObject({
      confidence: 'exact',
      projectRoot: tree.root,
      resolvedRelativeFile: 'src/App.tsx',
      resolvedLine: 1,
    });
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it('blocks tampered ../ parent traversal path with source: dataSource', async () => {
    const { pipeline, sourceMapResolve, nextLocalResolve } = makePipeline();
    const base = draftInput({ origin: 'http://localhost:5173' });
    const change = await pipeline.process({
      ...base,
      reactTarget: {
        ...base.reactTarget,
        location: { file: '../secret.ts', line: 1, column: 1, source: 'dataSource' },
      },
    });

    expect(sourceMapResolve).not.toHaveBeenCalled();
    expect(nextLocalResolve).not.toHaveBeenCalled();
    expect(change.verification).toMatchObject({
      confidence: 'ambiguous',
      reason: 'path-outside-project-root',
    });
  });

  it('guards protected node_modules and external symlink escape with source: dataSource', async () => {
    const { pipeline } = makePipeline();
    const base = draftInput({ origin: 'http://localhost:5173' });

    const nodeModulesChange = await pipeline.process({
      ...base,
      reactTarget: {
        ...base.reactTarget,
        location: { file: 'node_modules/lib/index.js', line: 1, column: 1, source: 'dataSource' },
      },
    });
    expect(nodeModulesChange.warnings?.map((w) => w.code)).toContain('protected-area');

    const symlinkEscape = await pipeline.process({
      ...base,
      reactTarget: {
        ...base.reactTarget,
        location: { file: 'linked-outside/secret.tsx', line: 1, column: 1, source: 'dataSource' },
      },
    });
    expect(symlinkEscape.verification).toMatchObject({
      confidence: 'ambiguous',
      reason: 'path-outside-project-root',
    });
    expect(symlinkEscape.warnings?.map((w) => w.code)).toContain('protected-area');
  });

  it('preserves debugStack+sourcemap fallback when source is unresolved', async () => {
    const server = await startSourceMapServer();
    try {
      await manual.set(server.origin, tree.root);
      const map = buildSourceMap([
        {
          source: 'App.tsx',
          generatedLine: 5,
          generatedColumn: 2,
          originalLine: 1,
          originalColumn: 25,
        },
      ]);
      const urlPath = `/@fs${tree.files.appTsx}`;
      server.set(urlPath, { body: `${'\n'.repeat(4)}  x();\n${inlineSourceMapComment(map)}\n` });
      const bundleUrl = `${server.origin}${urlPath}?t=1`;

      const pipeline = createChangePipeline({
        resolution: {
          sourceMap: createSourceMapResolver({ timeoutMs: 500 }),
          rootResolver: createProjectRootResolver({
            manual,
            cwdQuery: async () => null,
            fs: nodeFsDeps,
            homeDir: join(tree.base, 'home'),
            runtime: 'darwin',
          }),
          fs: nodeFsDeps,
          runtime: 'darwin',
        },
      });
      const base = draftInput({ origin: server.origin });
      const change = await pipeline.process({
        ...base,
        reactTarget: {
          ...base.reactTarget,
          location: {
            file: bundleUrl,
            line: 5,
            column: 3,
            source: 'unresolved',
            rawFile: bundleUrl,
          },
          fingerprint: {
            jsxTagHint: 'main',
            staticClassTokens: ['app'],
          },
        },
      });
      expect(change.reactTarget.location).toMatchObject({
        file: 'src/App.tsx',
        line: 1,
        column: 26,
        source: 'debugStack+sourcemap',
      });
      expect(change.verification).toMatchObject({
        confidence: 'exact',
        resolvedRelativeFile: 'src/App.tsx',
      });
    } finally {
      await server.close();
    }
  });
});

describe('createChangePipeline dom_move multi-coordinate resolution (INT-20261215-140844)', () => {
  let tree: ProjectTree;
  let server: SourceMapServer;
  let manual: ManualBindingStore;
  let pipeline: ChangePipeline;

  beforeEach(async () => {
    tree = createProjectTree();
    server = await startSourceMapServer();
    manual = await createManualBindingStore({
      homeDir: join(tree.base, 'home'),
      fs: nodeFsDeps,
      logger: createLogger({ sink: () => {} }),
    });
    pipeline = createChangePipeline({
      resolution: {
        sourceMap: createSourceMapResolver({ timeoutMs: 500 }),
        rootResolver: createProjectRootResolver({
          manual,
          cwdQuery: async () => null,
          fs: nodeFsDeps,
          homeDir: join(tree.base, 'home'),
          runtime: 'darwin',
        }),
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
  });

  afterEach(async () => {
    await server.close();
    tree.remove();
  });

  it('reverse-maps both movedElementSource and referenceElementSource and nested reactTargets', async () => {
    await manual.set(server.origin, tree.root);
    const movedMap = buildSourceMap([
      {
        source: `file://${tree.files.webButton}`,
        generatedLine: 10,
        generatedColumn: 4,
        originalLine: 1,
        originalColumn: 4,
      },
    ]);
    const refMap = buildSourceMap([
      {
        source: `file://${tree.files.appTsx}`,
        generatedLine: 12,
        generatedColumn: 2,
        originalLine: 1,
        originalColumn: 29,
      },
    ]);
    const movedPath = '/assets/moved.js';
    const refPath = '/assets/ref.js';
    server.set(movedPath, {
      body: `${'\n'.repeat(9)}    x();\n${inlineSourceMapComment(movedMap)}\n`,
    });
    server.set(refPath, { body: `${'\n'.repeat(11)}  y();\n${inlineSourceMapComment(refMap)}\n` });
    const movedUrl = `${server.origin}${movedPath}`;
    const refUrl = `${server.origin}${refPath}`;

    const movedLoc: SourceLocation = {
      file: movedUrl,
      line: 10,
      column: 5,
      source: 'unresolved',
      rawFile: movedUrl,
    };
    const refLoc: SourceLocation = {
      file: refUrl,
      line: 12,
      column: 3,
      source: 'unresolved',
      rawFile: refUrl,
    };

    const input = domMoveDraftInput({
      origin: server.origin.replace('127.0.0.1', 'localhost'),
      reactTarget: {
        reactVersion: '19.0.0',
        fiberKey: '__reactFiber$',
        location: movedLoc,
        componentChain: [{ name: 'Button', isUserCode: true, location: movedLoc }],
        slotSelector: 'ul > li:nth-child(2)',
        scope: 'instance',
      },
      mutation: {
        movedElementSource: movedLoc,
        referenceElementSource: refLoc,
        movedReactTarget: {
          reactVersion: '19.0.0',
          fiberKey: '__reactFiber$',
          location: movedLoc,
          componentChain: [{ name: 'Button', isUserCode: true, location: movedLoc }],
          slotSelector: 'ul > li:nth-child(2)',
          scope: 'instance',
        },
        referenceReactTarget: {
          reactVersion: '19.0.0',
          fiberKey: '__reactFiber$',
          location: refLoc,
          componentChain: [{ name: 'App', isUserCode: true, location: refLoc }],
          slotSelector: 'ul > li:nth-child(1)',
          scope: 'instance',
        },
      },
    });

    const change = await pipeline.process(input);
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
    expect(isDomMovePendingChange(change)).toBe(true);
    if (!isDomMovePendingChange(change)) {
      return;
    }
    expect(change.mutation.movedElementSource).toMatchObject({
      file: 'apps/web/src/components/Button.tsx',
      line: 1,
      column: 5,
      source: 'debugStack+sourcemap',
      rawFile: movedUrl,
    });
    expect(change.mutation.referenceElementSource).toMatchObject({
      file: 'src/App.tsx',
      line: 1,
      column: 30,
      source: 'debugStack+sourcemap',
      rawFile: refUrl,
    });
    expect(change.mutation.movedReactTarget?.location).toMatchObject({
      file: 'apps/web/src/components/Button.tsx',
      source: 'debugStack+sourcemap',
    });
    expect(change.mutation.movedReactTarget?.componentChain[0]?.location).toMatchObject({
      file: 'apps/web/src/components/Button.tsx',
      source: 'debugStack+sourcemap',
    });
    expect(change.mutation.referenceReactTarget?.location).toMatchObject({
      file: 'src/App.tsx',
      source: 'debugStack+sourcemap',
    });
  });

  it('safely skips null movedElementSource and referenceElementSource for non-React DOM', async () => {
    const input = domMoveDraftInput({
      origin: server.origin.replace('127.0.0.1', 'localhost'),
      reactTarget: {
        fiberKey: 'unknown',
        location: UNRESOLVED_LOCATION,
        componentChain: [],
        slotSelector: 'ul > li:nth-child(2)',
        scope: 'instance',
      },
      mutation: {
        movedElementSource: null,
        referenceElementSource: null,
      },
    });

    const change = await pipeline.process(input);
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
    expect(isDomMovePendingChange(change)).toBe(true);
    if (!isDomMovePendingChange(change)) {
      return;
    }
    expect(change.mutation.movedElementSource).toBeNull();
    expect(change.mutation.referenceElementSource).toBeNull();
  });
});

describe('createChangePipeline sourcePathHints and revalidate (INT-20261217-182318 AC-02·AC-07)', () => {
  const exactAnchor =
    (projectRoot: string): AnchorVerifier =>
    async (input) => {
      const file = join(projectRoot, input.location.file);
      return {
        confidence: 'exact',
        rootResolutionSource: input.rootResolution.source,
        projectRoot,
        originalLine: input.location.line,
        originalColumn: input.location.column,
        resolvedFile: file,
        resolvedRelativeFile: input.location.file,
        resolvedLine: input.location.line,
        resolvedColumn: input.location.column,
        lineDelta: 0,
        matchCount: 1,
      };
    };

  it('forwards sourcePathHints to the resolver and preserves them on stored changes (style + dom_move)', async () => {
    const seen: Array<{ sourcePathHints?: readonly string[]; workspaceRoot?: string }> = [];
    const pipeline = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: {
          resolve: async (input) => {
            seen.push(input);
            return { source: 'unresolved' };
          },
          inspect: async () => ({ resolution: { source: 'unresolved' }, candidates: [] }),
          invalidate: () => {},
        } satisfies ProjectRootResolver,
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const hints = ['C:\\dev\\proj\\src\\App.tsx', '/home/me/proj/src/App.tsx'];
    const base = draftInput({ origin: 'http://localhost:5173', sourcePathHints: hints });
    const style = await pipeline.process({
      ...base,
      reactTarget: { ...base.reactTarget, componentChain: [] },
    });
    expect(seen[0]?.sourcePathHints).toEqual(hints);
    expect(seen[0]?.workspaceRoot).toBeUndefined();
    expect(style.sourcePathHints).toEqual(hints);
    expect(PendingChangeSchema.safeParse(style).success).toBe(true);

    const move = await pipeline.process(
      domMoveDraftInput({
        origin: 'http://localhost:5173',
        sourcePathHints: hints,
        mutation: { movedElementSource: null, referenceElementSource: null },
      }),
    );
    expect(seen[1]?.sourcePathHints).toEqual(hints);
    expect(move.sourcePathHints).toEqual(hints);
    expect(PendingChangeSchema.safeParse(move).success).toBe(true);
  });

  it('returns the input unchanged on resolver failure while keeping sourcePathHints', async () => {
    const hints = ['/home/me/proj/src/App.tsx'];
    const pipeline = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: {
          resolve: async () => {
            throw new Error('boom');
          },
          inspect: async () => ({ resolution: { source: 'unresolved' }, candidates: [] }),
          invalidate: () => {},
        },
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    const change = await pipeline.process(draftInput({ sourcePathHints: hints }));
    expect(change.sourcePathHints).toEqual(hints);
    expect(change.verification).toBeUndefined();
    expect(change.warnings).toBeUndefined();
  });

  it('revalidate returns null without resolution deps, on resolver errors, and when resolution fails', async () => {
    expect(await createChangePipeline().revalidate(pendingChange())).toBeNull();

    const throwing = createChangePipeline({
      resolution: {
        sourceMap: { resolve: async () => null },
        rootResolver: {
          resolve: async () => {
            throw new Error('boom');
          },
          inspect: async () => ({ resolution: { source: 'unresolved' }, candidates: [] }),
          invalidate: () => {},
        },
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });
    expect(await throwing.revalidate(pendingChange())).toBeNull();
  });

  it('revalidate recomputes verification and preserves base warnings while replacing computed warnings', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-revalidate-')));
    try {
      const file = join(root, 'src', 'components', 'Button.tsx');
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, 'export function Button() { return null; }\n');
      const seen: Array<{ sourcePathHints?: readonly string[]; warnings?: readonly unknown[] }> =
        [];
      const pipeline = createChangePipeline({
        resolution: {
          sourceMap: { resolve: async () => null },
          rootResolver: {
            resolve: async (input) => {
              seen.push(input);
              return { projectRoot: root, source: 'manual-binding' };
            },
            inspect: async () => ({
              resolution: { projectRoot: root, source: 'manual-binding' },
              candidates: [],
            }),
            invalidate: () => {},
          } satisfies ProjectRootResolver,
          anchor: exactAnchor(root),
          fs: nodeFsDeps,
          runtime: 'darwin',
        },
      });
      const base = pendingChange();
      const change = pendingChange({
        origin: 'http://localhost:5173',
        sourcePathHints: ['/home/me/proj/src/components/Button.tsx'],
        reactTarget: {
          ...base.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            line: 1,
            column: 1,
            source: 'debugSource',
          },
          componentChain: [],
        },
        warnings: [
          { code: 'react-fiber-not-found', message: 'keep me' },
          { code: 'sourcemap-unresolved', message: 'stale' },
          { code: 'protected-area', message: 'stale' },
          { code: 'definition-location-unresolved', message: 'stale' },
        ],
      });
      const result = await pipeline.revalidate(change);
      expect(result).not.toBeNull();
      expect(seen[0]?.sourcePathHints).toEqual(change.sourcePathHints);
      expect(result?.warnings).toEqual([{ code: 'react-fiber-not-found', message: 'keep me' }]);
      expect(result?.verification).toMatchObject({
        confidence: 'exact',
        projectRoot: root,
        rootResolutionSource: 'manual-binding',
      });
      expect(result?.reactTarget.location).toMatchObject({
        file: 'src/components/Button.tsx',
        line: 1,
        column: 1,
      });
      expect('mutation' in (result ?? {})).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('revalidate recomputes freshly produced computed warnings and normalizes empty warnings to []', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-revalidate-warn-')));
    try {
      const pipeline = createChangePipeline({
        resolution: {
          sourceMap: { resolve: async () => null },
          rootResolver: {
            resolve: async () => ({ projectRoot: root, source: 'manual-binding' }),
            inspect: async () => ({
              resolution: { projectRoot: root, source: 'manual-binding' },
              candidates: [],
            }),
            invalidate: () => {},
          },
          anchor: exactAnchor(root),
          fs: nodeFsDeps,
          runtime: 'darwin',
        },
      });
      const base = pendingChange();
      const change = pendingChange({
        reactTarget: {
          ...base.reactTarget,
          location: {
            file: 'src/components/Missing.tsx',
            line: 1,
            column: 1,
            source: 'debugSource',
          },
          componentChain: [{ name: 'Button', isUserCode: true }],
        },
        warnings: [
          { code: 'react-fiber-not-found', message: 'keep me' },
          { code: 'protected-area', message: 'stale' },
        ],
      });
      const withWarning = await pipeline.revalidate(change);
      expect(withWarning?.warnings?.map((warning) => warning.code)).toEqual([
        'react-fiber-not-found',
        'definition-location-unresolved',
      ]);

      const clean = pendingChange({
        reactTarget: { ...base.reactTarget, componentChain: [] },
      });
      const cleanResult = await pipeline.revalidate(clean);
      expect(cleanResult?.warnings).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('revalidate resolves dom_move mutation coordinates', async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-revalidate-move-')));
    try {
      const file = join(root, 'src', 'components', 'Button.tsx');
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, 'export function Button() { return null; }\n');
      const pipeline = createChangePipeline({
        resolution: {
          sourceMap: { resolve: async () => null },
          rootResolver: {
            resolve: async () => ({ projectRoot: root, source: 'manual-binding' }),
            inspect: async () => ({
              resolution: { projectRoot: root, source: 'manual-binding' },
              candidates: [],
            }),
            invalidate: () => {},
          },
          anchor: exactAnchor(root),
          fs: nodeFsDeps,
          runtime: 'darwin',
        },
      });
      const base = domMovePendingChange();
      const change = domMovePendingChange({
        reactTarget: {
          ...base.reactTarget,
          location: {
            file: 'src/components/Button.tsx',
            line: 1,
            column: 1,
            source: 'debugSource',
          },
          componentChain: [],
        },
        mutation: {
          movedElementSource: {
            file: 'src/components/Button.tsx',
            line: 1,
            column: 1,
            source: 'debugSource',
          },
          referenceElementSource: null,
        },
      });
      const result = await pipeline.revalidate(change);
      expect(result?.mutation).toBeDefined();
      expect(result?.mutation?.action).toBe(change.mutation.action);
      expect(result?.mutation?.movedElementSource).toMatchObject({
        file: 'src/components/Button.tsx',
        line: 1,
        column: 1,
        source: 'debugSource',
      });
      expect(result?.mutation?.referenceElementSource).toBeNull();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('createChangePipeline styleReference (spec §6.1.17, INT-20261225-011037)', () => {
  let root: string;
  let projectRoot: string | undefined;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-style-reference-')));
    for (const file of ['src/components/Button.tsx', 'src/Ref.tsx', 'node_modules/lib/index.js']) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), 'export const x = 1;\n');
    }
    projectRoot = root;
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const pipelineOf = (onMap: () => void = () => {}) =>
    createChangePipeline({
      resolution: {
        sourceMap: {
          resolve: async (url) => {
            onMap();
            return url.endsWith('/ref.js') ? { source: 'src/Ref.tsx', line: 7, column: 3 } : null;
          },
        },
        rootResolver: {
          resolve: async () =>
            projectRoot === undefined
              ? { source: 'unresolved' }
              : { projectRoot, source: 'manual-binding' },
          inspect: async () => ({ resolution: { source: 'unresolved' }, candidates: [] }),
          invalidate: () => {},
        } satisfies ProjectRootResolver,
        fs: nodeFsDeps,
        runtime: 'darwin',
      },
    });

  const inputWith = (location: SourceLocation | null): StylePendingChangeDraftInput => {
    const base = draftInput({ origin: 'http://localhost:5173' });
    return {
      ...base,
      reactTarget: { ...base.reactTarget, componentChain: [] },
      styleReference: {
        location,
        classTokens: ['btn'],
        groups: ['color'],
        tokens: [],
        previewed: false,
      },
    };
  };
  const bundle: SourceLocation = {
    file: 'http://localhost:5173/ref.js',
    line: 1,
    column: 9,
    source: 'unresolved',
  };
  const locationOf = (change: PendingChange): SourceLocation | null | undefined =>
    isDomMovePendingChange(change) || isTextChangePendingChange(change)
      ? undefined
      : change.styleReference?.location;

  it('maps the reference bundle location to its source and keeps the other fields', async () => {
    const change = await pipelineOf().process(inputWith(bundle));
    expect(locationOf(change)).toMatchObject({ file: 'src/Ref.tsx', line: 7, column: 3 });
    expect(change).toMatchObject({ styleReference: { classTokens: ['btn'], groups: ['color'] } });
    expect(PendingChangeSchema.safeParse(change).success).toBe(true);
  });

  it.each(['node_modules/lib/index.js', '../outside/x.tsx', '/nowhere/x.tsx'])(
    'nulls a protected or outside reference (%s) without warning about or dropping the item',
    async (file) => {
      const plain = await pipelineOf().process(inputWith(null));
      const change = await pipelineOf().process(
        inputWith({ file, line: 1, column: 1, source: 'debugSource' }),
      );
      expect(locationOf(change)).toBeNull();
      expect(change.warnings).toEqual(plain.warnings);
      expect(change.verification).toEqual(plain.verification);
    },
  );

  it('does not warn on the item when the reference cannot be mapped', async () => {
    const plain = await pipelineOf().process(inputWith(null));
    const change = await pipelineOf().process(
      inputWith({ ...bundle, file: 'http://localhost:5173/other.js' }),
    );
    expect(locationOf(change)?.source).toBe('unresolved');
    expect(change.warnings).toEqual(plain.warnings);
  });

  it('keeps the original while projectRoot is unknown and resolves it on revalidate', async () => {
    projectRoot = undefined;
    const pipeline = pipelineOf();
    const change = await pipeline.process(inputWith(bundle));
    expect(locationOf(change)).toEqual(bundle);
    projectRoot = root;
    const result = await pipeline.revalidate(change);
    expect(result?.styleReference?.location).toMatchObject({ file: 'src/Ref.tsx', line: 7 });
  });

  describe('parentChange (spec §6.1.18, INT-20261225-011031)', () => {
    const withParent = (location: SourceLocation): StylePendingChangeDraftInput => {
      const { styleReference: _reference, ...input } = inputWith(null);
      const node = { name: 'Row', kind: 'function' as const, isUserCode: true };
      return {
        ...input,
        parentChange: {
          reactTarget: { ...input.reactTarget, componentChain: [{ ...node, location }], location },
          changes: [{ property: 'gap', before: null, beforeComputed: 'normal', after: '10px' }],
          affectedCount: 3,
        },
      };
    };
    const parentOf = (change: PendingChange) =>
      isDomMovePendingChange(change) || isTextChangePendingChange(change)
        ? undefined
        : change.parentChange;

    it('maps and verifies the parent like the selected element without touching the item', async () => {
      const { parentChange: _parent, ...plainInput } = withParent(bundle);
      const plain = await pipelineOf().process(plainInput);
      const change = await pipelineOf().process(withParent(bundle));
      expect(parentOf(change)).toMatchObject({
        reactTarget: { location: { file: 'src/Ref.tsx' } },
        affectedCount: 3,
        changes: [{ property: 'gap', after: '10px' }],
        verification: { projectRoot: root, originalLine: 7 },
      });
      expect(parentOf(change)?.reactTarget.componentChain[0]?.location?.file).toBe('src/Ref.tsx');
      expect(change.warnings).toEqual(plain.warnings);
      expect(change.verification).toEqual(plain.verification);
      expect(PendingChangeSchema.safeParse(change).success).toBe(true);
    });

    it('never confirms a protected parent and flags an outside parent', async () => {
      const at = (file: string) =>
        pipelineOf().process(withParent({ file, line: 1, column: 1, source: 'debugSource' }));
      expect(parentOf(await at('node_modules/lib/index.js'))?.verification?.confidence).toBe(
        'ambiguous',
      );
      expect(parentOf(await at('../outside/x.tsx'))?.verification?.reason).toBe(
        'path-outside-project-root',
      );
    });

    it('resolves the parent again on revalidate', async () => {
      projectRoot = undefined;
      const pipeline = pipelineOf();
      const change = await pipeline.process(withParent(bundle));
      expect(parentOf(change)?.verification?.projectRoot).toBeUndefined();
      projectRoot = root;
      const result = await pipeline.revalidate(change);
      expect(result?.parentChange).toMatchObject({
        reactTarget: { location: { file: 'src/Ref.tsx' } },
        verification: { projectRoot: root },
        changes: [{ after: '10px' }],
      });
    });

    describe('structuredParent (spec §6.1.19, INT-20261225-011034)', () => {
      const structured = (location: SourceLocation): StylePendingChangeDraftInput => {
        const { parentChange, ...input } = withParent(location);
        return {
          ...input,
          structuredRequests: [
            {
              kind: 'responsive',
              target: 'parent',
              viewport: { device: 'mobile' },
              declarations: [{ property: 'display', value: 'flex' }],
              text: ' 모바일에서는\u200B 세로로 ',
            },
          ],
          structuredParent: { reactTarget: parentChange!.reactTarget, affectedCount: 3 },
        };
      };
      const structuredOf = (change: PendingChange) =>
        isDomMovePendingChange(change) || isTextChangePendingChange(change)
          ? undefined
          : change.structuredParent;

      it('maps and verifies a parent that has no unconditional change', async () => {
        const change = await pipelineOf().process(structured(bundle));
        expect(structuredOf(change)).toMatchObject({
          reactTarget: { location: { file: 'src/Ref.tsx' } },
          affectedCount: 3,
          verification: { projectRoot: root, originalLine: 7 },
        });
        expect(change).not.toHaveProperty('parentChange');
        expect(change).toMatchObject({ structuredRequests: [{ text: '모바일에서는 세로로' }] });
        expect(PendingChangeSchema.safeParse(change).success).toBe(true);
      });

      it('resolves the shared parent once and gives both fields the same place', async () => {
        const input = { ...withParent(bundle), ...structured(bundle) };
        const onMap = vi.fn();
        await pipelineOf(onMap).process(withParent(bundle));
        const once = onMap.mock.calls.length;
        onMap.mockClear();
        const change = await pipelineOf(onMap).process(input);
        expect(onMap).toHaveBeenCalledTimes(once);
        expect(structuredOf(change)).toEqual({
          reactTarget: parentOf(change)?.reactTarget,
          verification: parentOf(change)?.verification,
          affectedCount: 3,
        });
        expect(parentOf(change)?.verification?.projectRoot).toBe(root);
        expect(structuredOf(change)).not.toHaveProperty('changes');
      });

      it('never confirms a protected parent', async () => {
        const change = await pipelineOf().process(
          structured({
            file: 'node_modules/lib/index.js',
            line: 1,
            column: 1,
            source: 'debugSource',
          }),
        );
        expect(structuredOf(change)?.verification?.confidence).toBe('ambiguous');
      });

      it('resolves the parent again on revalidate', async () => {
        projectRoot = undefined;
        const pipeline = pipelineOf();
        const change = await pipeline.process(structured(bundle));
        projectRoot = root;
        const result = await pipeline.revalidate(change);
        expect(result?.structuredParent).toMatchObject({
          reactTarget: { location: { file: 'src/Ref.tsx' } },
          verification: { projectRoot: root },
          affectedCount: 3,
        });
        expect(result).not.toHaveProperty('parentChange');
      });
    });

    describe('text_change (spec §6.1.20, INT-20261225-011038)', () => {
      it('processes and revalidates text_change without leaking style fields', async () => {
        projectRoot = undefined;
        const pipeline = pipelineOf();
        const input = textChangeDraftInput({
          reactTarget: {
            ...textChangeDraftInput().reactTarget,
            location: bundle,
          },
        });
        const processed = await pipeline.process(input);
        expect(isTextChangePendingChange(processed)).toBe(true);
        expect(PendingChangeSchema.safeParse(processed).success).toBe(true);
        expect(processed).not.toHaveProperty('changes');
        expect(processed).not.toHaveProperty('styleContext');
        expect(processed).not.toHaveProperty('parentChange');
        expect(processed).not.toHaveProperty('structuredParent');

        projectRoot = root;
        const revalidated = await pipeline.revalidate(processed);
        expect(revalidated).toMatchObject({
          reactTarget: { location: { file: 'src/Ref.tsx' } },
          verification: { projectRoot: root },
        });
        expect(revalidated).not.toHaveProperty('mutation');
        expect(revalidated).not.toHaveProperty('parentChange');
        expect(revalidated).not.toHaveProperty('structuredParent');
      });
    });
  });
});
