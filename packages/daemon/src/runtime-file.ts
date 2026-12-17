import { isAbsolute, join } from 'node:path';
import {
  RUNTIME_DIR_NAME,
  RUNTIME_FILE_NAME,
  RuntimeFileSchema,
  type RuntimeFile,
} from '@csspicker/shared';
import { applyOwnerOnlyAcl, type AclDeps } from './file-permissions.js';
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
export const ensureRuntimeDir = async (
  homeDir: string,
  fs: FsDeps = nodeFsDeps,
): Promise<string> => {
  const dir = runtimeDirPath(homeDir);
  await fs.mkdir(dir, { recursive: true, mode: RUNTIME_DIR_MODE });
  await fs.chmod(dir, RUNTIME_DIR_MODE);
  return dir;
};

/** `~/.csspicker/<fileName>` 에 0600 원자 기록한다(임시 파일 → chmod 0600 → rename). */
export const writePrivateFileAtomic = async (
  homeDir: string,
  fileName: string,
  content: string,
  fs: FsDeps = nodeFsDeps,
  aclDeps: AclDeps = {},
): Promise<string> => {
  const dir = await ensureRuntimeDir(homeDir, fs);
  const target = join(dir, fileName);
  const tmp = join(dir, `${fileName}.${process.pid}.tmp`);
  try {
    await fs.writeFile(tmp, content, { encoding: 'utf8', mode: PRIVATE_FILE_MODE, flag: 'w' });
    await fs.chmod(tmp, PRIVATE_FILE_MODE);
    // INT-20261217-193006 FR-1 — rename 전에 임시 파일을 소유자 전용 ACL로 닫는다(win32 한정, 실패는 throw 없이 무시: server.ts 사후 루프가 재시도·경고).
    applyOwnerOnlyAcl(tmp, aclDeps);
    await fs.rename(tmp, target);
  } catch (error) {
    try {
      await fs.unlink(tmp);
    } catch {
      // 임시 파일이 없으면 무시
    }
    throw error;
  }
  return target;
};

export const writeRuntimeFile = async (
  homeDir: string,
  data: RuntimeFile,
  fs: FsDeps = nodeFsDeps,
): Promise<string> => {
  const parsed = RuntimeFileSchema.safeParse(data);
  if (!parsed.success) {
    // 토큰 등 비밀 값이 오류 메시지에 섞이지 않도록 상세 issues 를 노출하지 않는다.
    throw new Error('invalid runtime file data');
  }
  return await writePrivateFileAtomic(
    homeDir,
    RUNTIME_FILE_NAME,
    `${JSON.stringify(parsed.data)}\n`,
    fs,
  );
};

/** 미존재·손상·스키마 불일치 시 null. */
export const readRuntimeFile = async (
  homeDir: string,
  fs: FsDeps = nodeFsDeps,
): Promise<RuntimeFile | null> => {
  const path = runtimeFilePath(homeDir);
  try {
    if (!(await fs.exists(path))) {
      return null;
    }
    const parsed = RuntimeFileSchema.safeParse(JSON.parse(await fs.readFile(path, 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
};

/** 기록된 pid 가 일치할 때만 삭제한다(다른 데몬의 파일 보호). 삭제 여부를 반환. */
export const removeRuntimeFile = async (
  homeDir: string,
  pid: number,
  fs: FsDeps = nodeFsDeps,
): Promise<boolean> => {
  const current = await readRuntimeFile(homeDir, fs);
  if (current === null || current.pid !== pid) {
    return false;
  }
  try {
    await fs.unlink(runtimeFilePath(homeDir));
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
