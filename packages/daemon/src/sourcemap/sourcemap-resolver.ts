import { TraceMap, originalPositionFor, type SourceMapInput } from '@jridgewell/trace-mapping';
import { OS_QUERY_TIMEOUT_MS, isLoopbackHost } from '@csspicker/shared';

// spec FR-10 · E-02 · NFR-05 — 번들 좌표 → 원본 file:line:column 역매핑.
// 루프백(127.0.0.1/localhost/::1) http(s) 번들·맵만 조회하고, 모든 실패는 null(크래시 금지).

export type FetchFn = (
  input: string,
  init?: { readonly signal?: AbortSignal; readonly redirect?: 'follow' | 'error' | 'manual' },
) => Promise<Response>;

export type ResolvedSourcePosition = {
  /** 맵의 원본 source(번들러 형식 그대로 — `webpack://...`·절대경로·dev 서버 URL). 정규화는 호출자 몫. */
  readonly source: string;
  /** 1-based */
  readonly line: number;
  /** 1-based */
  readonly column: number;
};

export type SourceMapResolver = {
  /** line·column 은 1-based 번들 좌표. */
  resolve(rawUrl: string, line: number, column: number): Promise<ResolvedSourcePosition | null>;
  /** 번들 맵의 원본 source 목록(§6.6.6-2 definitionLocation 후보 탐색). 실패 시 null. */
  listSources?(rawUrl: string): Promise<readonly string[] | null>;
};

export type SourceMapResolverOptions = {
  readonly fetchFn?: FetchFn;
  readonly timeoutMs?: number;
  readonly now?: () => number;
  /** 성공 캐시 TTL(dev 서버 재빌드 반영). */
  readonly successTtlMs?: number;
  /** 실패 캐시 TTL(짧게). */
  readonly failureTtlMs?: number;
  readonly maxEntries?: number;
};

const SOURCE_MAPPING_URL = /\/[/*][#@]\s*sourceMappingURL=([^\s'"*]+)/g;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const WINDOWS_DRIVE = /^[A-Za-z]:[\\/]/;
const MAX_TEXT_BYTES = 50 * 1024 * 1024;

/** 루프백 http(s) URL 이면 URL, 아니면 null. */
export const parseLoopbackUrl = (value: string): URL | null => {
  try {
    const url = new URL(value);
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !isLoopbackHost(url.hostname)) {
      return null;
    }
    url.hash = '';
    return url;
  } catch {
    return null;
  }
};

/** 번들 본문의 마지막 sourceMappingURL 주석 값. */
export const findSourceMappingUrl = (code: string): string | null => {
  let last: string | null = null;
  for (const match of code.matchAll(SOURCE_MAPPING_URL)) {
    last = match[1] ?? last;
  }
  return last;
};

/** `data:` URL → JSON 텍스트(base64 또는 percent-encoding). 실패 시 null. */
export const decodeDataUrl = (dataUrl: string): string | null => {
  const comma = dataUrl.indexOf(',');
  if (!dataUrl.startsWith('data:') || comma < 0) {
    return null;
  }
  const meta = dataUrl.slice('data:'.length, comma);
  const payload = dataUrl.slice(comma + 1);
  try {
    return meta.split(';').includes('base64')
      ? Buffer.from(payload, 'base64').toString('utf8')
      : decodeURIComponent(payload);
  } catch {
    return null;
  }
};

/**
 * 맵의 원본 source 를 사용 가능한 형태로 만든다.
 * 스킴(`webpack://`·`file://`·`http://`)·절대경로·`[project]/` 는 그대로, 그 외 상대 source 는 맵 URL 기준 URL 로 해석한다.
 */
export const resolveMapSource = (source: string, mapUrl: string): string => {
  if (
    SCHEME.test(source) ||
    source.startsWith('/') ||
    WINDOWS_DRIVE.test(source) ||
    source.startsWith('[project]/')
  ) {
    return source;
  }
  try {
    return new URL(source, mapUrl).href;
  } catch {
    return source;
  }
};

type CacheEntry = {
  readonly promise: Promise<LoadedMap | null>;
  expiresAt: number;
};

type LoadedMap = { readonly map: TraceMap; readonly mapUrl: string };

export const createSourceMapResolver = (
  options: SourceMapResolverOptions = {},
): SourceMapResolver => {
  const fetchFn: FetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  const timeoutMs = options.timeoutMs ?? OS_QUERY_TIMEOUT_MS;
  const now = options.now ?? Date.now;
  const successTtlMs = options.successTtlMs ?? 60_000;
  const failureTtlMs = options.failureTtlMs ?? 5_000;
  const maxEntries = options.maxEntries ?? 200;
  const cache = new Map<string, CacheEntry>();

  const fetchText = async (url: URL): Promise<string | null> => {
    // 리다이렉트는 따라가지 않는다(루프백 → 비루프백 우회 차단, FR-10)
    const response = await fetchFn(url.href, {
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    const length = Number(response.headers.get('content-length') ?? '0');
    if (length > MAX_TEXT_BYTES) {
      await response.body?.cancel();
      return null;
    }
    const text = await response.text();
    return text.length > MAX_TEXT_BYTES ? null : text;
  };

  const load = async (bundleUrl: URL): Promise<LoadedMap | null> => {
    try {
      const code = await fetchText(bundleUrl);
      const reference = code === null ? null : findSourceMappingUrl(code);
      if (reference === null) {
        return null;
      }
      let json: string | null;
      let mapUrl: string;
      if (reference.startsWith('data:')) {
        json = decodeDataUrl(reference);
        mapUrl = bundleUrl.href;
      } else {
        // 외부 맵도 루프백만 허용
        const external = parseLoopbackUrl(new URL(reference, bundleUrl).href);
        if (external === null) {
          return null;
        }
        json = await fetchText(external);
        mapUrl = external.href;
      }
      if (json === null) {
        return null;
      }
      const map = new TraceMap(JSON.parse(json) as SourceMapInput);
      return { map, mapUrl };
    } catch {
      return null;
    }
  };

  const getMap = (bundleUrl: URL): Promise<LoadedMap | null> => {
    const key = bundleUrl.href;
    const cached = cache.get(key);
    if (cached !== undefined && cached.expiresAt > now()) {
      return cached.promise;
    }
    cache.delete(key);
    if (cache.size >= maxEntries) {
      const oldest = cache.keys().next();
      if (oldest.done !== true) {
        cache.delete(oldest.value);
      }
    }
    const entry: CacheEntry = {
      promise: load(bundleUrl),
      // 로딩 중 중복 요청 방지용 임시 만료(타임아웃 2회분)
      expiresAt: now() + timeoutMs * 2,
    };
    cache.set(key, entry);
    void entry.promise.then((loaded) => {
      entry.expiresAt = now() + (loaded === null ? failureTtlMs : successTtlMs);
    });
    return entry.promise;
  };

  return {
    async resolve(rawUrl, line, column) {
      const bundleUrl = parseLoopbackUrl(rawUrl);
      if (
        bundleUrl === null ||
        !Number.isInteger(line) ||
        line < 1 ||
        !Number.isInteger(column) ||
        column < 1
      ) {
        return null;
      }
      const loaded = await getMap(bundleUrl);
      if (loaded === null) {
        return null;
      }
      try {
        const position = originalPositionFor(loaded.map, { line, column: column - 1 });
        if (position.source === null || position.line === null) {
          return null;
        }
        return {
          source: resolveMapSource(position.source, loaded.mapUrl),
          line: position.line,
          column: (position.column ?? 0) + 1,
        };
      } catch {
        return null;
      }
    },
    async listSources(rawUrl) {
      const bundleUrl = parseLoopbackUrl(rawUrl);
      if (bundleUrl === null) {
        return null;
      }
      const loaded = await getMap(bundleUrl);
      if (loaded === null) {
        return null;
      }
      try {
        return loaded.map.sources
          .filter((source): source is string => typeof source === 'string')
          .map((source) => resolveMapSource(source, loaded.mapUrl));
      } catch {
        return null;
      }
    },
  };
};
