import { describe, expect, it } from 'vitest';
import { PROMPT_FIELD_MAX, sanitizeSegment } from './generate-prompt';

// FR-9 — 페이지 유래 문자열 정제(제어문자·개행 치환, 120자 말줄임).

describe('sanitizeSegment', () => {
  it('sanitizes segments independent of the prompt (FR-9)', () => {
    expect(sanitizeSegment(' a\n\tb  ')).toBe('a b');
    expect(sanitizeSegment('x'.repeat(PROMPT_FIELD_MAX))).toBe('x'.repeat(PROMPT_FIELD_MAX));
    expect(sanitizeSegment('x'.repeat(PROMPT_FIELD_MAX + 1))).toBe(
      `${'x'.repeat(PROMPT_FIELD_MAX - 1)}…`,
    );
  });
});
