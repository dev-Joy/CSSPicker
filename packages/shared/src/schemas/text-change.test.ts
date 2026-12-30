import { describe, expect, it } from 'vitest';
import { MAX_TEXT_CHANGE_AFTER_LENGTH, MAX_TEXT_CHANGE_BEFORE_LENGTH } from '../constants.js';
import { WARNING_CODES } from './codes.js';
import { TEXT_CHANGE_ORIGINS, TextChangeOriginSchema, TextChangeSchema } from './text-change.js';

describe('TextChangeSchema (spec §6.1.20)', () => {
  it('accepts valid before/after with list-data or unknown origin', () => {
    expect(TEXT_CHANGE_ORIGINS).toEqual(['list-data', 'unknown']);
    for (const origin of TEXT_CHANGE_ORIGINS) {
      expect(TextChangeOriginSchema.safeParse(origin).success).toBe(true);
      expect(
        TextChangeSchema.safeParse({ before: '로그인', after: '시작하기', origin }).success,
      ).toBe(true);
    }
    expect(TextChangeOriginSchema.safeParse('i18n').success).toBe(false);
    expect(WARNING_CODES).toContain('unsupported-change-kind');
  });

  it('enforces length boundaries 500/200 without truncating', () => {
    expect(
      TextChangeSchema.safeParse({
        before: 'a'.repeat(MAX_TEXT_CHANGE_BEFORE_LENGTH),
        after: 'b'.repeat(MAX_TEXT_CHANGE_AFTER_LENGTH),
        origin: 'unknown',
      }).success,
    ).toBe(true);
    expect(
      TextChangeSchema.safeParse({
        before: 'a'.repeat(MAX_TEXT_CHANGE_BEFORE_LENGTH + 1),
        after: '시작하기',
        origin: 'unknown',
      }).success,
    ).toBe(false);
    expect(
      TextChangeSchema.safeParse({
        before: '로그인',
        after: 'b'.repeat(MAX_TEXT_CHANGE_AFTER_LENGTH + 1),
        origin: 'unknown',
      }).success,
    ).toBe(false);
    expect(
      TextChangeSchema.safeParse({ before: '', after: '시작하기', origin: 'unknown' }).success,
    ).toBe(false);
    expect(
      TextChangeSchema.safeParse({ before: '로그인', after: '', origin: 'unknown' }).success,
    ).toBe(false);
  });

  it('rejects blank-only after and identical before/after', () => {
    expect(
      TextChangeSchema.safeParse({ before: '로그인', after: '   \t\n ', origin: 'unknown' }).success,
    ).toBe(false);
    const same = TextChangeSchema.safeParse({
      before: '로그인',
      after: '로그인',
      origin: 'unknown',
    });
    expect(same.success).toBe(false);
    expect(same.error?.issues[0]?.path).toEqual(['after']);
  });

  it('allows tab, newline, and emoji while rejecting carriage return and other C0/DEL control chars', () => {
    expect(
      TextChangeSchema.safeParse({
        before: '첫줄\n둘째\t줄',
        after: '🚀 시작\n하기\t!',
        origin: 'list-data',
      }).success,
    ).toBe(true);
    for (const forbidden of ['\r', '\u0000', '\u0008', '\u000b', '\u001f', '\u007f']) {
      expect(
        TextChangeSchema.safeParse({
          before: `로그인${forbidden}`,
          after: '시작하기',
          origin: 'unknown',
        }).success,
      ).toBe(false);
      expect(
        TextChangeSchema.safeParse({
          before: '로그인',
          after: `시작${forbidden}하기`,
          origin: 'unknown',
        }).success,
      ).toBe(false);
    }
  });

  it('rejects unknown keys (strict)', () => {
    expect(
      TextChangeSchema.safeParse({
        before: '로그인',
        after: '시작하기',
        origin: 'unknown',
        extra: true,
      }).success,
    ).toBe(false);
  });
});
