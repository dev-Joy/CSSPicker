import { execFile } from 'node:child_process';
import { OS_QUERY_TIMEOUT_MS, type ProjectRootResolutionSource } from '@csspicker/shared';

// spec §6.6.1-2 · NFR-01 — 포트 리스닝 프로세스 cwd 조회 어댑터 공통 계약.
// 외부 명령은 execFile(인자 배열, shell: false) + 고정 타임아웃만 사용한다(문자열 보간 셸 실행 금지).

export type ExecFileResult = { readonly stdout: string };

export type ExecFileFn = (
  file: string,
  args: readonly string[],
  options: { readonly timeout: number },
) => Promise<ExecFileResult>;

export type CwdQuerySource = Extract<
  ProjectRootResolutionSource,
  'port-process-cwd' | 'wsl-bridge-cwd'
>;

export type CwdQueryResult = {
  /** 리스닝 프로세스의 cwd(또는 명령줄에서 도출한 루트 후보) 절대경로 — 데몬 런타임 경로 형식. */
  readonly cwd: string;
  readonly source: CwdQuerySource;
};

/** 실패(도구 부재·EACCES·타임아웃·미발견)는 모두 null. */
export type CwdQuery = (port: number) => Promise<CwdQueryResult | null>;

export const EXEC_MAX_BUFFER_BYTES = 1024 * 1024;

export const isValidPort = (port: number): boolean =>
  Number.isInteger(port) && port >= 1 && port <= 65_535;

export const isValidPid = (pid: number): boolean => Number.isInteger(pid) && pid > 0;

/** node:child_process.execFile 기반 ExecFileFn(shell: false · windowsHide · maxBuffer 1MB). */
export const createNodeExecFile =
  (defaultTimeoutMs: number = OS_QUERY_TIMEOUT_MS): ExecFileFn =>
  (file, args, options) =>
    new Promise((resolve, reject) => {
      execFile(
        file,
        [...args],
        {
          shell: false,
          timeout: options.timeout > 0 ? options.timeout : defaultTimeoutMs,
          windowsHide: true,
          maxBuffer: EXEC_MAX_BUFFER_BYTES,
          encoding: 'utf8',
        },
        (error, stdout) => {
          if (error) {
            reject(error);
            return;
          }
          resolve({ stdout });
        },
      );
    });

/** `-F` 필드 출력(lsof)에서 접두 문자 줄의 값 목록. */
export const lsofFields = (stdout: string, prefix: string): string[] =>
  stdout
    .split(/\r?\n/)
    .filter((line) => line.startsWith(prefix) && line.length > prefix.length)
    .map((line) => line.slice(prefix.length));

export const firstPid = (values: readonly string[]): number | null => {
  for (const value of values) {
    if (/^\d+$/.test(value.trim())) {
      const pid = Number(value.trim());
      if (isValidPid(pid)) {
        return pid;
      }
    }
  }
  return null;
};

/** `ss -ltnpH` 출력의 `pid=NNN` 첫 값. */
export const parseSsPid = (stdout: string): number | null => {
  const match = stdout.match(/\bpid=(\d+)/);
  return match === null ? null : firstPid([match[1] ?? '']);
};
