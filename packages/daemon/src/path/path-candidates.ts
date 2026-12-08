import { isAbsolute, join } from 'node:path';
import type { FsDeps } from '../fs-deps.js';
import { readPackageJsonWorkspaces } from '../root/workspace-root.js';
import type { NormalizedBundlerPath } from './bundler-path-normalizer.js';

// spec §6.6.2-4·5 — 후보 수집과 projectRoot 내부 실존 검증(exists + realpath, `../`·외부 symlink 차단).
// 복수 후보는 추측 없이 그대로 반환해 앵커 단계(C2)로 넘긴다.

export type CandidateFs = Pick<FsDeps, 'exists' | 'realpath' | 'readFile' | 'readdir' | 'stat'>;

/** FR-09 — 대형 디렉터리 폭주 방지 상한(디렉터리당 엔트리 수·워크스페이스 글롭 재귀 깊이). */
export const MAX_WORKSPACE_DIR_ENTRIES = 256;
export const MAX_WORKSPACE_SCAN_DEPTH = 1;

const WSL_LOCALHOST_UNC = /^([\\/]{2})wsl\.localhost(?=[\\/])/i;

/**
 * `\\wsl.localhost\<distro>\` 와 `\\wsl$\<distro>\` 는 같은 WSL 공유이므로 비교용으로 `wsl$` 접두로 통일한다
 * (구분자·나머지 경로 보존). 그 외 경로는 그대로.
 */
export const canonicalizeWslUnc = (path: string): string =>
  path.replace(WSL_LOCALHOST_UNC, '$1wsl$$');

export type IsWithinRootOptions = {
  readonly caseInsensitive?: boolean;
};

const WIN_DRIVE_PATH = /^[A-Za-z]:/;
const WIN_DRIVE_ROOT = /^[A-Za-z]:\/$/;
const NON_WSL_SMB_UNC = /^\/\/(?!wsl\$\/)[^/]+\/[^/]+/i;
const WSL_MNT_DRIVE = /^\/mnt\/[A-Za-z](?:\/|$)/;
const WSL_UNC_DISTRO = /^\/\/wsl\$\/([^/]+)(\/.*)?$/i;

const normalizeForCompare = (path: string, caseInsensitive?: boolean): string => {
  const trimmed = path.trim();
  if (trimmed === '') {
    return '';
  }

  const replaced = canonicalizeWslUnc(trimmed).replace(/\\/g, '/');
  let unified =
    replaced.startsWith('//') && !replaced.startsWith('///')
      ? `//${replaced.slice(2).replace(/\/{2,}/g, '/')}`
      : replaced.replace(/\/{2,}/g, '/');

  if (unified === '//') {
    return '';
  }

  if (unified.length > 1 && unified.endsWith('/') && !WIN_DRIVE_ROOT.test(unified)) {
    unified = unified.slice(0, -1);
  }

  if (caseInsensitive === true) {
    return unified.toLowerCase();
  }
  if (caseInsensitive === false) {
    return unified
      .replace(/^([A-Za-z]):/, (_, d: string) => `${d.toLowerCase()}:`)
      .replace(/^\/\/wsl\$\//i, '//wsl$/');
  }

  if (
    WIN_DRIVE_PATH.test(unified) ||
    NON_WSL_SMB_UNC.test(unified) ||
    WSL_MNT_DRIVE.test(unified)
  ) {
    return unified.toLowerCase();
  }

  const wslUnc = unified.match(WSL_UNC_DISTRO);
  if (wslUnc !== null) {
    return `//wsl$/${(wslUnc[1] ?? '').toLowerCase()}${wslUnc[2] ?? ''}`;
  }

  if (unified.startsWith('/') && (process.platform === 'darwin' || process.platform === 'win32')) {
    return unified.toLowerCase();
  }

  return unified;
};

declare const realPathBrand: unique symbol;

/** realpath 또는 정규화(posix.normalize·path.resolve) 완료 절대경로. 원문 문자열을 그대로 넘길 수 없도록 좁힌다. */
export type RealPath = string & { readonly [realPathBrand]: true };

/** realpath·정규화 산출 지점에서만 사용한다(항등 캐스팅). */
export const asRealPath = (value: string): RealPath => value as RealPath;

/** 정규화 결과('/' 구분자)에 상위 이동 세그먼트가 있는지. `..`을 해석하지 않고 거부 판정에만 쓴다. */
const hasParentSegment = (normalized: string): boolean => normalized.split('/').includes('..');

/** realPath 가 realRoot 와 같거나 그 하위인지(문자열 비교 — 두 값 모두 realpath 결과여야 한다). */
export const isWithinRoot = (
  realPath: RealPath,
  realRoot: RealPath,
  options?: IsWithinRootOptions,
): boolean => {
  const target = normalizeForCompare(realPath, options?.caseInsensitive);
  const root = normalizeForCompare(realRoot, options?.caseInsensitive);
  if (target === '' || root === '') {
    return false;
  }
  if (hasParentSegment(target) || hasParentSegment(root)) {
    return false;
  }
  if (target === root) {
    return true;
  }
  return target.startsWith(root.endsWith('/') ? root : `${root}/`);
};

/** pnpm-workspace.yaml 의 `packages:` 목록(최소 라인 파서). */
export const parsePnpmWorkspacePackages = (content: string): string[] => {
  const patterns: string[] = [];
  let inPackages = false;
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+#.*$/, '');
    if (line.trim() === '' || line.trim().startsWith('#')) {
      continue;
    }
    if (/^\S/.test(line)) {
      inPackages = /^packages\s*:\s*$/.test(line.trim());
      continue;
    }
    if (!inPackages) {
      continue;
    }
    const item = line.trim().match(/^-\s*(.+)$/);
    if (item !== null) {
      patterns.push((item[1] ?? '').trim().replace(/^['"]|['"]$/g, ''));
    }
  }
  return patterns.filter((pattern) => pattern !== '');
};

const isDirectory = async (fs: CandidateFs, path: string): Promise<boolean> => {
  try {
    return (await fs.stat(path)).isDirectory();
  } catch {
    return false;
  }
};

/**
 * 워크스페이스 패키지 디렉터리(절대경로) 목록 — pnpm-workspace.yaml `packages:` + package.json `workspaces`.
 * 한계: 글롭은 `dir/*`(및 `dir/**`를 1단계로 근사)와 글롭 없는 정확 경로만 지원하며, `!` 제외 패턴·중간 와일드카드는 무시한다.
 * `readdir` 결과는 디렉터리당 `MAX_WORKSPACE_DIR_ENTRIES`, 글롭 재귀는 `MAX_WORKSPACE_SCAN_DEPTH` 로 제한한다(FR-09).
 */
export const readWorkspacePackageDirs = async (
  root: string,
  fs: CandidateFs,
): Promise<string[]> => {
  if (!isAbsolute(root)) {
    return [];
  }
  const patterns: string[] = [];
  try {
    const yamlPath = join(root, 'pnpm-workspace.yaml');
    if (await fs.exists(yamlPath)) {
      patterns.push(...parsePnpmWorkspacePackages(await fs.readFile(yamlPath, 'utf8')));
    }
  } catch {
    // 손상·권한 거부 → 무시
  }
  patterns.push(...((await readPackageJsonWorkspaces(join(root, 'package.json'), fs)) ?? []));

  const dirs = new Set<string>();
  for (const rawPattern of patterns) {
    const pattern = rawPattern.replace(/^\.\//, '').replace(/\/+$/, '');
    if (pattern === '' || pattern.startsWith('!') || pattern.split('/').includes('..')) {
      continue;
    }
    const glob = pattern.match(/^([^*?[\]{}]+)\/(\*{1,2})$/);
    if (glob !== null) {
      const base = join(root, glob[1] ?? '');
      try {
        // 깊이 상한(1): `dir/*` 1단계까지만 스캔한다.
        if (MAX_WORKSPACE_SCAN_DEPTH < 1) {
          continue;
        }
        const entries = (await fs.readdir(base)).slice(0, MAX_WORKSPACE_DIR_ENTRIES);
        for (const entry of entries) {
          const dir = join(base, entry);
          if (await isDirectory(fs, dir)) {
            dirs.add(dir);
          }
        }
      } catch {
        // 디렉터리 부재 → 무시
      }
      continue;
    }
    if (!/[*?[\]{}]/.test(pattern)) {
      const dir = join(root, pattern);
      if (await isDirectory(fs, dir)) {
        dirs.add(dir);
      }
    }
  }
  return [...dirs];
};

const existingRealpathWithin = async (
  fs: CandidateFs,
  path: string,
  realRoot: string,
): Promise<string | null> => {
  try {
    if (!(await fs.exists(path))) {
      return null;
    }
    const real = await fs.realpath(path);
    return isWithinRoot(asRealPath(real), asRealPath(realRoot)) && !(await isDirectory(fs, real))
      ? real
      : null;
  } catch {
    return null;
  }
};

/**
 * 정규화 경로의 실존 후보(realpath, projectRoot 내부 파일)를 반환한다.
 * - 절대경로: realpath 후 포함 검증
 * - 상대경로: path.join(projectRoot, p) → 없으면 워크스페이스 패키지 루트별 path.join(pkgDir, p)
 * projectRoot 는 절대경로여야 하며(암묵 cwd 해석 금지) 아니면 빈 배열.
 */
export const resolveCandidates = async (
  normalized: NormalizedBundlerPath,
  projectRoot: string,
  fs: CandidateFs,
): Promise<string[]> => {
  if (!isAbsolute(projectRoot)) {
    return [];
  }
  let realRoot: string;
  try {
    realRoot = await fs.realpath(projectRoot);
  } catch {
    return [];
  }
  if (normalized.kind !== 'project-relative') {
    const real = await existingRealpathWithin(fs, normalized.path, realRoot);
    return real === null ? [] : [real];
  }
  const direct = await existingRealpathWithin(fs, join(realRoot, normalized.path), realRoot);
  if (direct !== null) {
    return [direct];
  }
  const candidates = new Set<string>();
  for (const packageDir of await readWorkspacePackageDirs(realRoot, fs)) {
    const real = await existingRealpathWithin(fs, join(packageDir, normalized.path), realRoot);
    if (real !== null) {
      candidates.add(real);
    }
  }
  return [...candidates];
};
