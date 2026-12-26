import { randomBytes, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import {
  CLAIM_TOKEN_BYTES,
  PAIRING_TOKEN_BYTES,
  PAIRING_TOKEN_FILE_NAME,
  resolvePairingTokenFilePath,
} from '@csspicker/shared';
import { nodeFsDeps, type FsDeps } from './fs-deps.js';
import { assertAbsoluteHome, writePrivateFileAtomic } from './runtime-file.js';

// spec §6.1.10 · §6.4.3 — 영속 토큰 ~/.csspicker/pairing-token (0600, 32바이트 hex 64자)
export const pairingTokenFilePath = (homeDir: string): string => {
  assertAbsoluteHome(homeDir);
  return resolvePairingTokenFilePath(homeDir, join);
};

/** CSPRNG 32바이트를 hex(64자)로 인코딩한다. */
export const generatePairingToken = (): string => randomBytes(PAIRING_TOKEN_BYTES).toString('hex');

/** INT-20261206-185959 — claim 배치 소유 토큰. CSPRNG 32바이트 hex(64자). */
export const generateClaimToken = (): string => randomBytes(CLAIM_TOKEN_BYTES).toString('hex');

/** 영속 토큰을 파일 생성·회전 없이 읽기만 한다. 부재·손상·빈 값이면 null. */
export const readPairingToken = (homeDir: string, fs: FsDeps = nodeFsDeps): string | null => {
  const path = pairingTokenFilePath(homeDir);
  try {
    if (!fs.existsSync(path)) {
      return null;
    }
    const existing = fs.readFileSync(path, 'utf8').trim();
    return existing.length > 0 ? existing : null;
  } catch {
    return null;
  }
};

/**
 * 영속 토큰을 로드한다. 부재·손상이면 새로 생성해 0600 원자 기록한다.
 * `rotate: true` 면 기존 값을 덮어쓴다. 기록은 runtime-file 의 원자 기록(tmp→0600→rename)을 재사용한다.
 */
export const loadOrCreatePairingToken = async (
  homeDir: string,
  options: { readonly fs?: FsDeps; readonly rotate?: boolean } = {},
): Promise<string> => {
  const fs = options.fs ?? nodeFsDeps;
  if (options.rotate !== true) {
    const existing = readPairingToken(homeDir, fs);
    if (existing !== null) {
      return existing;
    }
  }
  const token = generatePairingToken();
  await writePrivateFileAtomic(homeDir, PAIRING_TOKEN_FILE_NAME, `${token}\n`, fs);
  return token;
};

/** 길이 선검사 후 상수 시간 비교. 어느 한쪽이 비어 있으면 false. */
export const tokensEqual = (expected: string, actual: string | undefined): boolean => {
  if (actual === undefined || expected.length === 0) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return timingSafeEqual(a, b);
};
