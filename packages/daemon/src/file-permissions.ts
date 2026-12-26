import { execFile } from 'node:child_process';

// spec §6.4.3 · NFR-02 · D-20 — Windows 에서 runtime.json·pairing-token 을 현재 사용자 전용 ACL 로 제한한다.
// 셸 문자열 보간 없이 인자 배열 + shell:false 로만 호출한다. 토큰 값은 인자·로그에 넣지 않는다.
export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: { readonly shell: false },
) => Promise<void>;

export type AclDeps = {
  readonly execFile?: ExecFileFn;
  readonly platform?: string;
  readonly user?: string;
};

export type AclResult = {
  readonly ok: boolean;
  readonly command?: string;
};

const defaultExecFile: ExecFileFn = (file, args, options) =>
  new Promise((resolve, reject) => {
    execFile(file, [...args], { shell: options.shell, windowsHide: true }, (error) => {
      if (error === null) {
        resolve();
      } else {
        reject(error);
      }
    });
  });

/** 수동 실행 안내 명령(파일 경로만 포함, 토큰 미포함). */
export const buildIcaclsCommand = (filePath: string, user: string): string =>
  `icacls "${filePath}" /inheritance:r /grant:r "${user}:F"`;

/** 디렉터리용 수동 실행 안내 명령(하위 파일·폴더 상속 포함, 토큰 미포함). */
export const buildIcaclsDirCommand = (dirPath: string, user: string): string =>
  `icacls "${dirPath}" /inheritance:r /grant:r "${user}:(OI)(CI)F"`;

const runOwnerOnlyIcacls = async (
  path: string,
  grant: (user: string) => string,
  build: (path: string, user: string) => string,
  deps: AclDeps,
): Promise<AclResult> => {
  const platform = deps.platform ?? process.platform;
  if (platform !== 'win32') {
    return { ok: true };
  }
  const user = deps.user ?? process.env.USERNAME ?? process.env.USER;
  if (user === undefined || user.length === 0) {
    return { ok: false, command: build(path, '%USERNAME%') };
  }
  const command = build(path, user);
  try {
    await (deps.execFile ?? defaultExecFile)(
      'icacls',
      [path, '/inheritance:r', '/grant:r', grant(user)],
      { shell: false },
    );
    return { ok: true, command };
  } catch {
    return { ok: false, command };
  }
};

/**
 * `platform === 'win32'` 일 때만 icacls 를 호출해 상속을 제거하고 현재 사용자에게만 권한을 준다.
 * 다른 OS 는 성공(no-op). 실패 시 `{ ok: false, command }` 로 수동 명령을 돌려준다.
 */
export const applyOwnerOnlyAcl = (filePath: string, deps: AclDeps = {}): Promise<AclResult> =>
  runOwnerOnlyIcacls(filePath, (user) => `${user}:F`, buildIcaclsCommand, deps);

/**
 * INT-20261217-193006 FR-5 — `~/.csspicker` 디렉터리를 소유자 전용 ACL 로 닫는다(하위 상속 `(OI)(CI)`).
 * 규칙은 `applyOwnerOnlyAcl` 과 같다(비-win32 no-op, 실패 시 throw 없이 `{ ok: false, command }`).
 */
export const applyOwnerOnlyDirAcl = (dirPath: string, deps: AclDeps = {}): Promise<AclResult> =>
  runOwnerOnlyIcacls(dirPath, (user) => `${user}:(OI)(CI)F`, buildIcaclsDirCommand, deps);
