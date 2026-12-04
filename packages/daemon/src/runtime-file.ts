import { isAbsolute, join } from 'node:path';
import {
  RUNTIME_DIR_NAME,
  RUNTIME_FILE_NAME,
  RuntimeFileSchema,
  type RuntimeFile,
} from '@csspicker/shared';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';

// spec §6.4.3 · NFR-02 — ~/.csspicker 0700, runtime.json 0600, 임시 파일 → chmod → rename 원자 기록
// runtime.json 은 { pid, port, version } 만 기록하며 토큰은 pairing-token 파일에만 둔다.
export const RUNTIME_DIR_MODE = 0o700;
export const PRIVATE_FILE_MODE = 0o600;

const assertAbsoluteHome = (homeDir: string): void => {
  if (!isAbsolute(homeDir)) {
    throw new Error('homeDir must be an absolute path');
  }
};

export const runtimeDirPath = (homeDir: string): string => {
  assertAbsoluteHome(homeDir);
  return join(homeDir, RUNTIME_DIR_NAME);
};

export const runtimeFilePath = (homeDir: string): string =>
  join(runtimeDirPath(homeDir), RUNTIME_FILE_NAME);

/** `~/.csspicker` 를 0700으로 보장한다. */
export const ensureRuntimeDir = (homeDir: string, fs: FsDeps = nodeFsDeps): string => {
  const dir = runtimeDirPath(homeDir);
  fs.mkdirSync(dir, { recursive: true, mode: RUNTIME_DIR_MODE });
  fs.chmodSync(dir, RUNTIME_DIR_MODE);
  return dir;
};

/** `~/.csspicker/<fileName>` 에 0600 원자 기록한다(임시 파일 → chmod 0600 → rename). */
export const writePrivateFileAtomic = (
  homeDir: string,
  fileName: string,
  content: string,
  fs: FsDeps = nodeFsDeps,
): string => {
  const dir = ensureRuntimeDir(homeDir, fs);
  const target = join(dir, fileName);
  const tmp = join(dir, `${fileName}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(tmp, content, { encoding: 'utf8', mode: PRIVATE_FILE_MODE, flag: 'w' });
    fs.chmodSync(tmp, PRIVATE_FILE_MODE);
    fs.renameSync(tmp, target);
  } catch (error) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      // 임시 파일이 없으면 무시
    }
    throw error;
  }
  return target;
};

export const writeRuntimeFile = (
  homeDir: string,
  data: RuntimeFile,
  fs: FsDeps = nodeFsDeps,
): string => {
  const parsed = RuntimeFileSchema.safeParse(data);
  if (!parsed.success) {
    // 토큰 등 비밀 값이 오류 메시지에 섞이지 않도록 상세 issues 를 노출하지 않는다.
    throw new Error('invalid runtime file data');
  }
  return writePrivateFileAtomic(homeDir, RUNTIME_FILE_NAME, `${JSON.stringify(parsed.data)}\n`, fs);
};

/** 미존재·손상·스키마 불일치 시 null. */
export const readRuntimeFile = (homeDir: string, fs: FsDeps = nodeFsDeps): RuntimeFile | null => {
  const path = runtimeFilePath(homeDir);
  try {
    if (!fs.existsSync(path)) {
      return null;
    }
    const parsed = RuntimeFileSchema.safeParse(JSON.parse(fs.readFileSync(path, 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/** 기록된 pid 가 일치할 때만 삭제한다(다른 데몬의 파일 보호). 삭제 여부를 반환. */
export const removeRuntimeFile = (
  homeDir: string,
  pid: number,
  fs: FsDeps = nodeFsDeps,
): boolean => {
  const current = readRuntimeFile(homeDir, fs);
  if (current === null || current.pid !== pid) {
    return false;
  }
  try {
    fs.unlinkSync(runtimeFilePath(homeDir));
    return true;
  } catch {
    return false;
  }
};

export type KillFn = (pid: number, signal: 0) => unknown;

/** signal 0 으로 생존 확인. EPERM 은 프로세스가 존재하므로 살아 있음으로 본다. */
export const isPidAlive = (pid: number, kill: KillFn = (p, s) => process.kill(p, s)): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException | undefined)?.code === 'EPERM';
  }
};
