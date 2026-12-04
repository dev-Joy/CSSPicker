import { randomBytes, timingSafeEqual } from 'node:crypto';

// spec §6.4.3 [초안] — 32바이트 CSPRNG base64url, 기동마다 재발급
export const TOKEN_BYTES = 32;

export const generateToken = (): string => randomBytes(TOKEN_BYTES).toString('base64url');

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
