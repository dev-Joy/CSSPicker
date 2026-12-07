import type { SourceAnchorVerification } from '@csspicker/shared';

// spec §6.3 · FR-03 — 앵커 검증 결과 LRU 캐시.
// 키는 `${realpath}\0${mtimeMs}\0${size}\0${ino}\0${locationKey}` 이며 파일 메타 변경 시 자연 무효화된다.

export const ANCHOR_CACHE_MAX_ENTRIES = 1_024;

export type AnchorLocationKeyInput = {
  readonly line: number;
  readonly column: number;
  readonly componentName?: string;
  readonly sourceTag?: string;
  /** 앵커 판정은 지문에도 의존하므로 키에 직렬화해 포함한다. */
  readonly fingerprint?: unknown;
};

/** `line:column:componentName:sourceTag:fingerprint` — 검증 입력 결정 요소 직렬화. */
export const buildAnchorLocationKey = (input: AnchorLocationKeyInput): string =>
  [
    String(input.line),
    String(input.column),
    input.componentName ?? '',
    input.sourceTag ?? '',
    input.fingerprint === undefined ? '' : JSON.stringify(input.fingerprint),
  ].join(':');

export type AnchorCacheKeyInput = {
  /** 후보 파일의 파일 내용 캐시 키(정렬해 순서 무관하게 만든다). */
  readonly candidateKeys: readonly string[];
  readonly locationKey: string;
  readonly projectRoot?: string;
  readonly rootSource: string;
  readonly reason?: string;
};

export const buildAnchorCacheKey = (input: AnchorCacheKeyInput): string =>
  [
    [...input.candidateKeys].sort().join('\0'),
    input.locationKey,
    input.projectRoot ?? '',
    input.rootSource,
    input.reason ?? '',
  ].join('\0');

export type AnchorResultCacheStats = {
  readonly entries: number;
  readonly hits: number;
  readonly misses: number;
};

export type AnchorResultCache = {
  get(key: string): SourceAnchorVerification | undefined;
  set(key: string, value: SourceAnchorVerification): void;
  stats(): AnchorResultCacheStats;
  clear(): void;
};

export type AnchorResultCacheOptions = {
  readonly maxEntries?: number;
};

export const createAnchorResultCache = (
  options: AnchorResultCacheOptions = {},
): AnchorResultCache => {
  const maxEntries = options.maxEntries ?? ANCHOR_CACHE_MAX_ENTRIES;
  const entries = new Map<string, SourceAnchorVerification>();
  let hits = 0;
  let misses = 0;

  return {
    get(key) {
      const value = entries.get(key);
      if (value === undefined) {
        misses += 1;
        return undefined;
      }
      hits += 1;
      // LRU: hit 시 삭제 후 재삽입
      entries.delete(key);
      entries.set(key, value);
      return value;
    },

    set(key, value) {
      entries.delete(key);
      entries.set(key, value);
      while (entries.size > maxEntries) {
        const oldest = entries.keys().next().value;
        if (oldest === undefined) {
          return;
        }
        entries.delete(oldest);
      }
    },

    stats() {
      return { entries: entries.size, hits, misses };
    },

    clear() {
      entries.clear();
      hits = 0;
      misses = 0;
    },
  };
};
