import { describe, expect, it } from 'vitest';
import type { AsyncFsDeps, FsStatsLike } from '../fs-deps.js';
import {
  FILE_CACHE_MAX_BYTES,
  FILE_CACHE_MAX_ENTRIES,
  createFileContentCache,
} from './file-content-cache.js';

type FakeFile = { content: string; mtimeMs: number; ino: number };

type FakeFs = {
  readonly deps: AsyncFsDeps;
  readonly files: Map<string, FakeFile>;
  reads(): number;
};

const createFakeFs = (initial: Record<string, FakeFile> = {}): FakeFs => {
  const files = new Map(Object.entries(initial));
  let reads = 0;
  const statsOf = (file: FakeFile): FsStatsLike => ({
    size: Buffer.byteLength(file.content, 'utf8'),
    mode: 0,
    mtimeMs: file.mtimeMs,
    ino: file.ino,
    isFile: () => true,
    isDirectory: () => false,
  });
  const missing = (path: string): Error =>
    Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' });
  const deps: AsyncFsDeps = {
    exists: async (path) => files.has(path),
    realpath: async (path) => {
      if (!files.has(path)) {
        throw missing(path);
      }
      return path;
    },
    stat: async (path) => {
      const file = files.get(path);
      if (file === undefined) {
        throw missing(path);
      }
      return statsOf(file);
    },
    readFile: async (path) => {
      const file = files.get(path);
      if (file === undefined) {
        throw missing(path);
      }
      reads += 1;
      return file.content;
    },
    readdir: async () => [...files.keys()],
    readlink: async (path) => {
      if (!files.has(path)) {
        throw missing(path);
      }
      return path;
    },
  };
  return { deps, files, reads: () => reads };
};

describe('createFileContentCache (FR-02 · AC-02)', () => {
  it('coalesces 10 concurrent reads of the same file into one readFile + mask call', async () => {
    const fake = createFakeFs({
      '/p/a.ts': { content: 'const a = 1;', mtimeMs: 1, ino: 7 },
    });
    let masks = 0;
    const cache = createFileContentCache({
      fs: fake.deps,
      mask: (content) => {
        masks += 1;
        return content.toUpperCase();
      },
    });
    const results = await Promise.all(Array.from({ length: 10 }, () => cache.get('/p/a.ts')));
    expect(fake.reads()).toBe(1);
    expect(masks).toBe(1);
    for (const result of results) {
      expect(result).toEqual({ kind: 'ok', raw: 'const a = 1;', masked: 'CONST A = 1;' });
    }
    expect(cache.stats()).toEqual({ entries: 1, bytes: 24, inFlight: 0 });
  });

  it('serves a cached hit without reading again', async () => {
    const fake = createFakeFs({ '/p/a.ts': { content: 'hello', mtimeMs: 1, ino: 7 } });
    const cache = createFileContentCache({ fs: fake.deps, mask: (content) => content });
    expect((await cache.get('/p/a.ts')).kind).toBe('ok');
    expect((await cache.get('/p/a.ts')).kind).toBe('ok');
    expect(fake.reads()).toBe(1);
  });

  it('invalidates when ino, mtimeMs or size changes (atomic rename / same-time replace)', async () => {
    const fake = createFakeFs({ '/p/a.ts': { content: 'one', mtimeMs: 100, ino: 1 } });
    const cache = createFileContentCache({ fs: fake.deps, mask: (content) => content });
    expect(await cache.get('/p/a.ts')).toEqual({ kind: 'ok', raw: 'one', masked: 'one' });
    expect(fake.reads()).toBe(1);

    await cache.get('/p/a.ts');
    expect(fake.reads()).toBe(1);

    fake.files.set('/p/a.ts', { content: 'one', mtimeMs: 100, ino: 2 });
    await cache.get('/p/a.ts');
    expect(fake.reads()).toBe(2);

    fake.files.set('/p/a.ts', { content: 'one', mtimeMs: 200, ino: 2 });
    await cache.get('/p/a.ts');
    expect(fake.reads()).toBe(3);

    fake.files.set('/p/a.ts', { content: 'one!', mtimeMs: 200, ino: 2 });
    await cache.get('/p/a.ts');
    expect(fake.reads()).toBe(4);
  });

  it('evicts LRU entries when the total byte cap is exceeded', async () => {
    const fake = createFakeFs({
      '/p/a.ts': { content: 'aaaaaaaaaa', mtimeMs: 1, ino: 1 },
      '/p/b.ts': { content: 'bbbbbbbbbb', mtimeMs: 1, ino: 2 },
      '/p/c.ts': { content: 'cccccccccc', mtimeMs: 1, ino: 3 },
    });
    const cache = createFileContentCache({
      fs: fake.deps,
      mask: (content) => content,
      // raw+masked = 20 bytes/entry
      maxBytes: 45,
    });
    await cache.get('/p/a.ts');
    await cache.get('/p/b.ts');
    // a 를 다시 읽어 최근 사용으로 승격
    await cache.get('/p/a.ts');
    expect(fake.reads()).toBe(2);
    await cache.get('/p/c.ts');
    // b(LRU) 축출 → 이후 b 재조회 시 재읽기
    expect(cache.stats().entries).toBe(2);
    await cache.get('/p/b.ts');
    expect(fake.reads()).toBe(4);
  });

  it('does not read or cache files larger than 5MiB (spec §7)', async () => {
    const big = 'x'.repeat(5 * 1024 * 1024 + 1);
    const fake = createFakeFs({
      '/p/big.ts': { content: big, mtimeMs: 1, ino: 1 },
      '/p/small.ts': { content: 'ok', mtimeMs: 1, ino: 2 },
    });
    const cache = createFileContentCache({ fs: fake.deps, mask: (content) => content });
    expect(await cache.get('/p/big.ts')).toEqual({
      kind: 'unreadable',
      reason: 'file-too-large',
    });
    expect(await cache.get('/p/big.ts')).toEqual({
      kind: 'unreadable',
      reason: 'file-too-large',
    });
    expect(fake.reads()).toBe(0);
    // too-large 판정은 캐시에 적재되지 않아 엔트리/바이트 상한을 잠식하지 않는다.
    expect(cache.stats()).toEqual({ entries: 0, bytes: 0, inFlight: 0 });
    expect(await cache.get('/p/small.ts')).toEqual({ kind: 'ok', raw: 'ok', masked: 'ok' });
    expect(cache.stats()).toEqual({ entries: 1, bytes: 4, inFlight: 0 });
  });

  it('reports file-not-found without caching when stat/read fails', async () => {
    const fake = createFakeFs();
    const cache = createFileContentCache({ fs: fake.deps, mask: (content) => content });
    expect(await cache.get('/p/missing.ts')).toEqual({
      kind: 'disqualified',
      reason: 'file-not-found',
    });
    expect(cache.stats().entries).toBe(0);
    expect(await cache.keyOf('/p/missing.ts')).toBeNull();
  });

  it('clears the in-flight entry after a rejected mask so later calls retry', async () => {
    const fake = createFakeFs({ '/p/a.ts': { content: 'boom', mtimeMs: 1, ino: 1 } });
    let attempt = 0;
    const cache = createFileContentCache({
      fs: fake.deps,
      mask: (content) => {
        attempt += 1;
        if (attempt === 1) {
          throw new Error('mask failed');
        }
        return content;
      },
    });
    await expect(cache.get('/p/a.ts')).rejects.toThrow('mask failed');
    expect(cache.stats().inFlight).toBe(0);
    expect(await cache.get('/p/a.ts')).toEqual({ kind: 'ok', raw: 'boom', masked: 'boom' });
    expect(fake.reads()).toBe(2);
  });

  it('pins the default cache caps (256 entries / 50MiB)', () => {
    expect(FILE_CACHE_MAX_ENTRIES).toBe(256);
    expect(FILE_CACHE_MAX_BYTES).toBe(50 * 1024 * 1024);
  });
});
