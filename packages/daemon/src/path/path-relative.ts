import { relative } from 'node:path';
import { canonicalizeWslUnc } from './path-candidates.js';

// spec §6.1.1·§6.6.6 · INT-20261206-190003 — projectRoot 기준 '/'-구분자 상대경로 정규화.
// WSL UNC 동치(`wsl.localhost` ↔ `wsl$`)를 먼저 통일하고, 구분자·Windows 드라이브 문자를 정규화한다.

const toPosixSlashes = (path: string): string => canonicalizeWslUnc(path).replace(/\\/g, '/');

const lowercaseDriveLetter = (path: string): string =>
  path.replace(/^([A-Za-z]):/, (_, drive: string) => `${drive.toLowerCase()}:`);

/** `root` 기준 `target` 의 '/'-구분자 상대경로(Windows 드라이브 문자는 소문자로 정규화). */
export const toPosixRelative = (root: string, target: string): string =>
  lowercaseDriveLetter(relative(toPosixSlashes(root), toPosixSlashes(target)).replace(/\\/g, '/'));

/** 상위 탈출 세그먼트(`..`)가 포함되는지('\\' 구분자 혼용 허용). */
export const hasParentSegment = (file: string): boolean =>
  file.replace(/\\/g, '/').split('/').includes('..');
