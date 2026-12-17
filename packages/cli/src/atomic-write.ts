import { chmod, copyFile, mkdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const formatBackupTimestamp = (date: Date): string => {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
};

export type WriteAtomicOptions = {
  readonly backup?: boolean;
  readonly createParent?: boolean;
  readonly now?: () => Date;
  readonly fileMode?: number;
};

export const writeFileAtomic = async (
  filePath: string,
  content: string,
  options: WriteAtomicOptions = {},
): Promise<{ readonly backupPath?: string }> => {
  let existingMode: number | undefined;
  try {
    const stats = await stat(filePath);
    existingMode = stats.mode & 0o777;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }

  let backupPath: string | undefined;
  if (options.backup === true && existingMode !== undefined) {
    const now = options.now ?? (() => new Date());
    backupPath = `${filePath}.bak_${formatBackupTimestamp(now())}`;
    await copyFile(filePath, backupPath);
    await chmod(backupPath, existingMode);
  }

  if (options.createParent === true) {
    await mkdir(dirname(filePath), { recursive: true });
  }

  const tmpPath = `${filePath}.${process.pid}.tmp`;
  const mode = existingMode ?? options.fileMode ?? 0o644;
  try {
    await writeFile(tmpPath, content, {
      encoding: 'utf8',
      ...(existingMode === undefined && options.fileMode === undefined ? {} : { mode }),
    });
    if (existingMode !== undefined || options.fileMode !== undefined) {
      await chmod(tmpPath, mode);
    }
    await rename(tmpPath, filePath);
  } catch (error) {
    await unlink(tmpPath).catch(() => {});
    throw error;
  }

  return backupPath === undefined ? {} : { backupPath };
};
