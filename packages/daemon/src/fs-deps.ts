import * as fs from 'node:fs';

// 파일 시스템 의존성 주입 지점(테스트 모의·Step 4 경로 해석 재사용).
export type FsStatsLike = {
  readonly size: number;
  readonly mode: number;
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
};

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
};
