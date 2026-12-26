import { PAIRING_TOKEN_FILE_NAME, RUNTIME_DIR_NAME, RUNTIME_FILE_NAME } from './constants.js';
import { RuntimeFileSchema, type RuntimeFile } from './schemas/runtime-file.js';

// INT-20261225-003525 — 런타임 경로·파싱·PID 확인 SSOT. 경로 결합과 kill 은 호출부가 주입한다.
export type KillFn = (pid: number, signal: 0) => unknown;

/** signal 0 으로 생존 확인. EPERM 은 프로세스가 존재하므로 살아 있음으로 본다. */
export const checkPidAlive = (pid: number, kill: KillFn): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    kill(pid, 0);
    return true;
  } catch (error) {
    return (error as { readonly code?: unknown } | undefined)?.code === 'EPERM';
  }
};

export type PathJoinFn = (...segments: string[]) => string;

// 절대경로 검사는 호출부 책임이다(오류 처리 계약이 패키지마다 다르다).
export const resolveRuntimeDirPath = (homeDir: string, join: PathJoinFn): string =>
  join(homeDir, RUNTIME_DIR_NAME);

export const resolveRuntimeFilePath = (homeDir: string, join: PathJoinFn): string =>
  join(resolveRuntimeDirPath(homeDir, join), RUNTIME_FILE_NAME);

export const resolvePairingTokenFilePath = (homeDir: string, join: PathJoinFn): string =>
  join(resolveRuntimeDirPath(homeDir, join), PAIRING_TOKEN_FILE_NAME);

export type RuntimeParseResult =
  | { readonly ok: true; readonly data: RuntimeFile }
  | { readonly ok: false; readonly reason: 'invalid_json' | 'invalid_schema' };

/** runtime.json 내용을 검증한다. 파일 내용이 새지 않도록 실패 시 사유 코드만 반환한다. */
export const parseRuntimeFileContent = (raw: string): RuntimeParseResult => {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'invalid_json' };
  }
  const parsed = RuntimeFileSchema.safeParse(json);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, reason: 'invalid_schema' };
};
