import { randomBytes } from 'node:crypto';
import { PAIR_CODE_BYTES, PAIR_CODE_TTL_MS } from '@csspicker/shared';
import { tokensEqual } from './token.js';

// spec §6.4.3 · D-10 · D-21③ — 60초 1회용 페어링 코드(동시 유효 1개, 소비 즉시 폐기)
export type PairCodeStore = {
  issue(): { code: string; expiresAt: string };
  consume(code: string, now?: number): boolean;
};

export type CreatePairCodeStoreOptions = {
  readonly now: () => number;
  readonly ttlMs?: number;
  readonly random?: () => string;
  /** spec §6.3 — 연속 실패 폐기 상한(기본 5회). */
  readonly maxFailures?: number;
};

type ActiveCode = {
  readonly code: string;
  readonly expiresAtMs: number;
};

export const PAIR_CODE_MAX_FAILURES = 5;

const defaultRandom = (): string => randomBytes(PAIR_CODE_BYTES).toString('hex');

export const createPairCodeStore = (options: CreatePairCodeStoreOptions): PairCodeStore => {
  const ttlMs = options.ttlMs ?? PAIR_CODE_TTL_MS;
  const maxFailures = options.maxFailures ?? PAIR_CODE_MAX_FAILURES;
  const random = options.random ?? defaultRandom;
  let active: ActiveCode | null = null;
  let failures = 0;

  return {
    issue() {
      const issuedAt = options.now();
      active = { code: random(), expiresAtMs: issuedAt + ttlMs };
      failures = 0;
      return { code: active.code, expiresAt: new Date(active.expiresAtMs).toISOString() };
    },

    consume(code, now) {
      if (active === null) {
        return false;
      }
      const current = now ?? options.now();
      if (current >= active.expiresAtMs) {
        active = null;
        failures = 0;
        return false;
      }
      // FR-08 — 타이밍 안전 비교(tokensEqual). 길이 불일치는 예외 없이 false.
      if (!tokensEqual(active.code, code)) {
        failures += 1;
        if (failures >= maxFailures) {
          active = null;
          failures = 0;
        }
        return false;
      }
      active = null;
      failures = 0;
      return true;
    },
  };
};
