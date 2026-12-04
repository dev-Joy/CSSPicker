// spec §6.2-3 E-10 판정 — realpath 결과 문자열만 받는 순수 함수(realpath 호출은 데몬 책임).

const DRIVE_PREFIX = /^([A-Za-z]):/;

/** 구분자 `/` 통일, 드라이브 문자 소문자화, 끝 슬래시 제거(루트 제외). */
const normalizeForCompare = (path: string): string => {
  let normalized = path.replace(/\\/g, '/').replace(DRIVE_PREFIX, (_, drive: string) => {
    return `${drive.toLowerCase()}:`;
  });
  while (normalized.length > 1 && normalized.endsWith('/') && !/^[a-z]:\/$/.test(normalized)) {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
};

/**
 * realPath 가 projectRoot 외부이거나, projectRoot 기준 상대 세그먼트에 `node_modules` 가 있으면 true.
 * pnpm 워크스페이스 symlink(`node_modules/@scope/ui` → `packages/ui`)는 realpath 가 내부·node_modules 없음이므로 false.
 */
export const isProtectedArea = (realPath: string, projectRoot: string): boolean => {
  if (realPath.trim() === '' || projectRoot.trim() === '') {
    return true;
  }
  const target = normalizeForCompare(realPath);
  const root = normalizeForCompare(projectRoot);
  if (target === root) {
    return false;
  }
  const prefix = root.endsWith('/') ? root : `${root}/`;
  if (!target.startsWith(prefix)) {
    return true;
  }
  const segments = target.slice(prefix.length).split('/');
  return segments.includes('node_modules') || segments.includes('..');
};
