import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildSourceMap,
  inlineSourceMapComment,
  startSourceMapServer,
  type SourceMapServer,
} from '../testing/sourcemap-server.js';
import {
  createSourceMapResolver,
  decodeDataUrl,
  findSourceMappingUrl,
  resolveMapSource,
} from './sourcemap-resolver.js';

const bundle = (comment: string): string => `${'\n'.repeat(9)}    render();\n${comment}\n`;

describe('createSourceMapResolver (FR-10 · AC-06)', () => {
  let server: SourceMapServer;
  beforeEach(async () => {
    server = await startSourceMapServer();
  });
  afterEach(() => server.close());

  it('Vite: /@fs/ bundle with an inline map (relative source resolved against the bundle URL)', async () => {
    const map = buildSourceMap([
      {
        source: 'App.tsx',
        generatedLine: 10,
        generatedColumn: 4,
        originalLine: 42,
        originalColumn: 6,
      },
    ]);
    server.set('/@fs/Users/dev/app/src/App.tsx', { body: bundle(inlineSourceMapComment(map)) });
    const resolver = createSourceMapResolver();
    const url = `${server.origin.replace('127.0.0.1', 'localhost')}/@fs/Users/dev/app/src/App.tsx?t=1733240000`;
    expect(await resolver.resolve(url, 10, 5)).toEqual({
      source: `${server.origin.replace('127.0.0.1', 'localhost')}/@fs/Users/dev/app/src/App.tsx`,
      line: 42,
      column: 7,
    });
  });

  it('Vite: dev server URL with absolute-path sources keeps the absolute path', async () => {
    const map = buildSourceMap([
      {
        source: '/Users/dev/app/src/components/Card.tsx',
        generatedLine: 10,
        generatedColumn: 0,
        originalLine: 3,
        originalColumn: 0,
      },
    ]);
    server.set('/src/components/Card.tsx', { body: bundle(inlineSourceMapComment(map)) });
    const resolver = createSourceMapResolver();
    expect(await resolver.resolve(`${server.origin}/src/components/Card.tsx`, 10, 1)).toEqual({
      source: '/Users/dev/app/src/components/Card.tsx',
      line: 3,
      column: 1,
    });
  });

  it('Next: /_next/static chunk with an external .map and webpack://_N_E/./ sources', async () => {
    const map = buildSourceMap([
      {
        source: 'webpack://_N_E/./src/components/Button.tsx',
        generatedLine: 10,
        generatedColumn: 4,
        originalLine: 12,
        originalColumn: 2,
      },
      {
        source: 'webpack-internal:///(app-pages-browser)/./src/app/page.tsx',
        generatedLine: 11,
        generatedColumn: 0,
        originalLine: 5,
        originalColumn: 0,
      },
    ]);
    server.set('/_next/static/chunks/app/page.js', {
      body: `${bundle('//# sourceMappingURL=page.js.map')}x();\n`,
    });
    server.set('/_next/static/chunks/app/page.js.map', { body: map });
    const resolver = createSourceMapResolver();
    const url = `${server.origin}/_next/static/chunks/app/page.js`;
    const first = await resolver.resolve(url, 10, 5);
    expect(first?.source).toMatch(/^webpack:\/\/_N_E\/(?:\.\/)?src\/components\/Button\.tsx$/);
    expect(first).toMatchObject({ line: 12, column: 3 });
    const second = await resolver.resolve(url, 11, 1);
    expect(second?.source).toMatch(
      /^webpack-internal:\/\/\/\(app-pages-browser\)\/(?:\.\/)?src\/app\/page\.tsx$/,
    );
    // URL 캐시: 번들·맵은 1회씩만 조회
    expect(server.requests.filter((r) => r.startsWith('/_next/'))).toEqual([
      '/_next/static/chunks/app/page.js',
      '/_next/static/chunks/app/page.js.map',
    ]);
  });

  it('Turbopack: external index map (sections) maps a line inside the second section', async () => {
    const first = buildSourceMap(
      [
        {
          source: 'app/layout.tsx',
          generatedLine: 3,
          generatedColumn: 0,
          originalLine: 1,
          originalColumn: 0,
        },
      ],
      'chunk-a.js',
    );
    const second = buildSourceMap(
      [
        {
          source: 'app/widget.tsx',
          generatedLine: 6,
          generatedColumn: 2,
          originalLine: 16,
          originalColumn: 2,
        },
      ],
      'chunk-b.js',
    );
    const indexMap = JSON.stringify({
      version: 3,
      file: 'index.js',
      sections: [
        { offset: { line: 0, column: 0 }, map: JSON.parse(first) },
        { offset: { line: 10, column: 0 }, map: JSON.parse(second) },
      ],
    });
    server.set('/_next/static/chunks/index.js', { body: bundle(inlineSourceMapComment(indexMap)) });
    const resolver = createSourceMapResolver();
    const url = `${server.origin}/_next/static/chunks/index.js`;
    expect(await resolver.resolve(url, 16, 3)).toEqual({
      source: `${server.origin}/_next/static/chunks/app/widget.tsx`,
      line: 16,
      column: 3,
    });
  });

  it('decodes a webpack eval inline map with a trailing escape after the base64 payload', async () => {
    const map = buildSourceMap([
      {
        source: 'src/widget.tsx',
        generatedLine: 10,
        generatedColumn: 4,
        originalLine: 14,
        originalColumn: 2,
      },
    ]);
    const encoded = Buffer.from(map, 'utf8').toString('base64');
    server.set('/eval.js', {
      body: `${'\n'.repeat(9)}x();\n//# sourceMappingURL=data:application/json;base64,${encoded}\\n!!\n`,
    });
    const resolver = createSourceMapResolver();
    expect(await resolver.resolve(`${server.origin}/eval.js`, 10, 5)).toEqual({
      source: `${server.origin}/src/widget.tsx`,
      line: 14,
      column: 3,
    });
  });

  it('returns null without crashing when the base64 payload has no valid segment', async () => {
    server.set('/broken.js', {
      body: bundle('//# sourceMappingURL=data:application/json;base64,\\n!!'),
    });
    const resolver = createSourceMapResolver();
    expect(await resolver.resolve(`${server.origin}/broken.js`, 10, 1)).toBeNull();
    expect(decodeDataUrl('data:application/json;base64,\\n!!')).toBeNull();
  });

  it('returns null when the .map is missing (404) and caches the failure briefly', async () => {
    let clock = 0;
    server.set('/_next/static/chunks/a.js', { body: bundle('//# sourceMappingURL=a.js.map') });
    const resolver = createSourceMapResolver({ now: () => clock, failureTtlMs: 1_000 });
    const url = `${server.origin}/_next/static/chunks/a.js`;
    expect(await resolver.resolve(url, 10, 1)).toBeNull();
    expect(await resolver.resolve(url, 10, 1)).toBeNull();
    expect(server.requests.filter((r) => r === '/_next/static/chunks/a.js')).toHaveLength(1);
    clock += 1_001;
    expect(await resolver.resolve(url, 10, 1)).toBeNull();
    expect(server.requests.filter((r) => r === '/_next/static/chunks/a.js')).toHaveLength(2);
  });

  it('returns null on fetch timeout', async () => {
    server.set('/slow.js', { body: bundle('//# sourceMappingURL=slow.js.map'), delayMs: 1_000 });
    const resolver = createSourceMapResolver({ timeoutMs: 50 });
    expect(await resolver.resolve(`${server.origin}/slow.js`, 10, 1)).toBeNull();
  });

  it('does not follow redirects for bundles (loopback → non-loopback or other path)', async () => {
    const map = buildSourceMap([
      { source: 'a.ts', generatedLine: 10, generatedColumn: 0, originalLine: 1, originalColumn: 0 },
    ]);
    server.set('/target.js', { body: bundle(inlineSourceMapComment(map)) });
    server.set('/to-local.js', { status: 302, body: '', headers: { location: '/target.js' } });
    server.set('/to-remote.js', {
      status: 302,
      body: '',
      headers: { location: 'http://example.invalid/target.js' },
    });
    const resolver = createSourceMapResolver();
    expect(await resolver.resolve(`${server.origin}/to-local.js`, 10, 1)).toBeNull();
    expect(await resolver.resolve(`${server.origin}/to-remote.js`, 10, 1)).toBeNull();
    expect(server.requests).toEqual(['/to-local.js', '/to-remote.js']);
  });

  it('does not follow redirects for external .map files', async () => {
    const map = buildSourceMap([
      { source: 'a.ts', generatedLine: 10, generatedColumn: 0, originalLine: 1, originalColumn: 0 },
    ]);
    server.set('/c.js', { body: bundle('//# sourceMappingURL=c.js.map') });
    server.set('/c.js.map', { status: 302, body: '', headers: { location: '/real.map' } });
    server.set('/real.map', { body: map });
    server.set('/d.js', { body: bundle('//# sourceMappingURL=d.js.map') });
    server.set('/d.js.map', {
      status: 301,
      body: '',
      headers: { location: 'http://example.invalid/d.js.map' },
    });
    const resolver = createSourceMapResolver();
    expect(await resolver.resolve(`${server.origin}/c.js`, 10, 1)).toBeNull();
    expect(await resolver.resolve(`${server.origin}/d.js`, 10, 1)).toBeNull();
    expect(server.requests).toEqual(['/c.js', '/c.js.map', '/d.js', '/d.js.map']);
  });

  it('passes redirect: error to the injected fetch', async () => {
    const inits: unknown[] = [];
    const resolver = createSourceMapResolver({
      fetchFn: async (_input, init) => {
        inits.push(init?.redirect);
        return new Response('none', { status: 404 });
      },
    });
    expect(await resolver.resolve('http://localhost:3000/a.js', 1, 1)).toBeNull();
    expect(inits).toEqual(['error']);
  });

  it('never fetches non-loopback bundles or external maps', async () => {
    const fetched: string[] = [];
    const resolver = createSourceMapResolver({
      fetchFn: async (input) => {
        fetched.push(input);
        return new Response(bundle('//# sourceMappingURL=https://cdn.example.com/a.js.map'));
      },
    });
    expect(await resolver.resolve('https://example.com/a.js', 10, 1)).toBeNull();
    expect(await resolver.resolve('http://192.168.0.10:3000/a.js', 10, 1)).toBeNull();
    expect(fetched).toEqual([]);
    expect(await resolver.resolve('http://localhost:3000/a.js', 10, 1)).toBeNull();
    expect(fetched).toEqual(['http://localhost:3000/a.js']);
  });

  it('lists the map sources resolved against the map URL (§6.6.6-2 definitionLocation candidates)', async () => {
    const map = buildSourceMap([
      {
        source: 'components/Button.tsx',
        generatedLine: 10,
        generatedColumn: 0,
        originalLine: 1,
        originalColumn: 0,
      },
      {
        source: 'components/Card.tsx',
        generatedLine: 11,
        generatedColumn: 0,
        originalLine: 1,
        originalColumn: 0,
      },
    ]);
    server.set('/@fs/Users/dev/app/src/App.tsx', { body: bundle(inlineSourceMapComment(map)) });
    const resolver = createSourceMapResolver();
    const bundleUrl = `${server.origin}/@fs/Users/dev/app/src/App.tsx`;
    expect(await resolver.listSources?.(bundleUrl)).toEqual([
      `${server.origin}/@fs/Users/dev/app/src/components/Button.tsx`,
      `${server.origin}/@fs/Users/dev/app/src/components/Card.tsx`,
    ]);
    expect(await resolver.listSources?.('https://example.com/app.js')).toBeNull();
    expect(await resolver.listSources?.(`${server.origin}/missing.js`)).toBeNull();
  });

  it('returns null for missing comment, corrupt map, unmapped position and bad coordinates', async () => {
    server.set('/plain.js', { body: 'console.log(1);\n' });
    server.set('/corrupt.js', {
      body: bundle('//# sourceMappingURL=data:application/json;base64,e30K!!'),
    });
    const map = buildSourceMap([
      {
        source: 'a.ts',
        generatedLine: 10,
        generatedColumn: 10,
        originalLine: 1,
        originalColumn: 0,
      },
    ]);
    server.set('/sparse.js', { body: bundle(inlineSourceMapComment(map)) });
    const resolver = createSourceMapResolver();
    expect(await resolver.resolve(`${server.origin}/plain.js`, 1, 1)).toBeNull();
    expect(await resolver.resolve(`${server.origin}/corrupt.js`, 10, 1)).toBeNull();
    expect(await resolver.resolve(`${server.origin}/sparse.js`, 2, 1)).toBeNull();
    expect(await resolver.resolve(`${server.origin}/sparse.js`, 0, 1)).toBeNull();
    expect(await resolver.resolve('not a url', 1, 1)).toBeNull();
  });
});

describe('helpers', () => {
  it('finds the last sourceMappingURL', () => {
    expect(
      findSourceMappingUrl('a\n//# sourceMappingURL=one.map\nb\n//# sourceMappingURL=two.map\n'),
    ).toBe('two.map');
    expect(findSourceMappingUrl('/*# sourceMappingURL=x.css.map */')).toBe('x.css.map');
    expect(findSourceMappingUrl('none')).toBeNull();
  });

  it('decodes base64 and percent-encoded data URLs', () => {
    expect(decodeDataUrl(`data:application/json;charset=utf-8;base64,${btoa('{"a":1}')}`)).toBe(
      '{"a":1}',
    );
    expect(decodeDataUrl('data:application/json,%7B%7D')).toBe('{}');
    expect(decodeDataUrl('nope')).toBeNull();
  });

  it('resolves relative map sources against the map URL only', () => {
    const mapUrl = 'http://localhost:5173/src/a.js.map';
    expect(resolveMapSource('../lib/b.ts', mapUrl)).toBe('http://localhost:5173/lib/b.ts');
    expect(resolveMapSource('webpack://_N_E/./x.ts', mapUrl)).toBe('webpack://_N_E/./x.ts');
    expect(resolveMapSource('/abs/x.ts', mapUrl)).toBe('/abs/x.ts');
    expect(resolveMapSource('C:\\x.ts', mapUrl)).toBe('C:\\x.ts');
    expect(resolveMapSource('[project]/apps/web/x.ts', mapUrl)).toBe('[project]/apps/web/x.ts');
  });
});
