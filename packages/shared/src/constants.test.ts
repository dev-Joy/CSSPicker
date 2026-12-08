import { describe, expect, it } from 'vitest';
import {
  CLAIM_TIMEOUT_MS_DEFAULT,
  CLAIM_TOKEN_BYTES,
  MAX_CHANGES_PER_ITEM,
  MAX_ITEMS_PER_REQUEST,
  MAX_NOTE_LENGTH,
  MAX_PENDING_QUEUE_SIZE,
  MAX_RAW_CSS_LENGTH,
  OUTSIDE_ROOT_TTL_MS,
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

  it('pins the request-path input and queue caps (INT-20261206-130548 §6.1)', () => {
    expect(MAX_ITEMS_PER_REQUEST).toBe(100);
    expect(MAX_CHANGES_PER_ITEM).toBe(100);
    expect(MAX_NOTE_LENGTH).toBe(65_536);
    expect(MAX_RAW_CSS_LENGTH).toBe(65_536);
    expect(MAX_PENDING_QUEUE_SIZE).toBe(1_000);
    expect(OUTSIDE_ROOT_TTL_MS).toBe(600_000);
  });

  it('pins the claim token size (INT-20261206-185959)', () => {
    expect(CLAIM_TOKEN_BYTES).toBe(32);
  });
});
