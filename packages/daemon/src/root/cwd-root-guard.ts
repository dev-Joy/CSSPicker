import { isAbsolute, parse } from 'node:path';
import type { FsDeps } from '../fs-deps.js';
import { asRealPath, isWithinRoot } from '../path/path-candidates.js';
import type { RuntimeEnv } from '../path/wsl-path-bridge.js';

// spec §6.2 · FR-2 — 포트 cwd 폴백 가드. 홈·파일시스템 루트·홈의 조상·비실경로 cwd 를 차단한다.
// 순수 함수: fs·homeDir·runtime 전부 주입(os.homedir() 직접 호출 금지).

const DRIVE_RELATIVE = /^[A-Za-z]:$/;
const UNC_ROOT = /^\/\/[^/]+\/[^/]+\/?$/;
const WIN_DRIVE_ROOT = /^[A-Za-z]:[\\/]*$/;

export type CwdGuardDeps = {
  readonly fs: Pick<FsDeps, 'realpath' | 'stat'>;
  readonly homeDir: string;
  readonly runtime: RuntimeEnv;
};

/** true = 폴백 허용, false = 차단(홈·루트·홈 조상·비실경로). 예외는 던지지 않고 false 로 강등한다. */
export const isFallbackEligibleCwd = async (cwd: string, deps: CwdGuardDeps): Promise<boolean> => {
  try {
    const trimmed = cwd.trim();
    if (trimmed === '') {
      return false;
    }
    if (DRIVE_RELATIVE.test(trimmed)) {
      // win32 명령줄 유도값('C:')은 실경로가 아니다(realpath 이전 결정적 차단).
      return false;
    }
    const unified = trimmed.replace(/\\/g, '/');
    if (UNC_ROOT.test(unified)) {
      return false;
    }
    if (!isAbsolute(unified)) {
      return false;
    }
    const real = await deps.fs.realpath(trimmed);
    if (!(await deps.fs.stat(real)).isDirectory()) {
      return false;
    }
    if (
      parse(real).root === real ||
      WIN_DRIVE_ROOT.test(real) ||
      UNC_ROOT.test(real.replace(/\\/g, '/'))
    ) {
      return false;
    }
    const homeReal = await deps.fs.realpath(deps.homeDir).catch(() => deps.homeDir.trim());
    if (homeReal !== '') {
      // 홈 동일 + 홈의 조상(cwd 가 home 을 포함)을 동시에 차단한다.
      const caseInsensitive = deps.runtime === 'win32';
      if (isWithinRoot(asRealPath(homeReal), asRealPath(real), { caseInsensitive })) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
};
