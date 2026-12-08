import { realpathSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isProtectedArea } from '@csspicker/shared';

// 저장소 루트는 E2E 파일 위치에서 역산한다(process.cwd() 의존 금지 — 다른 디렉터리에서 실행해도 동일).
const supportDir = dirname(fileURLToPath(import.meta.url));

export const repoRoot = resolve(supportDir, '..', '..');
export const e2eRoot = resolve(supportDir, '..');

const defaultExtensionPath = resolve(repoRoot, 'packages/extension/output/chrome-mv3');

const envExtensionPath = process.env.CSSPICKER_E2E_EXTENSION_PATH;

export const extensionPath =
  envExtensionPath === undefined || envExtensionPath.trim() === ''
    ? defaultExtensionPath
    : isAbsolute(envExtensionPath)
      ? envExtensionPath
      : resolve(repoRoot, envExtensionPath);

export type E2EOS = 'macos' | 'windows' | 'wsl-hybrid';

const isE2EOS = (value: string | undefined): value is E2EOS =>
  value === 'macos' || value === 'windows' || value === 'wsl-hybrid';

/** CSSPICKER_E2E_OS 우선, 미지정 시 process.platform·WSL_DISTRO_NAME 자동 감지(spec §6.2.2). */
export const detectOS = (): E2EOS => {
  const override = process.env.CSSPICKER_E2E_OS;
  if (isE2EOS(override)) {
    return override;
  }
  if (process.platform === 'win32') {
    return 'windows';
  }
  if (process.platform === 'linux' && (process.env.WSL_DISTRO_NAME ?? '') !== '') {
    return 'wsl-hybrid';
  }
  return 'macos';
};

/** 실제 실행 플랫폼 판정(프로세스·권한 정리용). 시나리오 라벨은 detectOS() 를 쓴다. */
export const isWindowsPlatform = (platform: NodeJS.Platform = process.platform): boolean =>
  platform === 'win32';

export const isWindows = (): boolean => isWindowsPlatform();

/** realpath 기준 root 내부 여부(테스트 단언용). */
export const isInsideRoot = (root: string, file: string): boolean =>
  !relative(realpathSync(root), realpathSync(file)).startsWith('..');

export const isPosixLike = (): boolean => !isWindows();

const slash = (value: string): string => value.replace(/\\/g, '/');

const WSL_UNC = /^\/\/(?:wsl\$|wsl\.localhost)\/([^/]+)(\/.*)?$/i;
const WINDOWS_DRIVE = /^([A-Za-z]):(?:\/|\\)(.*)$/s;
const MNT_DRIVE = /^\/mnt\/([A-Za-z])(?:\/(.*))?$/s;

const backslash = (value: string): string => value.replace(/\//g, '\\');

const defaultDistro = (distro?: string): string =>
  distro ?? process.env.CSSPICKER_E2E_WSL_DISTRO ?? process.env.WSL_DISTRO_NAME ?? 'Ubuntu';

/** `\\wsl$\<distro>\…` 와 `\\wsl.localhost\<distro>\…` 를 동일한 canonical UNC 로 정규화한다. */
export const canonicalizeWslUnc = (path: string, distro?: string): string => {
  const normalized = slash(path);
  const match = WSL_UNC.exec(normalized);
  if (match === null) {
    return normalized;
  }
  const actualDistro = match[1] ?? defaultDistro(distro);
  return `//wsl.localhost/${actualDistro}${match[2] ?? ''}`;
};

/** WSL Linux 경로(`/mnt/c/...`, `/home/...`)를 Windows 경로로 변환한다. */
export const toWindowsPath = (wslPath: string, distro?: string): string => {
  const normalized = slash(wslPath);
  const drive = MNT_DRIVE.exec(normalized);
  if (drive !== null) {
    const letter = (drive[1] ?? '').toUpperCase();
    const rest = drive[2] ?? '';
    return rest.length === 0 ? `${letter}:\\` : `${letter}:\\${backslash(rest)}`;
  }
  if (normalized.startsWith('/')) {
    return `\\\\wsl$\\${defaultDistro(distro)}\\${backslash(normalized.slice(1))}`;
  }
  const windowsDrive = WINDOWS_DRIVE.exec(normalized);
  if (windowsDrive !== null) {
    const letter = (windowsDrive[1] ?? '').toUpperCase();
    return `${letter}:\\${backslash(windowsDrive[2] ?? '')}`;
  }
  return backslash(normalized);
};

/** Windows 경로(`C:\...`, `\\wsl$\...`, `\\wsl.localhost\...`)를 WSL Linux 경로로 변환한다. */
export const toWslPath = (windowsPath: string, _distro?: string): string => {
  const normalized = slash(windowsPath);
  const unc = WSL_UNC.exec(normalized);
  if (unc !== null) {
    return unc[2] ?? '/';
  }
  const drive = WINDOWS_DRIVE.exec(normalized);
  if (drive !== null) {
    const letter = (drive[1] ?? '').toLowerCase();
    const rest = drive[2] ?? '';
    return rest.length === 0 ? `/mnt/${letter}` : `/mnt/${letter}/${rest}`;
  }
  return normalized;
};

/** OS 별 비교용 경로 표기로 정규화한다(변환 불가 입력은 구분자만 통일). */
export const normalizePathForOs = (path: string, os: E2EOS, distro?: string): string => {
  if (os === 'windows') {
    const canonical = canonicalizeWslUnc(path, distro);
    const unc = WSL_UNC.exec(canonical);
    if (unc !== null) {
      return `\\\\wsl.localhost\\${unc[1] ?? defaultDistro(distro)}${backslash(unc[2] ?? '')}`;
    }
    return toWindowsPath(path, distro);
  }
  if (os === 'wsl-hybrid') {
    return toWslPath(path, distro);
  }
  return slash(path);
};

/** OS 표기를 정규화한 뒤 ① isProtectedArea 로 프로젝트 루트 내부/보호 영역을 비교한다. */
export const isProtectedAreaForOs = (
  path: string,
  projectRoot: string,
  os: E2EOS,
  distro?: string,
): boolean =>
  isProtectedArea(
    canonicalizeWslUnc(normalizePathForOs(path, os, distro), distro),
    canonicalizeWslUnc(normalizePathForOs(projectRoot, os, distro), distro),
  );
