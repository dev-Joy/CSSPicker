import { dirname, isAbsolute, join } from 'node:path';
import type { FsDeps } from '../fs-deps.js';

// spec §6.6.1-1 — 가장 가까운 package.json 에서 멈추지 않고 워크스페이스 루트까지 상승한다.
// 우선순위: pnpm-workspace.yaml > workspaces 선언 package.json > .git. 마커가 없으면 가장 가까운 package.json(또는 .git).
// 상승은 첫 `.git`(저장소 경계)에서 멈춘다.

export type WorkspaceRootFs = Pick<FsDeps, 'exists' | 'readFile' | 'stat'>;

/** package.json 의 workspaces 선언(배열 또는 { packages: [] }) 패턴 목록. 없거나 손상이면 null. */
export const readPackageJsonWorkspaces = async (
  packageJsonPath: string,
  fs: Pick<FsDeps, 'readFile'>,
): Promise<string[] | null> => {
  try {
    const raw: unknown = JSON.parse(await fs.readFile(packageJsonPath, 'utf8'));
    if (typeof raw !== 'object' || raw === null) {
      return null;
    }
    const workspaces = (raw as { workspaces?: unknown }).workspaces;
    const list = Array.isArray(workspaces)
      ? workspaces
      : typeof workspaces === 'object' && workspaces !== null
        ? (workspaces as { packages?: unknown }).packages
        : undefined;
    return Array.isArray(list)
      ? list.filter((item): item is string => typeof item === 'string')
      : null;
  } catch {
    return null;
  }
};

/** path 가 디렉터리인지(stat 실패는 false). */
export const isDirectory = async (fs: Pick<FsDeps, 'stat'>, path: string): Promise<boolean> => {
  try {
    return (await fs.stat(path)).isDirectory();
  } catch {
    return false;
  }
};

/**
 * absRealPath(파일 또는 디렉터리, realpath 결과 절대경로)가 속한 워크스페이스 루트.
 * 상대경로 입력은 암묵 cwd 해석을 피하기 위해 null.
 */
export const findWorkspaceRoot = async (
  absRealPath: string,
  fs: WorkspaceRootFs,
): Promise<string | null> => {
  if (!isAbsolute(absRealPath)) {
    return null;
  }
  let dir = (await isDirectory(fs, absRealPath)) ? absRealPath : dirname(absRealPath);
  let pnpmRoot: string | null = null;
  let workspacesRoot: string | null = null;
  let gitRoot: string | null = null;
  let nearestPackageJson: string | null = null;

  for (;;) {
    try {
      if (pnpmRoot === null && (await fs.exists(join(dir, 'pnpm-workspace.yaml')))) {
        pnpmRoot = dir;
      }
      const packageJson = join(dir, 'package.json');
      if (await fs.exists(packageJson)) {
        nearestPackageJson ??= dir;
        if (
          workspacesRoot === null &&
          (await readPackageJsonWorkspaces(packageJson, fs)) !== null
        ) {
          workspacesRoot = dir;
        }
      }
      if (await fs.exists(join(dir, '.git'))) {
        gitRoot = dir;
      }
    } catch {
      // 권한 거부 등 → 다음 상위로
    }
    if (gitRoot !== null) {
      break;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return pnpmRoot ?? workspacesRoot ?? gitRoot ?? nearestPackageJson;
};
