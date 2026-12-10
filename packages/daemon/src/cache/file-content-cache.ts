import type { FsDeps } from '../fs-deps.js';

// spec §6.3 · FR-02 — 파일 내용 + maskCode 결과 LRU 캐시(Single-flight coalescing).
// 키는 `${realpath}\0${mtimeMs}\0${size}\0${ino}` 로 atomic rename·동일 크기/시각 교체를 무효화한다.

export const FILE_CACHE_MAX_ENTRIES = 256;
export const FILE_CACHE_MAX_BYTES = 50 * 1024 * 1024;
export const FILE_CACHE_MAX_FILE_BYTES = 5 * 1024 * 1024;

export type FileScanResult =
  | { readonly kind: 'ok'; readonly raw: string; readonly masked: string }
  | { readonly kind: 'unreadable'; readonly reason: 'file-too-large' }
  | { readonly kind: 'disqualified'; readonly reason: 'file-not-found' };

export type FileContentFs = Pick<FsDeps, 'stat' | 'realpath' | 'readFile'>;

export type FileContentCacheOptions = {
  readonly fs: FileContentFs;
  /** 순환 import 회피를 위해 maskCode 를 주입받는다. */
  readonly mask: (content: string) => string;
  readonly maxEntries?: number;
  readonly maxBytes?: number;
  readonly maxFileBytes?: number;
};

export type FileContentCacheStats = {
  readonly entries: number;
  readonly bytes: number;
  readonly inFlight: number;
};

export type FileContentCache = {
  /** 캐시 키(realpath+mtimeMs+size+ino). 파일 미존재·stat 실패면 null. */
  keyOf(path: string): Promise<string | null>;
  /** keyOf 와 같되 get 에 재사용할 키 정보를 반환한다(realpath·stat 중복 호출 회피). */
  keyInfoOf(path: string): Promise<FileKeyInfo | null>;
  /** info 를 주면 그 키 정보를 재사용하고, 없으면 path 를 다시 realpath·stat 한다. */
  get(path: string, info?: FileKeyInfo | null): Promise<FileScanResult>;
  stats(): FileContentCacheStats;
  clear(): void;
};

type CacheEntry = { readonly result: FileScanResult; readonly bytes: number };

export type FileKeyInfo = {
  readonly key: string;
  readonly realPath: string;
  readonly size: number;
};

const utf8Bytes = (value: string): number => Buffer.byteLength(value, 'utf8');

const resultBytes = (result: FileScanResult): number =>
  result.kind === 'ok' ? utf8Bytes(result.raw) + utf8Bytes(result.masked) : 0;

export const buildFileContentKey = (input: {
  readonly realPath: string;
  readonly mtimeMs: number;
  readonly size: number;
  readonly ino: number;
}): string => `${input.realPath}\0${input.mtimeMs}\0${input.size}\0${input.ino}`;

export const createFileContentCache = (options: FileContentCacheOptions): FileContentCache => {
  const maxEntries = options.maxEntries ?? FILE_CACHE_MAX_ENTRIES;
  const maxBytes = options.maxBytes ?? FILE_CACHE_MAX_BYTES;
  const maxFileBytes = options.maxFileBytes ?? FILE_CACHE_MAX_FILE_BYTES;
  const entries = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<FileScanResult>>();
  let bytes = 0;

  const keyInfoOf = async (path: string): Promise<FileKeyInfo | null> => {
    try {
      const realPath = await options.fs.realpath(path);
      const stat = await options.fs.stat(realPath);
      return {
        key: buildFileContentKey({
          realPath,
          mtimeMs: stat.mtimeMs,
          size: stat.size,
          ino: stat.ino,
        }),
        realPath,
        size: stat.size,
      };
    } catch {
      return null;
    }
  };

  const evict = (): void => {
    while ((entries.size > maxEntries || bytes > maxBytes) && entries.size > 0) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) {
        return;
      }
      const entry = entries.get(oldest);
      entries.delete(oldest);
      bytes -= entry?.bytes ?? 0;
    }
  };

  const store = (key: string, result: FileScanResult): FileScanResult => {
    const size = resultBytes(result);
    entries.set(key, { result, bytes: size });
    bytes += size;
    evict();
    return result;
  };

  const load = async (info: FileKeyInfo): Promise<FileScanResult> => {
    if (info.size > maxFileBytes) {
      // spec §7 — 5MiB 초과는 읽지 않고 즉시 반환하며 캐시(엔트리/바이트)에 적재하지 않는다.
      return { kind: 'unreadable', reason: 'file-too-large' };
    }
    let raw: string;
    try {
      raw = await options.fs.readFile(info.realPath, 'utf8');
    } catch {
      // 읽기 실패는 캐시 미적재(후속 요청이 재시도할 수 있어야 한다).
      return { kind: 'disqualified', reason: 'file-not-found' };
    }
    const masked = options.mask(raw);
    return store(info.key, { kind: 'ok', raw, masked });
  };

  return {
    async keyOf(path) {
      return (await keyInfoOf(path))?.key ?? null;
    },

    keyInfoOf,

    async get(path, known) {
      const info = known ?? (await keyInfoOf(path));
      if (info === null) {
        return { kind: 'disqualified', reason: 'file-not-found' };
      }
      const cached = entries.get(info.key);
      if (cached !== undefined) {
        // LRU: hit 시 삭제 후 재삽입으로 최근 사용 표시
        entries.delete(info.key);
        entries.set(info.key, cached);
        return cached.result;
      }
      const pending = inFlight.get(info.key);
      if (pending !== undefined) {
        return pending;
      }
      const loading = load(info).finally(() => {
        inFlight.delete(info.key);
      });
      inFlight.set(info.key, loading);
      return loading;
    },

    stats() {
      return { entries: entries.size, bytes, inFlight: inFlight.size };
    },

    clear() {
      entries.clear();
      inFlight.clear();
      bytes = 0;
    },
  };
};
