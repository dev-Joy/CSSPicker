import { execFileSync } from 'node:child_process';

// spec §6.4.3 · NFR-02 · D-20 — Windows 에서 runtime.json·pairing-token 을 현재 사용자 전용 ACL 로 제한한다.
// 셸 문자열 보간 없이 인자 배열 + shell:false 로만 호출한다. 토큰 값은 인자·로그에 넣지 않는다.
export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: { readonly shell: false },
) => void;

export type AclDeps = {
  readonly execFile?: ExecFileFn;
  readonly platform?: string;
  readonly user?: string;
};

export type AclResult = {
  readonly ok: boolean;
  readonly command?: string;
};

const defaultExecFile: ExecFileFn = (file, args, options) => {
  execFileSync(file, [...args], { shell: options.shell, stdio: 'ignore' });
};

/** 수동 실행 안내 명령(파일 경로만 포함, 토큰 미포함). */
export const buildIcaclsCommand = (filePath: string, user: string): string =>
  `icacls "${filePath}" /inheritance:r /grant:r "${user}:F"`;

/**
 * `platform === 'win32'` 일 때만 icacls 를 호출해 상속을 제거하고 현재 사용자에게만 권한을 준다.
 * 다른 OS 는 성공(no-op). 실패 시 `{ ok: false, command }` 로 수동 명령을 돌려준다.
 */
export const applyOwnerOnlyAcl = (filePath: string, deps: AclDeps = {}): AclResult => {
  const platform = deps.platform ?? process.platform;
  if (platform !== 'win32') {
    return { ok: true };
  }
  const user = deps.user ?? process.env.USERNAME ?? process.env.USER;
  if (user === undefined || user.length === 0) {
    return { ok: false, command: buildIcaclsCommand(filePath, '%USERNAME%') };
  }
  const command = buildIcaclsCommand(filePath, user);
  try {
    (deps.execFile ?? defaultExecFile)(
      'icacls',
      [filePath, '/inheritance:r', '/grant:r', `${user}:F`],
      { shell: false },
    );
    return { ok: true, command };
  } catch {
    return { ok: false, command };
  }
};
