import { describe, expect, it } from 'vitest';
import {
  AUTH_BOOTSTRAP_PATH,
  BOOTSTRAP_TOKEN_TTL_MS,
  CLAIM_TIMEOUT_MS_DEFAULT,
  CLAIM_TOKEN_BYTES,
  DEFAULT_PORT,
  EMBED_PROXY_PREFIX,
  EMBED_SCRIPT_PATH,
  LEGACY_DEFAULT_PORT,
  LEGACY_PORT_RANGE_END,
  LLM_CONFIG_FILE_NAME,
  MAX_CHANGES_PER_ITEM,
  MAX_ITEMS_PER_REQUEST,
  MAX_NOTE_LENGTH,
  MAX_PENDING_QUEUE_SIZE,
  MAX_RAW_CSS_LENGTH,
  MAX_STYLE_PREVIEW_CONTEXT_CHILDREN,
  MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH,
  MAX_STYLE_PREVIEW_VALUE_LENGTH,
  OUTSIDE_ROOT_TTL_MS,
  PAIR_CODE_BYTES,
  PAIR_CODE_TTL_MS,
  PAIRING_TOKEN_BYTES,
  PAIRING_TOKEN_FILE_NAME,
  PORT_RANGE_END,
  STYLE_PREVIEW_CLIENT_TIMEOUT_MS,
  STYLE_PREVIEW_MAX_CONCURRENT,
  STYLE_PREVIEW_MAX_PER_MINUTE,
  STYLE_PREVIEW_UPSTREAM_TIMEOUT_MS,
} from './constants.js';

describe('shared constants (spec §6.1.10)', () => {
  it('pins the script-embed port range and bootstrap constants (INT-20261215-140847)', () => {
    expect(DEFAULT_PORT).toBe(49152);
    expect(PORT_RANGE_END).toBe(49161);
    expect(LEGACY_DEFAULT_PORT).toBe(19520);
    expect(LEGACY_PORT_RANGE_END).toBe(19529);
    expect(EMBED_PROXY_PREFIX).toBe('/__csspicker');
    expect(EMBED_SCRIPT_PATH).toBe('/inspector.js');
    expect(AUTH_BOOTSTRAP_PATH).toBe('/auth/bootstrap');
    expect(BOOTSTRAP_TOKEN_TTL_MS).toBe(15 * 60 * 1000);
  });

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

  it('pins the style preview generation limits (INT-20261224-123630 §6.1)', () => {
    expect(LLM_CONFIG_FILE_NAME).toBe('llm-config.json');
    expect(STYLE_PREVIEW_UPSTREAM_TIMEOUT_MS).toBe(8_000);
    expect(STYLE_PREVIEW_CLIENT_TIMEOUT_MS).toBe(10_000);
    expect(STYLE_PREVIEW_MAX_CONCURRENT).toBe(2);
    expect(STYLE_PREVIEW_MAX_PER_MINUTE).toBe(20);
    expect(MAX_STYLE_PREVIEW_CONTEXT_CHILDREN).toBe(12);
    expect(MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH).toBe(20);
    expect(MAX_STYLE_PREVIEW_VALUE_LENGTH).toBe(200);
  });
});
