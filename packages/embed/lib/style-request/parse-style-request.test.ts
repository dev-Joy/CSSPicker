import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateSafePreviewDeclaration } from '@csspicker/shared';
import { parseStyleRequest } from './parse-style-request';

vi.mock('@csspicker/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@csspicker/shared')>();
  return {
    ...actual,
    validateSafePreviewDeclaration: vi.fn(actual.validateSafePreviewDeclaration),
  };
});

const safeSpy = vi.mocked(validateSafePreviewDeclaration);

beforeEach(() => {
  safeSpy.mockClear();
});

describe('parseStyleRequest (INT-20261218-123839 AC-01~AC-03·AC-08)', () => {
  it('parses explicit Korean property/value phrases and returns no failures (AC-01)', () => {
    expect(parseStyleRequest('배경색 토마토')).toEqual({
      declarations: [{ property: 'background-color', value: 'tomato', source: '배경색 토마토' }],
      failures: [],
    });
    expect(parseStyleRequest('모서리 8px')).toEqual({
      declarations: [{ property: 'border-radius', value: '8px', source: '모서리 8px' }],
      failures: [],
    });
  });

  it('parses multiple comma/newline separated properties and preserves parentheses commas (AC-01)', () => {
    const comma = parseStyleRequest('배경색 토마토, 모서리 8px');
    expect(comma.declarations.map((entry) => [entry.property, entry.value])).toEqual([
      ['background-color', 'tomato'],
      ['border-radius', '8px'],
    ]);
    expect(comma.failures).toEqual([]);

    const newline = parseStyleRequest('배경색 토마토\n모서리 8');
    expect(newline.declarations.map((entry) => [entry.property, entry.value])).toEqual([
      ['background-color', 'tomato'],
      ['border-radius', '8px'],
    ]);

    const rgba = parseStyleRequest('배경색 rgba(0, 0, 0, 0.2), 모서리 8px');
    expect(rgba.declarations.map((entry) => [entry.property, entry.value])).toEqual([
      ['background-color', 'rgba(0, 0, 0, 0.2)'],
      ['border-radius', '8px'],
    ]);
  });

  it('handles Korean particles, color names, hex and color functions', () => {
    expect(parseStyleRequest('배경색을 토마토로').declarations[0]).toEqual({
      property: 'background-color',
      value: 'tomato',
      source: '배경색을 토마토로',
    });
    expect(parseStyleRequest('글자색 흰색').declarations[0]?.value).toBe('white');
    expect(parseStyleRequest('글자색 #abc').declarations[0]?.value).toBe('#abc');
    expect(parseStyleRequest('글자색 hsl(210, 50%, 40%)').declarations[0]?.value).toBe(
      'hsl(210, 50%, 40%)',
    );
  });

  it('delegates relative or ambiguous phrases to the agent (AC-02·D-08)', () => {
    for (const input of [
      '더 크게',
      '조금 어둡게',
      '예쁘게',
      '적당히 둥글게',
      '가운데 정렬',
      '중앙 정렬',
    ]) {
      const result = parseStyleRequest(input);
      expect(result.declarations).toEqual([]);
      expect(result.failures).toEqual([
        { input, reason: 'relative-or-ambiguous', deferredToAgent: true },
      ]);
    }
  });

  it('only parses text-align when 글자/텍스트 정렬 is explicit (AC-02)', () => {
    expect(parseStyleRequest('글자 정렬 가운데').declarations[0]).toEqual({
      property: 'text-align',
      value: 'center',
      source: '글자 정렬 가운데',
    });
    expect(parseStyleRequest('텍스트 정렬 오른쪽').declarations[0]?.value).toBe('right');
  });

  it('does not locally apply out-of-scope layout/pseudo/at-rule requests (AC-02)', () => {
    for (const input of [
      'top 10px',
      'left 0px',
      'transform rotate(45deg)',
      'hover',
      'position absolute',
      'z-index 10',
    ]) {
      const result = parseStyleRequest(input);
      expect(result.declarations).toEqual([]);
      expect(result.failures.length).toBe(1);
    }
    const media = parseStyleRequest('@media (max-width: 600px)');
    expect(media.declarations).toEqual([]);
    expect(media.failures[0]?.reason).toBe('safety-rejected');
  });

  it('rejects dangerous syntax and disallowed CSS declarations as safety-rejected (AC-03)', () => {
    const dangerous = [
      'background-image: url(https://example.com/a.png)',
      '@import url(x)',
      'color: expression(alert(1))',
      '배경색 red; width: 10px',
      'width: 10px { color: red }',
      'color: red !important',
      'color: red }',
      'width: <script>',
      'color: "red"',
      'position: absolute',
      'z-index: 10',
      '--custom: red',
    ];
    for (const input of dangerous) {
      const result = parseStyleRequest(input);
      expect(result.declarations).toEqual([]);
      expect(result.failures.some((failure) => failure.reason === 'safety-rejected')).toBe(true);
      expect(result.failures.every((failure) => failure.deferredToAgent === false)).toBe(true);
    }
  });

  it('parses allowed CSS prop: value notation', () => {
    expect(parseStyleRequest('background-color: tomato').declarations[0]).toEqual({
      property: 'background-color',
      value: 'tomato',
      source: 'background-color: tomato',
    });
    expect(parseStyleRequest('width: 10px').declarations[0]?.value).toBe('10px');
    expect(parseStyleRequest('opacity: 0.5').declarations[0]?.value).toBe('0.5');
  });

  it('supports partial success and keeps failure details (AC-08)', () => {
    const result = parseStyleRequest('배경색 토마토, 예쁘게');
    expect(result.declarations).toEqual([
      { property: 'background-color', value: 'tomato', source: '배경색 토마토' },
    ]);
    expect(result.failures).toEqual([
      { input: '예쁘게', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);
  });

  it('supports lengths, shorthands, borders, typography, shadow, opacity and display', () => {
    const pairs = parseStyleRequest(
      [
        '안쪽 여백 8px 16px',
        '바깥 여백 -4px 8px',
        '너비 100%',
        '높이 auto',
        '테두리 2px solid 빨강',
        '테두리 두께 3px',
        '테두리 스타일 점선',
        '테두리 색 하늘색',
        '글자 크기 16',
        '글자 굵기 700',
        '그림자 0 2px 4px rgba(0, 0, 0, 0.2)',
        '투명도 50%',
        '숨기기',
        '표시 방식 block',
      ].join('\n'),
    );
    expect(pairs.failures).toEqual([]);
    const values = Object.fromEntries(
      pairs.declarations.map((entry) => [entry.property, entry.value]),
    );
    expect(values['padding']).toBe('8px 16px');
    expect(values['margin']).toBe('-4px 8px');
    expect(values['width']).toBe('100%');
    expect(values['height']).toBe('auto');
    expect(values['border']).toBe('2px solid red');
    expect(values['border-width']).toBe('3px');
    expect(values['border-style']).toBe('dotted');
    expect(values['border-color']).toBe('skyblue');
    expect(values['font-size']).toBe('16px');
    expect(values['font-weight']).toBe('700');
    expect(values['box-shadow']).toBe('0px 2px 4px rgba(0, 0, 0, 0.2)');
    expect(values['opacity']).toBe('50%');
    // display는 마지막 값이 우선한다.
    expect(values['display']).toBe('block');
  });

  it('rejects margin auto, negative padding and unsupported units', () => {
    const result = parseStyleRequest('바깥 여백 auto, 안쪽 여백 -4px, 너비 10pt');
    expect(result.declarations).toEqual([]);
    expect(result.failures.every((failure) => failure.reason === 'invalid-value')).toBe(true);
  });

  it('applies last-wins for duplicate properties', () => {
    const result = parseStyleRequest('배경색 토마토, 배경색 파랑');
    expect(result.declarations).toEqual([
      { property: 'background-color', value: 'blue', source: '배경색 파랑' },
    ]);
  });

  it('classifies unsupported, unresolved and invalid values without silently dropping them', () => {
    const result = parseStyleRequest('배경색 없는색, 너비 10pt, 모서리');
    expect(result.declarations).toEqual([]);
    expect(result.failures.map((failure) => failure.reason)).toEqual([
      'unresolved-value',
      'invalid-value',
      'unresolved-value',
    ]);
    expect(result.failures[0]?.deferredToAgent).toBe(true);
    expect(result.failures[1]?.deferredToAgent).toBe(false);
  });

  it('treats empty input as declarations 0 and failures 0 (spec §7)', () => {
    expect(parseStyleRequest('')).toEqual({ declarations: [], failures: [] });
    expect(parseStyleRequest('   ')).toEqual({ declarations: [], failures: [] });
    expect(parseStyleRequest(',,\n')).toEqual({ declarations: [], failures: [] });
  });

  it('calls validateSafePreviewDeclaration for every emitted declaration (AC-03)', () => {
    safeSpy.mockClear();
    const result = parseStyleRequest('배경색 토마토, 모서리 8px');
    expect(result.declarations).toHaveLength(2);
    expect(safeSpy).toHaveBeenCalledWith('background-color', 'tomato');
    expect(safeSpy).toHaveBeenCalledWith('border-radius', '8px');
  });
});
