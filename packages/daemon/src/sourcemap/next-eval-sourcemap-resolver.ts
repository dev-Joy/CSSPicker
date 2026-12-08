import { dirname, isAbsolute, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { originalPositionFor, type TraceMap } from '@jridgewell/trace-mapping';
import { nodeFsDeps, type FsDeps, type FsStatsLike } from '../fs-deps.js';
import { normalizeBundlerPath } from '../path/bundler-path-normalizer.js';
import { asRealPath, isWithinRoot, readWorkspacePackageDirs } from '../path/path-candidates.js';
import {
  MAX_TEXT_BYTES,
  decodeDataUrl,
  findSourceMappingUrl,
  parseSourceMapJson,
  type ResolvedSourcePosition,
} from './sourcemap-resolver.js';

// INT-20261206-190005 FR-01·FR-04·FR-05 — Next dev 로컬 `.next` 소스맵 역매핑.
// - Webpack: `webpack-internal:///(<ns>)/./<path>` → `.next/dev`(Next 16) → `.next`(Next 15) 청크에서
//   `//# sourceURL=<target>` 과 같은 eval 블록의 인라인 `data:` 맵.
// - Turbopack RSC: `about://React/Server/file:///<app>/.next/.../*.js` → 해당 청크의 인라인/외부 맵.
// 보안(NFR-01): 모든 디렉터리·청크·외부 맵은 realpath + isWithinRoot 로 projectRoot·`.next` 내부만 허용.
// 모든 실패는 null(크래시 금지).

export type NextEvalFs = Pick<FsDeps, 'exists' | 'realpath' | 'stat' | 'readdir' | 'readFile'>;

export type NextLocalSourceMapResolver = {
  /**
   * `webpack-internal://...` 또는 `about://React/Server/...` 원시 URL 의 변환 좌표(1-based line, column)를
   * projectRoot/.next(.next/dev) 로컬 소스맵으로 역매핑한다. 보안 경계 위반·맵 미발견·좌표 미매핑 시 null.
   * `budget` 을 주면 같은 객체를 넘긴 resolve 호출들이 스캔 예산을 공유한다(요청 1건 단위 상한).
   */
  resolve(
    rawUrl: string,
    line: number,
    column: number,
    projectRoot: string,
    budget?: NextScanBudget,
  ): Promise<ResolvedSourcePosition | null>;
};

/** 스캔 예산(파일·바이트·디렉터리 엔트리). 생략 시 resolve 1회마다 새 예산. */
export type NextScanBudget = { files: number; bytes: number; entries: number; exceeded: boolean };

export const createNextScanBudget = (): NextScanBudget => ({
  files: 0,
  bytes: 0,
  entries: 0,
  exceeded: false,
});

export type NextLocalSourceMapResolverOptions = {
  readonly fs?: NextEvalFs;
  readonly now?: () => number;
  /** 기본 60_000 */
  readonly successTtlMs?: number;
  /** 기본 5_000 */
  readonly failureTtlMs?: number;
  /** 기본 200 */
  readonly maxEntries?: number;
  /** 예산 단위(기본 resolve 1회, budget 전달 시 요청 단위) 스캔 파일 수 상한(기본 200). */
  readonly maxScanFiles?: number;
  /** 예산 단위(기본 resolve 1회, budget 전달 시 요청 단위) 누적 읽기 바이트 상한(기본 100MB). */
  readonly maxScanBytes?: number;
  /** 예산 단위(기본 resolve 1회, budget 전달 시 요청 단위) 디렉터리 방문·엔트리 처리 수 상한(기본 5000). */
  readonly maxScanEntries?: number;
};

export const DEFAULT_MAX_SCAN_FILES = 200;
export const DEFAULT_MAX_SCAN_BYTES = 100 * 1024 * 1024;
export const DEFAULT_MAX_SCAN_ENTRIES = 5_000;
/** `static/chunks`·`server` 하위 재귀 깊이 상한. */
export const MAX_SCAN_DEPTH = 8;

export type NextFrame =
  | { readonly kind: 'webpack'; readonly target: string; readonly namespace: string | null }
  | { readonly kind: 'file'; readonly path: string };

const SERVER_FRAME_WRAPPER = /^(?:(?:about|rsc):\/\/React\/Server\/)+/;
const WEBPACK_INTERNAL_FRAME = /^webpack-internal:\/\/\/(?:\(([^)]+)\)\/)?\S+$/;
const FILE_URL = /^file:\/\//i;
const EVAL_SOURCE_MAPPING_URL = /\/\/# sourceMappingURL=(data:[^\s'"\\*]+)/g;
/** 다른 모듈의 sourceURL — Next 가 React Refresh 래퍼에 붙이는 `//# sourceURL=[module]` 은 같은 블록이므로 제외. */
const FOREIGN_SOURCE_URL = /\/\/# sourceURL=(?!\[module\])/;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const WINDOWS_DRIVE = /^[A-Za-z]:[\\/]/;
const NEXT_DIR_NAMES = ['.next/dev', '.next'] as const;
const CLIENT_NAMESPACES = new Set(['app-pages-browser', 'pages-browser']);
const PRIORITY_DIRS = ['app', 'pages'];

const hasControlChar = (value: string): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
};

/**
 * 원시 프레임 URL → 로컬 역매핑 대상. RSC 래퍼(`about://`·`rsc://React/Server/`, 중첩 포함)와 Query/Hash(`?4` 등)를 제거한다.
 * 지원하지 않는 형식·제어문자·비절대 file 경로는 null.
 */
export const parseNextFrame = (rawUrl: string): NextFrame | null => {
  const value = rawUrl
    .trim()
    .replace(SERVER_FRAME_WRAPPER, '')
    .replace(/[?#].*$/s, '');
  if (value === '' || hasControlChar(value)) {
    return null;
  }
  const webpack = WEBPACK_INTERNAL_FRAME.exec(value);
  if (webpack !== null) {
    return { kind: 'webpack', target: value, namespace: webpack[1] ?? null };
  }
  if (FILE_URL.test(value)) {
    try {
      const path = fileURLToPath(value);
      return isAbsolute(path) ? { kind: 'file', path } : null;
    } catch {
      return null;
    }
  }
  return null;
};

const isSourceUrlBoundary = (char: string): boolean =>
  char === '' || char === '\\' || char === '"' || char === "'" || /\s/.test(char);

/**
 * eval 청크에서 `//# sourceURL=<target>` 과 같은 eval 블록의 마지막 인라인 `sourceMappingURL=data:...` 를 찾는다(E-02).
 * 접두가 같은 다른 sourceURL(`page.tsx` vs `page.tsx.bak`)·다른 블록의 맵은 채택하지 않는다.
 */
export const extractEvalSourceMap = (chunk: string, target: string): string | null => {
  if (target === '') {
    return null;
  }
  const needle = `//# sourceURL=${target}`;
  for (
    let index = chunk.indexOf(needle);
    index >= 0;
    index = chunk.indexOf(needle, index + needle.length)
  ) {
    if (!isSourceUrlBoundary(chunk.charAt(index + needle.length))) {
      continue;
    }
    const evalStart = chunk.lastIndexOf('eval(', index);
    if (evalStart < 0) {
      continue;
    }
    const block = chunk.slice(evalStart, index);
    if (FOREIGN_SOURCE_URL.test(block)) {
      continue;
    }
    let last: string | null = null;
    for (const match of block.matchAll(EVAL_SOURCE_MAPPING_URL)) {
      last = match[1] ?? last;
    }
    if (last !== null) {
      return last;
    }
  }
  return null;
};

type LoadedLocalMap = {
  readonly map: TraceMap;
  /** 상대 source 해석 기준 파일(청크 또는 외부 .map 의 realpath). */
  readonly mapFile: string;
};

type MapEntry = { readonly promise: Promise<LoadedLocalMap | null>; expiresAt: number };
type LocatorEntry = { readonly chunk: string | null; readonly expiresAt: number };

const directoryPriority = (name: string): number => {
  const index = PRIORITY_DIRS.indexOf(name);
  return index < 0 ? PRIORITY_DIRS.length : index;
};

const sortEntries = (entries: readonly string[]): string[] =>
  [...entries].sort(
    (a, b) => directoryPriority(a) - directoryPriority(b) || (a < b ? -1 : a > b ? 1 : 0),
  );

/** 맵 source → 사용 가능한 형태. 스킴·절대경로·`[project]/` 는 그대로, 상대 source 는 맵 파일 기준 경로. */
const resolveLocalSource = (source: string, mapFile: string): string =>
  SCHEME.test(source) ||
  source.startsWith('/') ||
  WINDOWS_DRIVE.test(source) ||
  source.startsWith('[project]/')
    ? source
    : join(dirname(mapFile), source);

export const createNextLocalSourceMapResolver = (
  options: NextLocalSourceMapResolverOptions = {},
): NextLocalSourceMapResolver => {
  const fs = options.fs ?? nodeFsDeps;
  const now = options.now ?? Date.now;
  const successTtlMs = options.successTtlMs ?? 60_000;
  const failureTtlMs = options.failureTtlMs ?? 5_000;
  const maxEntries = options.maxEntries ?? 200;
  const maxScanFiles = options.maxScanFiles ?? DEFAULT_MAX_SCAN_FILES;
  const maxScanBytes = options.maxScanBytes ?? DEFAULT_MAX_SCAN_BYTES;
  const maxScanEntries = options.maxScanEntries ?? DEFAULT_MAX_SCAN_ENTRIES;
  const maps = new Map<string, MapEntry>();
  const locators = new Map<string, LocatorEntry>();

  const evictIfFull = <V>(cache: Map<string, V>): void => {
    if (cache.size >= maxEntries) {
      const oldest = cache.keys().next();
      if (oldest.done !== true) {
        cache.delete(oldest.value);
      }
    }
  };

  /** sourcemap-resolver getMap 패턴: 성공·실패 TTL, 삽입순 퇴출, 로딩 중 중복 요청 공유. */
  const getMap = (
    key: string,
    load: () => Promise<LoadedLocalMap | null>,
  ): Promise<LoadedLocalMap | null> => {
    const cached = maps.get(key);
    if (cached !== undefined && cached.expiresAt > now()) {
      return cached.promise;
    }
    maps.delete(key);
    evictIfFull(maps);
    const entry: MapEntry = {
      promise: load().catch(() => null),
      expiresAt: now() + failureTtlMs,
    };
    maps.set(key, entry);
    void entry.promise.then((loaded) => {
      entry.expiresAt = now() + (loaded === null ? failureTtlMs : successTtlMs);
    });
    return entry.promise;
  };

  const setLocator = (key: string, chunk: string | null): void => {
    locators.delete(key);
    evictIfFull(locators);
    locators.set(key, {
      chunk,
      expiresAt: now() + (chunk === null ? failureTtlMs : successTtlMs),
    });
  };

  /** path 의 realpath 가 root 내부이면 realpath, 아니면 null. */
  const realWithin = async (path: string, root: string): Promise<string | null> => {
    try {
      const real = await fs.realpath(path);
      return isWithinRoot(asRealPath(real), asRealPath(root)) ? real : null;
    } catch {
      return null;
    }
  };

  const mapFromEvalChunk = (
    code: string,
    target: string,
    chunkReal: string,
  ): LoadedLocalMap | null => {
    const dataUrl = extractEvalSourceMap(code, target);
    const json = dataUrl === null ? null : decodeDataUrl(dataUrl);
    const map = json === null ? null : parseSourceMapJson(json);
    return map === null ? null : { map, mapFile: chunkReal };
  };

  /** 캐시된 청크 위치 재사용 — 재검증(realpath·크기) 후 mtime 키로 맵 캐시 조회. */
  const loadKnownChunk = async (
    chunkReal: string,
    nextReal: string,
    target: string,
  ): Promise<LoadedLocalMap | null> => {
    if ((await realWithin(chunkReal, nextReal)) !== chunkReal) {
      return null;
    }
    const stats = await fs.stat(chunkReal);
    if (!stats.isFile() || stats.size > MAX_TEXT_BYTES) {
      return null;
    }
    return getMap(`${chunkReal}\0${stats.mtimeMs}\0${target}`, async () =>
      mapFromEvalChunk(await fs.readFile(chunkReal, 'utf8'), target, chunkReal),
    );
  };

  /** 엔트리 1개 소비. 상한 초과 시 exceeded 표시 후 false. */
  const spendEntry = (budget: NextScanBudget): boolean => {
    if (budget.exceeded || budget.entries + 1 > maxScanEntries) {
      budget.exceeded = true;
      return false;
    }
    budget.entries += 1;
    return true;
  };

  /**
   * dir(realpath) 하위 `.js` 청크 재귀 탐색(깊이·파일 수·바이트·엔트리 상한).
   * 순환 symlink 방지: 방문한 디렉터리 realpath 는 재방문하지 않는다. 발견 시 청크 realpath 와 맵.
   */
  const scanDir = async (
    dir: string,
    nextReal: string,
    target: string,
    depth: number,
    budget: NextScanBudget,
    visited: Set<string>,
  ): Promise<{ readonly chunk: string; readonly loaded: LoadedLocalMap } | null> => {
    if (visited.has(dir) || !spendEntry(budget)) {
      return null;
    }
    visited.add(dir);
    let entries: string[];
    try {
      entries = await fs.readdir(dir);
    } catch {
      return null;
    }
    for (const name of sortEntries(entries)) {
      if (!spendEntry(budget)) {
        return null;
      }
      if (name === 'node_modules') {
        continue;
      }
      const real = await realWithin(join(dir, name), nextReal);
      if (real === null) {
        continue;
      }
      let stats: FsStatsLike;
      try {
        stats = await fs.stat(real);
      } catch {
        continue;
      }
      if (stats.isDirectory()) {
        if (depth < MAX_SCAN_DEPTH && !visited.has(real)) {
          const found = await scanDir(real, nextReal, target, depth + 1, budget, visited);
          if (found !== null || budget.exceeded) {
            return found;
          }
        }
        continue;
      }
      if (
        !stats.isFile() ||
        !name.endsWith('.js') ||
        name.endsWith('.hot-update.js') ||
        stats.size > MAX_TEXT_BYTES
      ) {
        continue;
      }
      if (budget.files + 1 > maxScanFiles || budget.bytes + stats.size > maxScanBytes) {
        budget.exceeded = true;
        return null;
      }
      budget.files += 1;
      budget.bytes += stats.size;
      let code: string;
      try {
        code = await fs.readFile(real, 'utf8');
      } catch {
        continue;
      }
      if (!code.includes(target)) {
        continue;
      }
      const loaded = mapFromEvalChunk(code, target, real);
      if (loaded !== null) {
        const key = `${real}\0${stats.mtimeMs}\0${target}`;
        maps.delete(key);
        evictIfFull(maps);
        maps.set(key, { promise: Promise.resolve(loaded), expiresAt: now() + successTtlMs });
        return { chunk: real, loaded };
      }
    }
    return null;
  };

  /** 앱 디렉터리(projectRoot + 워크스페이스 패키지)별 `.next/dev` → `.next` realpath(projectRoot 내부만). */
  const nextDirsOf = async (realRoot: string): Promise<string[]> => {
    const apps = [realRoot, ...(await readWorkspacePackageDirs(realRoot, fs))];
    const result: string[] = [];
    for (const app of apps) {
      for (const name of NEXT_DIR_NAMES) {
        const real = await realWithin(join(app, name), realRoot);
        if (real === null || result.includes(real)) {
          continue;
        }
        try {
          if ((await fs.stat(real)).isDirectory()) {
            result.push(real);
          }
        } catch {
          // 부재 → 건너뜀
        }
      }
    }
    return result;
  };

  const resolveWebpack = async (
    frame: Extract<NextFrame, { kind: 'webpack' }>,
    realRoot: string,
    budget: NextScanBudget,
  ): Promise<LoadedLocalMap | null> => {
    const subDirs =
      frame.namespace === null || CLIENT_NAMESPACES.has(frame.namespace)
        ? ['static/chunks', 'server']
        : ['server', 'static/chunks'];
    // 예산 초과로 끝난 target 은 failure TTL 동안 재스캔하지 않는다(NFR-02·E-09).
    const exceededKey = `${realRoot}\0\0${frame.target}`;
    const exceeded = locators.get(exceededKey);
    if (exceeded !== undefined && exceeded.expiresAt > now()) {
      return null;
    }
    const visited = new Set<string>();
    for (const nextReal of await nextDirsOf(realRoot)) {
      const locatorKey = `${nextReal}\0${frame.target}`;
      const cached = locators.get(locatorKey);
      if (cached !== undefined && cached.expiresAt > now()) {
        if (cached.chunk === null) {
          continue;
        }
        const known = await loadKnownChunk(cached.chunk, nextReal, frame.target).catch(() => null);
        if (known !== null) {
          return known;
        }
        locators.delete(locatorKey);
      }
      // 공유 예산이 이미 소진(같은 요청의 앞선 resolve) — 이 target 은 캐시하지 않고 중단.
      if (budget.exceeded) {
        return null;
      }
      let found: { readonly chunk: string; readonly loaded: LoadedLocalMap } | null = null;
      for (const sub of subDirs) {
        const dir = await realWithin(join(nextReal, sub), nextReal);
        if (dir === null) {
          continue;
        }
        found = await scanDir(dir, nextReal, frame.target, 0, budget, visited);
        if (found !== null || budget.exceeded) {
          break;
        }
      }
      if (found === null && budget.exceeded) {
        setLocator(exceededKey, null);
        return null;
      }
      setLocator(locatorKey, found?.chunk ?? null);
      if (found !== null) {
        return found.loaded;
      }
    }
    return null;
  };

  /** Turbopack 청크의 마지막 sourceMappingURL → 인라인 data: 또는 같은 `.next` 내부 외부 `.map`. */
  const loadTurbopackChunk = async (
    chunkReal: string,
    nextReal: string,
  ): Promise<LoadedLocalMap | null> => {
    const reference = findSourceMappingUrl(await fs.readFile(chunkReal, 'utf8'));
    if (reference === null) {
      return null;
    }
    if (reference.startsWith('data:')) {
      const json = decodeDataUrl(reference);
      const map = json === null ? null : parseSourceMapJson(json);
      return map === null ? null : { map, mapFile: chunkReal };
    }
    if (
      SCHEME.test(reference) ||
      isAbsolute(reference) ||
      reference.startsWith('/') ||
      reference.includes('\\') ||
      reference.split('/').includes('..')
    ) {
      return null;
    }
    const mapReal = await realWithin(join(dirname(chunkReal), reference), nextReal);
    if (mapReal === null || !mapReal.endsWith('.map')) {
      return null;
    }
    const stats = await fs.stat(mapReal);
    if (!stats.isFile() || stats.size > MAX_TEXT_BYTES) {
      return null;
    }
    const map = parseSourceMapJson(await fs.readFile(mapReal, 'utf8'));
    return map === null ? null : { map, mapFile: mapReal };
  };

  const resolveFile = async (
    frame: Extract<NextFrame, { kind: 'file' }>,
    projectRoot: string,
    realRoot: string,
  ): Promise<LoadedLocalMap | null> => {
    // 어휘적 선검사(NFR-01·E-05): 루트 밖 브라우저 입력 경로는 파일시스템 접근 없이 거부. realpath 재검증은 아래에서 유지.
    const lexical = resolvePath(frame.path);
    if (
      !isWithinRoot(asRealPath(lexical), asRealPath(projectRoot)) &&
      !isWithinRoot(asRealPath(lexical), asRealPath(realRoot))
    ) {
      return null;
    }
    const posix = lexical.replace(/\\/g, '/');
    const marker = posix.lastIndexOf('/.next/');
    if (marker < 0) {
      return null;
    }
    const nextReal = await realWithin(join(posix.slice(0, marker), '.next'), realRoot);
    if (nextReal === null) {
      return null;
    }
    const chunkReal = await realWithin(lexical, nextReal);
    if (chunkReal === null || !chunkReal.endsWith('.js')) {
      return null;
    }
    const stats = await fs.stat(chunkReal);
    if (!stats.isFile() || stats.size > MAX_TEXT_BYTES) {
      return null;
    }
    return getMap(`${chunkReal}\0${stats.mtimeMs}\0`, () =>
      loadTurbopackChunk(chunkReal, nextReal),
    );
  };

  return {
    async resolve(rawUrl, line, column, projectRoot, budget) {
      try {
        if (
          !Number.isInteger(line) ||
          line < 1 ||
          !Number.isInteger(column) ||
          column < 1 ||
          !isAbsolute(projectRoot)
        ) {
          return null;
        }
        const frame = parseNextFrame(rawUrl);
        if (frame === null) {
          return null;
        }
        const realRoot = await fs.realpath(projectRoot);
        const loaded =
          frame.kind === 'webpack'
            ? await resolveWebpack(frame, realRoot, budget ?? createNextScanBudget())
            : await resolveFile(frame, projectRoot, realRoot);
        if (loaded === null) {
          return null;
        }
        const position = originalPositionFor(loaded.map, { line, column: column - 1 });
        if (position.source === null || position.line === null) {
          return null;
        }
        const source = resolveLocalSource(position.source, loaded.mapFile);
        // 매핑 결과가 여전히 번들 산출물(`.next/`)이면 원본 후보가 아니다(§6.6.2 8단계 차단 유지).
        if (normalizeBundlerPath(source.replace(/\\/g, '/')) === null) {
          return null;
        }
        return { source, line: position.line, column: (position.column ?? 0) + 1 };
      } catch {
        return null;
      }
    },
  };
};
