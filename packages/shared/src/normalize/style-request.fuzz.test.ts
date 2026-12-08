import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readFuzzConfig } from '../testing/fuzz.js';
import { sanitizeStyleRequest } from './style-request.js';

// INT-20261206-145500 FR-2c — 자연어 스타일 요청 살균 퍼징.
// 불변식: 예외 0건 · 멱등 · 부분수열(+길이 비증가) · 금지 코드포인트 0건 · \t·\n 보존.
// 금지 코드포인트 판정은 모듈 정규식을 재사용하지 않는 독립 판정기로 검사한다.

const { numRuns, seed } = readFuzzConfig();

console.log(`[fuzz] target=sanitizeStyleRequest runs=${numRuns} seed=${seed}`);

const FORBIDDEN_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x00, 0x08],
  [0x0b, 0x1f],
  [0x7f, 0x9f],
  [0xad, 0xad],
  [0x34f, 0x34f],
  [0x61c, 0x61c],
  [0x115f, 0x115f],
  [0x180e, 0x180e],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x2064],
  [0x2066, 0x206f],
  [0x2800, 0x2800],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xfeff, 0xfeff],
  [0xffa0, 0xffa0],
  [0xfff9, 0xfff9],
  [0xe0000, 0xe007f],
  [0xe0100, 0xe01ef],
];

const isForbiddenCodePoint = (codePoint: number): boolean =>
  FORBIDDEN_RANGES.some(([start, end]) => codePoint >= start && codePoint <= end);

const countForbidden = (value: string): number => {
  let hits = 0;
  for (const char of value) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (isForbiddenCodePoint(codePoint)) {
      hits += 1;
    }
  }
  return hits;
};

const isSubsequence = (candidate: string, source: string): boolean => {
  let cursor = 0;
  for (const char of candidate) {
    const found = source.indexOf(char, cursor);
    if (found === -1) {
      return false;
    }
    cursor = found + char.length;
  }
  return true;
};

const HOSTILE_PIECES = [
  '\u0000',
  '\u0001',
  '\u0008',
  '\u000b',
  '\u001b',
  '\u007f',
  '\u0085',
  '\u009f',
  '\u00ad',
  '\u034f',
  '\u061c',
  '\u115f',
  '\u180e',
  '\u200b',
  '\u200d',
  '\u200e',
  '\u200f',
  '\u202a',
  '\u202e',
  '\u2060',
  '\u2064',
  '\u2066',
  '\u2069',
  '\u206a',
  '\u206f',
  '\u2800',
  '\u3164',
  '\ufe00',
  '\ufe0f',
  '\ufeff',
  '\uffa0',
  '\ufff9',
  '\u{E0000}',
  '\u{E007F}',
  '\u{E0100}',
  '\u{E01EF}',
  '<script>alert(1)</script>',
  '**bold** `code`',
  'border: 1px solid red',
  '\t',
  '\n',
  '\r',
  '😀',
  '𝕯',
  '한글',
  'a'.repeat(200),
];

const STYLE_REQUEST = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 200 }),
  fc.array(fc.constantFrom(...HOSTILE_PIECES), { maxLength: 8 }).map((parts) => parts.join('')),
);

describe('sanitizeStyleRequest property-based fuzzing', () => {
  it('제어문자·Zero-Width·Bidi·초장문 입력에서 예외 없이 금지 코드포인트를 남기지 않는다 (①④)', () => {
    fc.assert(
      fc.property(STYLE_REQUEST, (input) => {
        let output: string;
        try {
          output = sanitizeStyleRequest(input);
        } catch {
          return false;
        }
        expect(countForbidden(output)).toBe(0);
        return true;
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('멱등이고 출력은 입력의 부분수열이며 길이가 늘지 않는다 (②③)', () => {
    fc.assert(
      fc.property(STYLE_REQUEST, (input) => {
        const output = sanitizeStyleRequest(input);
        expect(sanitizeStyleRequest(output)).toBe(output);
        expect(output.length).toBeLessThanOrEqual(input.length);
        expect(isSubsequence(output, input)).toBe(true);
        return true;
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('탭·개행은 보존하고 캐리지 리턴은 제거한다 (⑤)', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 100 }), (middle) => {
        const input = `a\tb\n${middle}c`;
        expect(sanitizeStyleRequest(input)).toBe(`a\tb\n${sanitizeStyleRequest(middle)}c`);
        expect(sanitizeStyleRequest('x\ry')).toBe('xy');
        return true;
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('고정 회귀 케이스(독립 판정기 경계값·초장문 50,000자)', () => {
    const sample = '\u0000\u0009\u000a\u000b\u007f\u00ad\u200b\u202e\u2066\ufeff\u{E0000}ok';
    const output = sanitizeStyleRequest(sample);
    expect(output).toBe('\t\nok');
    expect(countForbidden(output)).toBe(0);
    expect(sanitizeStyleRequest('')).toBe('');

    const longInput = `${'a\u200b\t'.repeat(16_666)}b`; // ≈ 50,000 code units
    const longOutput = sanitizeStyleRequest(longInput);
    expect(countForbidden(longOutput)).toBe(0);
    expect(longOutput.length).toBeLessThanOrEqual(longInput.length);
    expect(longOutput).toBe(`${'a\t'.repeat(16_666)}b`);
  });
});
