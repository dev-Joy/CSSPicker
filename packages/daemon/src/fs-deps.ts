import * as fs from 'node:fs';
import * as fsp from 'node:fs/promises';

// 파일 시스템 의존성 주입 지점(테스트 모의·Step 4 경로 해석 재사용).
export type FsStatsLike = {
  readonly size: number;
  readonly mode: number;
  /** stale 캐시 키 구성용(§INT-20261206-130548 §6.3). */
  readonly mtimeMs: number;
  /** atomic rename·동일 크기/시각 교체 감지용. Windows 등에서 0 일 수 있다. */
  readonly ino: number;
  isFile(): boolean;
  isDirectory(): boolean;
};

export type FsDeps = {
  existsSync(path: string): boolean;
  realpathSync(path: string): string;
  readFileSync(path: string, encoding: 'utf8'): string;
  statSync(path: string): FsStatsLike;
  readlinkSync(path: string): string;
  readdirSync(path: string): string[];
  writeFileSync(
    path: string,
    data: string,
    options: { readonly encoding: 'utf8'; readonly mode?: number; readonly flag?: string },
  ): void;
  renameSync(oldPath: string, newPath: string): void;
  chmodSync(path: string, mode: number): void;
  mkdirSync(path: string, options: { readonly recursive?: boolean; readonly mode?: number }): void;
  unlinkSync(path: string): void;
  // 요청 경로 전용 비동기 메서드(동기 메서드는 기동·설정 등 비요청 경로 호환 유지).
  exists(path: string): Promise<boolean>;
  stat(path: string): Promise<FsStatsLike>;
  realpath(path: string): Promise<string>;
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  readdir(path: string): Promise<string[]>;
  readlink(path: string): Promise<string>;
  writeFile(
    path: string,
    data: string,
    options: { readonly encoding: 'utf8'; readonly mode?: number; readonly flag?: string },
  ): Promise<void>;
  rename(oldPath: string, newPath: string): Promise<void>;
  chmod(path: string, mode: number): Promise<void>;
  mkdir(
    path: string,
    options: { readonly recursive?: boolean; readonly mode?: number },
  ): Promise<void>;
  unlink(path: string): Promise<void>;
};

/** 요청 경로 모듈이 실제로 쓰는 비동기 fs 표면. */
export type AsyncFsDeps = Pick<
  FsDeps,
  'exists' | 'stat' | 'realpath' | 'readFile' | 'readdir' | 'readlink'
>;

export const nodeFsDeps: FsDeps = {
  existsSync: (path) => fs.existsSync(path),
  realpathSync: (path) => fs.realpathSync(path),
  readFileSync: (path, encoding) => fs.readFileSync(path, encoding),
  statSync: (path) => fs.statSync(path),
  readlinkSync: (path) => fs.readlinkSync(path),
  readdirSync: (path) => fs.readdirSync(path),
  writeFileSync: (path, data, options) => fs.writeFileSync(path, data, options),
  renameSync: (oldPath, newPath) => fs.renameSync(oldPath, newPath),
  chmodSync: (path, mode) => fs.chmodSync(path, mode),
  mkdirSync: (path, options) => {
    fs.mkdirSync(path, options);
  },
  unlinkSync: (path) => fs.unlinkSync(path),
  exists: async (path) => {
    try {
      await fsp.access(path);
      return true;
    } catch {
      return false;
    }
  },
  stat: (path) => fsp.stat(path),
  realpath: (path) => fsp.realpath(path),
  readFile: (path, encoding) => fsp.readFile(path, encoding),
  readdir: (path) => fsp.readdir(path),
  readlink: (path) => fsp.readlink(path),
  writeFile: (path, data, options) => fsp.writeFile(path, data, options),
  rename: (oldPath, newPath) => fsp.rename(oldPath, newPath),
  chmod: (path, mode) => fsp.chmod(path, mode),
  mkdir: async (path, options) => {
    await fsp.mkdir(path, options);
  },
  unlink: (path) => fsp.unlink(path),
};
