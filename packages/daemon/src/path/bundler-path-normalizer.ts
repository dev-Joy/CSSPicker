// spec §6.6.2 1~2단계(+ 구분자·드라이브 캐노니컬화) — 순수 함수. WSL 변환(3단계)은 wsl-path-bridge, 4~5단계는 path-candidates.

export const NORMALIZED_PATH_KINDS = ['abs-posix', 'abs-win', 'unc', 'project-relative'] as const;
export type NormalizedPathKind = (typeof NORMALIZED_PATH_KINDS)[number];

export type NormalizedBundlerPath = {
  /** `/` 구분자, 드라이브 문자 대문자(`C:/...`), UNC 는 `//server/share/...`. */
  readonly path: string;
  readonly kind: NormalizedPathKind;
};

const WEBPACK_INTERNAL_PREFIX = /^webpack-internal:\/\/\/(?:\([^)]*\)\/)?(?:\.\/)?/;
const WEBPACK_PREFIX = /^webpack:\/\/[^/]*\/(?:\.\/)?/;
const TURBOPACK_PREFIX = /^\[project\]\//;
const HTTP_URL = /^https?:\/\//i;
const FILE_URL = /^file:\/\//i;
const DRIVE_PATH = /^([A-Za-z]):\//;
const SLASH_DRIVE_PATH = /^\/([A-Za-z]):\//;
/** 번들 산출물(소스 아님) — 역매핑 실패한 Next 청크 등. */
const BUNDLE_OUTPUT_PATH = /^\/_next\//;

const safeDecode = (value: string): string => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const stripQueryAndHash = (value: string): string => value.replace(/[?#].*$/s, '');

const classify = (value: string): NormalizedBundlerPath | null => {
  let path = value.replace(/\\/g, '/');
  if (path.startsWith('//')) {
    // UNC: 선행 `//` 유지, 나머지 중복 구분자만 축약
    path = `//${path.slice(2).replace(/\/{2,}/g, '/')}`;
    return path.length > 2 ? { path, kind: 'unc' } : null;
  }
  path = path.replace(/\/{2,}/g, '/');
  const slashDrive = path.match(SLASH_DRIVE_PATH);
  if (slashDrive !== null) {
    path = path.slice(1);
  }
  const drive = path.match(DRIVE_PATH);
  if (drive !== null) {
    return { path: `${(drive[1] ?? '').toUpperCase()}${path.slice(1)}`, kind: 'abs-win' };
  }
  if (path.startsWith('/')) {
    return { path, kind: 'abs-posix' };
  }
  path = path.replace(/^(?:\.\/)+/, '');
  return path === '' ? null : { path, kind: 'project-relative' };
};

/**
 * 번들러·브라우저가 보고한 원시 경로를 정규화한다(E-16).
 * - Query/Hash 제거, `file://` 제거 + decodeURIComponent
 * - Vite `/@fs/` → `/`(`/@fs/C:/` → `C:/`), dev 서버 URL → origin 제거 후 project-relative
 * - Next `webpack-internal:///(...)/./`, `webpack://<ns>/./`, Turbopack `[project]/` 제거
 * - `\` → `/`, 드라이브 문자 대문자
 * 해석 불가(빈 값·번들 산출물 URL)면 null.
 */
export const normalizeBundlerPath = (raw: string): NormalizedBundlerPath | null => {
  let value = raw.trim();
  if (value === '') {
    return null;
  }

  if (HTTP_URL.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const pathname = safeDecode(url.pathname);
    if (BUNDLE_OUTPUT_PATH.test(pathname)) {
      return null;
    }
    if (pathname.startsWith('/@fs/')) {
      return classify(pathname.slice('/@fs'.length));
    }
    const relative = pathname.replace(/^\/+/, '');
    return relative === '' ? null : { path: relative, kind: 'project-relative' };
  }

  if (FILE_URL.test(value)) {
    value = safeDecode(stripQueryAndHash(value.replace(FILE_URL, '')));
    // file://C:/x (비표준) → C:/x, file:///C:/x → /C:/x → C:/x
    return classify(DRIVE_PATH.test(value) ? value : value.replace(/^(?!\/)/, '/'));
  }

  value = stripQueryAndHash(value);
  if (value.startsWith('/@fs/')) {
    return classify(value.slice('/@fs'.length));
  }
  if (WEBPACK_INTERNAL_PREFIX.test(value)) {
    return classify(value.replace(WEBPACK_INTERNAL_PREFIX, ''));
  }
  if (WEBPACK_PREFIX.test(value)) {
    return classify(value.replace(WEBPACK_PREFIX, ''));
  }
  if (TURBOPACK_PREFIX.test(value)) {
    return classify(value.replace(TURBOPACK_PREFIX, ''));
  }
  return classify(value);
};
