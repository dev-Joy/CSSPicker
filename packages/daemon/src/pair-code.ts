import { randomBytes } from 'node:crypto';
import { PAIR_CODE_BYTES, PAIR_CODE_TTL_MS } from '@csspicker/shared';

// spec §6.4.3 · D-10 · D-21③ — 60초 1회용 페어링 코드(동시 유효 1개, 소비 즉시 폐기)
export type PairCodeStore = {
  issue(): { code: string; expiresAt: string };
  consume(code: string, now?: number): boolean;
};

export type CreatePairCodeStoreOptions = {
  readonly now: () => number;
  readonly ttlMs?: number;
  readonly random?: () => string;
};

type ActiveCode = {
  readonly code: string;
  readonly expiresAtMs: number;
};

const defaultRandom = (): string => randomBytes(PAIR_CODE_BYTES).toString('hex');

export const createPairCodeStore = (options: CreatePairCodeStoreOptions): PairCodeStore => {
  const ttlMs = options.ttlMs ?? PAIR_CODE_TTL_MS;
  const random = options.random ?? defaultRandom;
  let active: ActiveCode | null = null;

  return {
    issue() {
      const issuedAt = options.now();
      active = { code: random(), expiresAtMs: issuedAt + ttlMs };
      return { code: active.code, expiresAt: new Date(active.expiresAtMs).toISOString() };
    },

    consume(code, now) {
      if (active === null || code.length === 0) {
        return false;
      }
      const current = now ?? options.now();
      if (current >= active.expiresAtMs) {
        active = null;
        return false;
      }
      if (active.code !== code) {
        return false;
      }
      active = null;
      return true;
    },
  };
};
