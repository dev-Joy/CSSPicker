import { describe, expect, it } from 'vitest';
import {
  CLAIM_TIMEOUT_MS_DEFAULT,
  PAIR_CODE_BYTES,
  PAIR_CODE_TTL_MS,
  PAIRING_TOKEN_BYTES,
  PAIRING_TOKEN_FILE_NAME,
} from './constants.js';

describe('shared constants (spec §6.1.10)', () => {
  it('uses the 2 hour claim timeout', () => {
    expect(CLAIM_TIMEOUT_MS_DEFAULT).toBe(7_200_000);
  });

  it('pins the one-time pairing code and persistent token sizes', () => {
    expect(PAIR_CODE_TTL_MS).toBe(60_000);
    expect(PAIRING_TOKEN_FILE_NAME).toBe('pairing-token');
    expect(PAIRING_TOKEN_BYTES).toBe(32);
    expect(PAIR_CODE_BYTES).toBe(24);
  });
});
