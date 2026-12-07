import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nodeFsDeps } from '../fs-deps.js';
import { createProjectTree } from '../testing/project-tree.js';
import {
  buildEvalChunk,
  buildSourceMap,
  inlineSourceMapComment,
} from '../testing/sourcemap-server.js';
import {
  createNextLocalSourceMapResolver,
  createNextScanBudget,
  extractEvalSourceMap,
  parseNextFrame,
  type NextEvalFs,
} from './next-eval-sourcemap-resolver.js';

const PLAN_URL = 'webpack-internal:///(app-pages-browser)/./src/app/plan-card.tsx';
const PAGE_RSC_URL = 'webpack-internal:///(rsc)/./src/app/page.tsx';

const write = (path: string, content: string): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};

/** 번들 3:4(0-based col) → 원본 originalLine:2(0-based col) 단일 매핑. */
const mapTo = (source: string, originalLine: number): string =>
  buildSourceMap([
    { source, generatedLine: 3, generatedColumn: 4, originalLine, originalColumn: 2 },
  ]);

const MODULE_CODE = 'line1();\nline2();\n    render();';

const evalModule = (sourceUrl: string, source: string, originalLine: number) => ({
  sourceUrl,
  code: MODULE_CODE,
  mapJson: mapTo(source, originalLine),
});

describe('parseNextFrame', () => {
  it('parses webpack-internal frames with namespace and strips RSC wrappers and query tokens', () => {
    expect(parseNextFrame(PLAN_URL)).toEqual({
      kind: 'webpack',
      target: PLAN_URL,
      namespace: 'app-pages-browser',
    });
    expect(parseNextFrame(`about://React/Server/rsc://React/Server/${PAGE_RSC_URL}?4#x`)).toEqual({
      kind: 'webpack',
      target: PAGE_RSC_URL,
      namespace: 'rsc',
    });
    expect(parseNextFrame('webpack-internal:///./src/a.tsx')).toEqual({
      kind: 'webpack',
      target: 'webpack-internal:///./src/a.tsx',
      namespace: null,
    });
  });

  it('parses absolute file:// frames and rejects others', () => {
    expect(parseNextFrame('about://React/Server/file:///repo/.next/server/a.js?1')).toEqual({
      kind: 'file',
      path: '/repo/.next/server/a.js',
    });
    expect(parseNextFrame('http://localhost:3000/_next/static/chunks/a.js')).toBeNull();
    expect(parseNextFrame('webpack-internal:///(rsc)/./a\u0001.tsx')).toBeNull();
    expect(parseNextFrame('webpack-internal:///(rsc)/./a b.tsx')).toBeNull();
    expect(parseNextFrame('file://remote-host/share/a.js')).toBeNull();
    expect(parseNextFrame('')).toBeNull();
  });
});

describe('extractEvalSourceMap', () => {
  it('returns null for a missing target or a block without data: map', () => {
    expect(extractEvalSourceMap('eval("x();");', PLAN_URL)).toBeNull();
    expect(
      extractEvalSourceMap(`eval("x();\\n//# sourceURL=${PLAN_URL}\\n");`, PLAN_URL),
    ).toBeNull();
    expect(extractEvalSourceMap('anything', '')).toBeNull();
  });

  it('never borrows the previous eval block map for a non-eval module', () => {
    const chunk = `${buildEvalChunk([
      { sourceUrl: PAGE_RSC_URL, code: 'a();', mapJson: mapTo('/x/page.tsx', 1) },
    ])}\n/* plain */ x();\n//# sourceURL=${PLAN_URL}\n`;
    expect(extractEvalSourceMap(chunk, PAGE_RSC_URL)).not.toBeNull();
    expect(extractEvalSourceMap(chunk, PLAN_URL)).toBeNull();
  });
});

describe('createNextLocalSourceMapResolver', () => {
  let base: string;
  let root: string;
  let outside: string;

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-next-')));
    root = join(base, 'app');
    outside = join(base, 'outside');
    mkdirSync(root, { recursive: true });
    mkdirSync(outside, { recursive: true });
  });
  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const planSource = (): string => join(root, 'src', 'app', 'plan-card.tsx');

  /** A(다른 모듈)·접두 동일 sourceURL·B(plan-card) 3개 eval 블록. */
  const multiModuleChunk = (planLine: number): string =>
    buildEvalChunk([
      evalModule(
        'webpack-internal:///(app-pages-browser)/./src/app/a.tsx',
        join(root, 'src/app/a.tsx'),
        99,
      ),
      evalModule(`${PLAN_URL}-old`, join(root, 'src/app/plan-card.tsx-old'), 77),
      evalModule(PLAN_URL, planSource(), planLine),
    ]);

  it('Next 16 .next/dev: maps the matching eval block among several modules (no A↔B leakage)', async () => {
    write(join(root, '.next/dev/static/chunks/app/page.js'), multiModuleChunk(10));
    const resolver = createNextLocalSourceMapResolver();
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toEqual({
      source: planSource(),
      line: 10,
      column: 3,
    });
    expect(
      await resolver.resolve('webpack-internal:///(app-pages-browser)/./src/app/a.tsx', 3, 5, root),
    ).toMatchObject({ line: 99 });
    expect(await resolver.resolve(`${PLAN_URL}-old`, 3, 5, root)).toMatchObject({ line: 77 });
  });

  it('Next 15 .next: falls back when .next/dev is absent', async () => {
    write(join(root, '.next/static/chunks/app/page.js'), multiModuleChunk(20));
    const resolver = createNextLocalSourceMapResolver();
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toMatchObject({ line: 20 });
  });

  it('prefers .next/dev over .next and returns null without any .next', async () => {
    const resolver = createNextLocalSourceMapResolver();
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toBeNull();
    write(join(root, '.next/static/chunks/app/page.js'), multiModuleChunk(20));
    write(join(root, '.next/dev/static/chunks/app/page.js'), multiModuleChunk(10));
    expect(await createNextLocalSourceMapResolver().resolve(PLAN_URL, 3, 5, root)).toMatchObject({
      line: 10,
    });
  });

  it('handles the real __webpack_require__.ts("…\\n…")); tail (literal \\n, inner sourceURL=[module])', async () => {
    const body = `${MODULE_CODE}\n//# sourceURL=[module]\n${inlineSourceMapComment(mapTo(planSource(), 12))}\n//# sourceURL=${PLAN_URL}\n`;
    write(
      join(root, '.next/dev/static/chunks/app/page.js'),
      `/***/ "(app-pages-browser)/./src/app/plan-card.tsx":\n/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {\n\neval(__webpack_require__.ts(${JSON.stringify(body)}));\n\n/***/ })\n`,
    );
    expect(await createNextLocalSourceMapResolver().resolve(PLAN_URL, 3, 5, root)).toMatchObject({
      source: planSource(),
      line: 12,
    });
  });

  it('returns null for corrupted base64 or JSON payloads', async () => {
    const broken = Buffer.from('{not json', 'utf8').toString('base64');
    write(
      join(root, '.next/dev/static/chunks/app/page.js'),
      [
        `eval("x();\\n//# sourceMappingURL=data:application/json;base64,!!!!\\n//# sourceURL=${PLAN_URL}\\n");`,
        `eval("x();\\n//# sourceMappingURL=data:application/json;base64,${broken}\\n//# sourceURL=${PAGE_RSC_URL}\\n");`,
      ].join('\n'),
    );
    const resolver = createNextLocalSourceMapResolver();
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toBeNull();
    expect(await resolver.resolve(PAGE_RSC_URL, 3, 5, root)).toBeNull();
  });

  it('rejects invalid coordinates and relative projectRoot', async () => {
    write(join(root, '.next/dev/static/chunks/app/page.js'), multiModuleChunk(10));
    const resolver = createNextLocalSourceMapResolver();
    expect(await resolver.resolve(PLAN_URL, 0, 5, root)).toBeNull();
    expect(await resolver.resolve(PLAN_URL, 3, 0, root)).toBeNull();
    expect(await resolver.resolve(PLAN_URL, 3, 5, 'relative/root')).toBeNull();
    expect(await resolver.resolve(PLAN_URL, 50, 1, root)).toBeNull();
  });

  it('Webpack RSC: about://React/Server/…(rsc)…?4 prefers server/ chunks; client namespace prefers static/chunks', async () => {
    const pageSource = join(root, 'src/app/page.tsx');
    write(
      join(root, '.next/dev/server/app/page.js'),
      buildEvalChunk([
        evalModule(PAGE_RSC_URL, pageSource, 5),
        evalModule(PLAN_URL, planSource(), 6),
      ]),
    );
    write(
      join(root, '.next/dev/static/chunks/app/page.js'),
      buildEvalChunk([
        evalModule(PAGE_RSC_URL, pageSource, 50),
        evalModule(PLAN_URL, planSource(), 60),
      ]),
    );
    const resolver = createNextLocalSourceMapResolver();
    expect(await resolver.resolve(`about://React/Server/${PAGE_RSC_URL}?4`, 3, 5, root)).toEqual({
      source: pageSource,
      line: 5,
      column: 3,
    });
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toMatchObject({ line: 60 });
  });

  it('Turbopack RSC file:// chunk: inline map with [project]/ source', async () => {
    const chunk = join(root, '.next/dev/server/chunks/ssr/page_abc.js');
    write(
      chunk,
      `${MODULE_CODE}\n${inlineSourceMapComment(mapTo('[project]/src/app/page.tsx', 8))}\n`,
    );
    const raw = `about://React/Server/${pathToFileURL(chunk).href}?1`;
    expect(await createNextLocalSourceMapResolver().resolve(raw, 3, 5, root)).toEqual({
      source: '[project]/src/app/page.tsx',
      line: 8,
      column: 3,
    });
  });

  it('Turbopack RSC file:// chunk: external .js.map index map (sections) with relative source', async () => {
    const dir = join(root, '.next/dev/server/chunks/ssr');
    write(join(dir, 'page_def.js'), `${MODULE_CODE}\n//# sourceMappingURL=page_def.js.map\n`);
    const inner = JSON.parse(mapTo('../../../../../src/app/page.tsx', 9)) as object;
    write(
      join(dir, 'page_def.js.map'),
      JSON.stringify({ version: 3, sections: [{ offset: { line: 0, column: 0 }, map: inner }] }),
    );
    const raw = `about://React/Server/${pathToFileURL(join(dir, 'page_def.js')).href}`;
    expect(await createNextLocalSourceMapResolver().resolve(raw, 3, 5, root)).toEqual({
      source: join(root, 'src/app/page.tsx'),
      line: 9,
      column: 3,
    });
  });

  it('returns null when the mapped source is still inside .next', async () => {
    const chunk = join(root, '.next/dev/server/chunks/ssr/page_ghi.js');
    write(chunk, `${MODULE_CODE}\n${inlineSourceMapComment(mapTo('other-chunk.js', 4))}\n`);
    const raw = `about://React/Server/${pathToFileURL(chunk).href}`;
    expect(await createNextLocalSourceMapResolver().resolve(raw, 3, 5, root)).toBeNull();
  });

  describe('security boundaries (NFR-01 · AC-07)', () => {
    const validTurbopackChunk = (): string =>
      `${MODULE_CODE}\n${inlineSourceMapComment(mapTo('[project]/src/app/page.tsx', 8))}\n`;

    it('rejects file:///etc/passwd and ../ escapes out of .next', async () => {
      write(join(root, 'outside.js'), validTurbopackChunk());
      mkdirSync(join(root, '.next/server'), { recursive: true });
      const resolver = createNextLocalSourceMapResolver();
      expect(
        await resolver.resolve('about://React/Server/file:///etc/passwd', 1, 1, root),
      ).toBeNull();
      expect(
        await resolver.resolve(
          `about://React/Server/file://${root}/.next/server/../../outside.js`,
          3,
          5,
          root,
        ),
      ).toBeNull();
    });

    it('NFR-01/E-05: file:// frames outside the root are rejected lexically without fs access', async () => {
      const touched: string[] = [];
      const spy =
        <A extends unknown[], R>(fn: (path: string, ...rest: A) => R) =>
        (path: string, ...rest: A): R => {
          touched.push(path);
          return fn(path, ...rest);
        };
      const fs: NextEvalFs = {
        ...nodeFsDeps,
        realpath: spy(nodeFsDeps.realpath),
        exists: spy(nodeFsDeps.exists),
        stat: spy(nodeFsDeps.stat),
        readFile: spy(nodeFsDeps.readFile),
        readdir: spy(nodeFsDeps.readdir),
      };
      const resolver = createNextLocalSourceMapResolver({ fs });
      for (const raw of [
        'about://React/Server/file:///etc/.next/x.js',
        `file://${outside}/.next/server/a.js`,
      ]) {
        expect(await resolver.resolve(raw, 3, 5, root)).toBeNull();
      }
      expect(touched.length).toBeGreaterThan(0);
      expect(touched.every((path) => path === root || path.startsWith(`${root}/`))).toBe(true);
    });

    it('rejects a .next directory symlinked outside the project root (webpack + file frames)', async () => {
      write(join(outside, 'next/dev/static/chunks/app/page.js'), multiModuleChunk(10));
      write(join(outside, 'next/dev/server/chunks/a.js'), validTurbopackChunk());
      symlinkSync(join(outside, 'next'), join(root, '.next'), 'dir');
      const resolver = createNextLocalSourceMapResolver();
      expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toBeNull();
      expect(
        await resolver.resolve(
          `about://React/Server/${pathToFileURL(join(root, '.next/dev/server/chunks/a.js')).href}`,
          3,
          5,
          root,
        ),
      ).toBeNull();
    });

    it('rejects chunk symlinks escaping .next (webpack scan + file frame)', async () => {
      write(join(outside, 'evil.js'), multiModuleChunk(10));
      write(join(outside, 'evil-turbo.js'), validTurbopackChunk());
      mkdirSync(join(root, '.next/dev/static/chunks'), { recursive: true });
      mkdirSync(join(root, '.next/dev/server/chunks'), { recursive: true });
      symlinkSync(join(outside, 'evil.js'), join(root, '.next/dev/static/chunks/evil.js'));
      symlinkSync(join(outside, 'evil-turbo.js'), join(root, '.next/dev/server/chunks/t.js'));
      const resolver = createNextLocalSourceMapResolver();
      expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toBeNull();
      expect(
        await resolver.resolve(
          `about://React/Server/${pathToFileURL(join(root, '.next/dev/server/chunks/t.js')).href}`,
          3,
          5,
          root,
        ),
      ).toBeNull();
    });

    it('rejects external maps via ../, http:// or a symlink out of .next', async () => {
      const dir = join(root, '.next/dev/server/chunks');
      const map = mapTo('[project]/src/app/page.tsx', 8);
      write(join(root, '.next/secret.js.map'), map);
      write(join(outside, 'o.js.map'), map);
      write(join(dir, 'up.js'), `${MODULE_CODE}\n//# sourceMappingURL=../../secret.js.map\n`);
      write(
        join(dir, 'http.js'),
        `${MODULE_CODE}\n//# sourceMappingURL=http://127.0.0.1:1/x.map\n`,
      );
      write(join(dir, 'link.js'), `${MODULE_CODE}\n//# sourceMappingURL=link.js.map\n`);
      symlinkSync(join(outside, 'o.js.map'), join(dir, 'link.js.map'));
      const resolver = createNextLocalSourceMapResolver();
      for (const name of ['up.js', 'http.js', 'link.js']) {
        const raw = `about://React/Server/${pathToFileURL(join(dir, name)).href}`;
        expect(await resolver.resolve(raw, 3, 5, root)).toBeNull();
      }
    });
  });

  it('stops scanning (null) beyond maxScanFiles / maxScanBytes', async () => {
    const chunks = join(root, '.next/dev/static/chunks');
    write(join(chunks, 'a.js'), 'unrelated();\n');
    write(join(chunks, 'b.js'), multiModuleChunk(10));
    expect(
      await createNextLocalSourceMapResolver({ maxScanFiles: 1 }).resolve(PLAN_URL, 3, 5, root),
    ).toBeNull();
    expect(
      await createNextLocalSourceMapResolver({ maxScanBytes: 20 }).resolve(PLAN_URL, 3, 5, root),
    ).toBeNull();
    expect(await createNextLocalSourceMapResolver().resolve(PLAN_URL, 3, 5, root)).toMatchObject({
      line: 10,
    });
  });

  it('NFR-02/E-09: self-referencing directory symlinks do not bypass the scan budget (fast null, negative cache)', async () => {
    const chunks = join(root, '.next/dev/static/chunks');
    mkdirSync(chunks, { recursive: true });
    for (let index = 0; index < 8; index += 1) {
      symlinkSync('.', join(chunks, `loop${index}`), 'dir');
    }
    mkdirSync(join(chunks, 'deep'), { recursive: true });
    symlinkSync('..', join(chunks, 'deep', 'up'), 'dir');
    const readdir = vi.fn(nodeFsDeps.readdir);
    const resolver = createNextLocalSourceMapResolver({ fs: { ...nodeFsDeps, readdir } });
    const started = performance.now();
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toBeNull();
    expect(performance.now() - started).toBeLessThan(500);
    // 방문 디렉터리 realpath 재방문 금지: chunks·deep 2개만 readdir
    expect(readdir.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('NFR-02/E-09: exceeding maxScanEntries returns null and is negatively cached (no rescan)', async () => {
    const chunks = join(root, '.next/dev/static/chunks');
    for (let index = 0; index < 10; index += 1) {
      mkdirSync(join(chunks, `d${index}`), { recursive: true });
    }
    write(join(chunks, 'z.js'), multiModuleChunk(10));
    const readdir = vi.fn(nodeFsDeps.readdir);
    const resolver = createNextLocalSourceMapResolver({
      fs: { ...nodeFsDeps, readdir },
      maxScanEntries: 5,
    });
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toBeNull();
    const calls = readdir.mock.calls.length;
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toBeNull();
    expect(readdir.mock.calls.length).toBe(calls);
  });

  it('NFR-02: a shared budget caps total reads across resolve calls', async () => {
    const chunks = join(root, '.next/dev/static/chunks');
    for (let index = 0; index < 10; index += 1) {
      write(join(chunks, `c${index}.js`), 'unrelated();\n');
    }
    const readFile = vi.fn(nodeFsDeps.readFile);
    const resolver = createNextLocalSourceMapResolver({
      fs: { ...nodeFsDeps, readFile },
      maxScanFiles: 3,
    });
    const budget = createNextScanBudget();
    for (let index = 0; index < 5; index += 1) {
      const url = `webpack-internal:///(app-pages-browser)/./src/missing-${index}.tsx`;
      expect(await resolver.resolve(url, 3, 5, root, budget)).toBeNull();
    }
    expect(readFile.mock.calls.filter(([path]) => path.endsWith('.js')).length).toBe(3);
    expect(budget.exceeded).toBe(true);
  });

  it('skips .hot-update.js and node_modules during the scan', async () => {
    const chunks = join(root, '.next/dev/static/chunks');
    write(join(chunks, 'app.hot-update.js'), multiModuleChunk(10));
    write(join(chunks, 'node_modules/x.js'), multiModuleChunk(10));
    expect(await createNextLocalSourceMapResolver().resolve(PLAN_URL, 3, 5, root)).toBeNull();
  });

  it('caches the located chunk (no rescan) and reloads after an mtime change (E-08)', async () => {
    const chunk = join(root, '.next/dev/static/chunks/app/page.js');
    write(chunk, multiModuleChunk(10));
    write(join(root, '.next/dev/static/chunks/app/other.js'), 'other();\n');
    const readFile = vi.fn(nodeFsDeps.readFile);
    const fs: NextEvalFs = { ...nodeFsDeps, readFile };
    const chunkReads = (): number =>
      readFile.mock.calls.filter(([path]) => path.endsWith('.js')).length;
    const resolver = createNextLocalSourceMapResolver({ fs });
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toMatchObject({ line: 10 });
    const reads = chunkReads();
    expect(reads).toBe(2);
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toMatchObject({ line: 10 });
    expect(chunkReads()).toBe(reads);

    write(chunk, multiModuleChunk(11));
    const later = new Date(Date.now() + 60_000);
    utimesSync(chunk, later, later);
    expect(await resolver.resolve(PLAN_URL, 3, 5, root)).toMatchObject({ line: 11 });
    expect(chunkReads()).toBe(reads + 1);
  });

  it('monorepo: finds apps/web/.next from the workspace root', async () => {
    const tree = createProjectTree();
    try {
      const source = join(tree.root, 'apps/web/src/app/page.tsx');
      write(
        join(tree.root, 'apps/web/.next/dev/server/app/page.js'),
        buildEvalChunk([evalModule(PAGE_RSC_URL, source, 3)]),
      );
      expect(
        await createNextLocalSourceMapResolver().resolve(
          `about://React/Server/${PAGE_RSC_URL}?4`,
          3,
          5,
          tree.root,
        ),
      ).toEqual({ source, line: 3, column: 3 });
    } finally {
      tree.remove();
    }
  });
});
