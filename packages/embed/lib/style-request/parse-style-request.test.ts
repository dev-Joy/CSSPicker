import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validateSafePreviewDeclaration } from '@csspicker/shared';
import { parseStyleRequest } from './parse-style-request';
import {
  BASE_REQUESTS,
  EXTRA_REQUESTS,
  UNSEEN_REQUESTS,
  type StyleRequestCase,
} from '../testing/style-request-corpus';
import { STYLE_REQUEST_FAILURE_GUIDES, STYLE_REQUEST_PLACEHOLDER } from './style-request-guides';
import { STYLE_REQUEST_SUGGESTIONS } from './suggestions';

vi.mock('@csspicker/shared', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@csspicker/shared')>();
  return {
    ...actual,
    validateSafePreviewDeclaration: vi.fn(actual.validateSafePreviewDeclaration),
  };
});

/** 지금 화면의 기본 상태에 바로 적용되는 선언. */
const defaultsOf = ({ declarations }: ReturnType<typeof parseStyleRequest>) =>
  declarations.filter(({ state }) => state === undefined);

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
    for (const input of ['더 크게', '조금 어둡게', '예쁘게', '적당히 둥글게']) {
      const result = parseStyleRequest(input);
      expect(result.declarations).toEqual([]);
      expect(result.failures).toEqual([
        { input, reason: 'relative-or-ambiguous', deferredToAgent: true },
      ]);
    }
  });

  it('only parses text-align when 글자/텍스트 정렬 is explicit (AC-02)', () => {
    for (const input of ['가운데 정렬', '중앙 정렬', '가운데 정렬!']) {
      const result = parseStyleRequest(input);
      expect(result.declarations.map(({ property, value }) => [property, value])).toEqual([
        ['text-align', 'center'],
      ]);
      expect(result.failures).toEqual([]);
    }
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
    expect(parseStyleRequest('color: "red"').declarations).toEqual([
      { property: 'color', value: 'red', source: 'color: "red"' },
    ]);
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

  it('parses space-separated multi-property requests (이슈 예시)', () => {
    const result = parseStyleRequest('글자색 흰색 버튼색 파랗게 모서리 각지게');
    expect(result.failures).toEqual([]);
    expect(result.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'background-color', value: 'blue', source: '버튼색 파랗게' },
      { property: 'border-radius', value: '0px', source: '모서리 각지게' },
    ]);
  });

  it('parses natural sentences with property particles and trailing connectors', () => {
    const sentence = parseStyleRequest('글자색은 흰색으로 하고 버튼색은 파랗게 모서리는 각지게');
    expect(sentence.failures).toEqual([]);
    expect(sentence.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색은 흰색으로 하고' },
      { property: 'background-color', value: 'blue', source: '버튼색은 파랗게' },
      { property: 'border-radius', value: '0px', source: '모서리는 각지게' },
    ]);

    for (const input of [
      '글자색은 흰색으로 하고 버튼색은 파랗게 모서리는 각지게',
      '글자색은 흰색으로 하고, 버튼색은 파랗게, 모서리는 각지게',
      '글자색을 흰색으로 버튼색을 파랗게 모서리를 각지게',
    ]) {
      const result = parseStyleRequest(input);
      expect(result.failures).toEqual([]);
      expect(
        Object.fromEntries(result.declarations.map((entry) => [entry.property, entry.value])),
      ).toEqual({
        color: 'white',
        'background-color': 'blue',
        'border-radius': '0px',
      });
    }
  });

  it('supports button color keyword variants', () => {
    for (const keyword of ['버튼색', '버튼 색', '버튼색상', '버튼 색상']) {
      const result = parseStyleRequest(`${keyword} 파랗게`);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toEqual([
        { property: 'background-color', value: 'blue', source: `${keyword} 파랗게` },
      ]);
    }
  });

  it('supports square border-radius keywords', () => {
    for (const value of ['각지게', '각진', '각진게', '직각']) {
      const result = parseStyleRequest(`모서리 ${value}`);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toEqual([
        { property: 'border-radius', value: '0px', source: `모서리 ${value}` },
      ]);
    }
  });

  it('supports conjugated Korean color keywords', () => {
    const cases: readonly (readonly [string, string])[] = [
      ['파랗게', 'blue'],
      ['파랗다', 'blue'],
      ['파래', 'blue'],
      ['빨갛게', 'red'],
      ['빨갛다', 'red'],
      ['빨개', 'red'],
      ['노랗게', 'yellow'],
      ['노랗다', 'yellow'],
      ['하얗게', 'white'],
      ['하얗다', 'white'],
      ['하얀', 'white'],
      ['하얀색', 'white'],
      ['까맣게', 'black'],
      ['까맣다', 'black'],
      ['까만색', 'black'],
      ['검게', 'black'],
      ['검다', 'black'],
    ];
    for (const [keyword, expected] of cases) {
      const result = parseStyleRequest(`글자색 ${keyword}`);
      expect(result.failures).toEqual([]);
      expect(result.declarations[0]?.value).toBe(expected);
    }
  });

  it('strips trailing request verbs including spacing variants', () => {
    const cases: readonly (readonly [string, string])[] = [
      ['글자색 흰색으로 바꿔줘', 'white'],
      ['글자색 하얀색으로 바꿔 주세요', 'white'],
      ['글자색 파랗게 바꿔', 'blue'],
      ['배경색 토마토로 변경해줘', 'tomato'],
      ['배경색 빨강 변경해 주세요', 'red'],
      ['배경색 파랑으로 변경해', 'blue'],
      ['모서리 각지게 바꿔줘', '0px'],
      ['모서리 각진게 변경해주세요', '0px'],
    ];
    for (const [input, expected] of cases) {
      const result = parseStyleRequest(input);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toHaveLength(1);
      expect(result.declarations[0]?.value).toBe(expected);
    }
  });

  it('strips trailing connectors including combined 으로/로', () => {
    const cases: readonly (readonly [string, string])[] = [
      ['글자색 흰색으로 하고', 'white'],
      ['글자색 흰색이고', 'white'],
      ['글자색 흰색이며', 'white'],
      ['글자색 흰색이랑', 'white'],
      ['글자색 흰색와', 'white'],
      ['글자색 흰색과', 'white'],
      ['글자색 흰색 그리고', 'white'],
      ['글자색 흰색 및', 'white'],
    ];
    for (const [input, expected] of cases) {
      const result = parseStyleRequest(input);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toHaveLength(1);
      expect(result.declarations[0]?.value).toBe(expected);
    }
  });

  it('parses multiple properties combined with request verbs and connectors', () => {
    const result = parseStyleRequest('글자색 흰색으로 바꿔줘 모서리 각지게 변경해주세요');
    expect(result.failures).toEqual([]);
    expect(result.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색으로 바꿔줘' },
      { property: 'border-radius', value: '0px', source: '모서리 각지게 변경해주세요' },
    ]);
  });

  it('does not split inside multi-word property keywords', () => {
    const result = parseStyleRequest(
      '글자 크기 16 모서리 둥글기 8px 테두리 스타일 점선 테두리 두께 3px 테두리 색 하늘색 안쪽 여백 8px 16px',
    );
    expect(result.failures).toEqual([]);
    expect(result.declarations.map((entry) => [entry.property, entry.value])).toEqual([
      ['font-size', '16px'],
      ['border-radius', '8px'],
      ['border-style', 'dotted'],
      ['border-width', '3px'],
      ['border-color', 'skyblue'],
      ['padding', '8px 16px'],
    ]);

    const withParticles = parseStyleRequest(
      '글자 크기는 16 테두리 스타일은 점선 테두리 두께는 3px',
    );
    expect(withParticles.failures).toEqual([]);
    expect(withParticles.declarations.map((entry) => [entry.property, entry.value])).toEqual([
      ['font-size', '16px'],
      ['border-style', 'dotted'],
      ['border-width', '3px'],
    ]);
  });

  it('preserves parentheses content when splitting space-separated properties', () => {
    const rgba = parseStyleRequest('글자색 rgba(0, 0, 0, 0.2) 모서리 각지게');
    expect(rgba.failures).toEqual([]);
    expect(rgba.declarations).toEqual([
      { property: 'color', value: 'rgba(0, 0, 0, 0.2)', source: '글자색 rgba(0, 0, 0, 0.2)' },
      { property: 'border-radius', value: '0px', source: '모서리 각지게' },
    ]);

    const shadow = parseStyleRequest('그림자 0 2px 4px rgba(0, 0, 0, 0.2) 모서리 8px');
    expect(shadow.failures).toEqual([]);
    expect(shadow.declarations.map((entry) => [entry.property, entry.value])).toEqual([
      ['box-shadow', '0px 2px 4px rgba(0, 0, 0, 0.2)'],
      ['border-radius', '8px'],
    ]);
  });

  it('supports mixed comma, newline and space-separated requests', () => {
    const result = parseStyleRequest('글자색 흰색, 버튼색 파랗게\n모서리 각지게, 안쪽 여백 8px');
    expect(result.failures).toEqual([]);
    expect(result.declarations.map((entry) => [entry.property, entry.value])).toEqual([
      ['color', 'white'],
      ['background-color', 'blue'],
      ['border-radius', '0px'],
      ['padding', '8px'],
    ]);
  });

  it('applies last-wins across space-separated duplicate properties', () => {
    const result = parseStyleRequest('배경색 토마토 버튼색 파랗게 모서리 각지게 모서리 4px');
    expect(result.failures).toEqual([]);
    expect(result.declarations).toEqual([
      { property: 'background-color', value: 'blue', source: '버튼색 파랗게' },
      { property: 'border-radius', value: '4px', source: '모서리 4px' },
    ]);
  });

  it('keeps ambiguous leading tokens as a single phrase without splitting', () => {
    const ambiguous = parseStyleRequest('예쁘게 모서리 8px');
    expect(ambiguous.declarations).toEqual([]);
    expect(ambiguous.failures).toEqual([
      { input: '예쁘게 모서리 8px', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);

    const cssNotation = parseStyleRequest('color: red 모서리 8px');
    expect(cssNotation.declarations).toEqual([]);
    expect(cssNotation.failures).toHaveLength(1);
  });

  it('keeps a single phrase when the first token is not a property keyword (FR-1)', () => {
    const visited = parseStyleRequest('방문하면 배경색 빨강');
    expect(visited.declarations).toEqual([]);
    expect(visited.failures).toEqual([
      { input: '방문하면 배경색 빨강', reason: 'unresolved-value', deferredToAgent: true },
    ]);

    const valueOnly = parseStyleRequest('흰색으로 바꿔줘');
    expect(valueOnly.declarations).toEqual([]);
    expect(valueOnly.failures).toEqual([
      { input: '흰색으로 바꿔줘', reason: 'unresolved-value', deferredToAgent: true },
    ]);
  });

  it('strips particles, request verbs and trailing punctuation per phrase (AC-5)', () => {
    const single = parseStyleRequest('글자색을 흰색으로 바꿔줘.');
    expect(single.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색을 흰색으로 바꿔줘.' },
    ]);
    expect(single.failures).toEqual([]);

    const multi = parseStyleRequest('글자색 흰색이고 버튼색 파랗게 해줘!');
    expect(multi.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색이고' },
      { property: 'background-color', value: 'blue', source: '버튼색 파랗게 해줘!' },
    ]);
    expect(multi.failures).toEqual([]);

    const subjectParticle = parseStyleRequest('글자색이 흰색');
    expect(subjectParticle.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색이 흰색' },
    ]);
    expect(subjectParticle.failures).toEqual([]);

    const additiveParticle = parseStyleRequest('버튼색도 파랗게');
    expect(additiveParticle.declarations).toEqual([
      { property: 'background-color', value: 'blue', source: '버튼색도 파랗게' },
    ]);
    expect(additiveParticle.failures).toEqual([]);
  });

  it('applies valid phrases and reports failing phrases with their own reasons (AC-8)', () => {
    const invalid = parseStyleRequest('글자색 흰색 모서리 -4px');
    expect(invalid.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
    ]);
    expect(invalid.failures).toEqual([
      { input: '모서리 -4px', reason: 'invalid-value', deferredToAgent: false },
    ]);

    const unresolved = parseStyleRequest('글자색 흰색 버튼색 무지개');
    expect(unresolved.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
    ]);
    expect(unresolved.failures).toEqual([
      { input: '버튼색 무지개', reason: 'unresolved-value', deferredToAgent: true },
    ]);
  });

  it('splits ambiguous, out-of-scope and implicit display candidates after valid prefixes', () => {
    const ambiguous = parseStyleRequest('글자색 흰색 예쁘게 모서리 8px');
    expect(ambiguous.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
    expect(ambiguous.failures).toEqual([
      { input: '예쁘게', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);

    const multiWordAmbiguous = parseStyleRequest('글자색 흰색 가운데 정렬 모서리 8px');
    expect(multiWordAmbiguous.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
    expect(multiWordAmbiguous.failures).toEqual([
      { input: '가운데 정렬', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);

    const outOfScope = parseStyleRequest('글자색 흰색 top 10px 모서리 8px');
    expect(outOfScope.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
    expect(outOfScope.failures).toEqual([
      { input: 'top 10px', reason: 'unsupported-property', deferredToAgent: true },
    ]);

    const implicitDisplay = parseStyleRequest('글자색 흰색 숨기기 모서리 8px');
    expect(implicitDisplay.failures).toEqual([]);
    expect(implicitDisplay.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'display', value: 'none', source: '숨기기' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
  });

  it('keeps multi-token ambiguous expressions intact and ignores token-end punctuation', () => {
    const longerAmbiguous = parseStyleRequest('글자색 흰색 더 어둡게 모서리 8px');
    expect(longerAmbiguous.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
    expect(longerAmbiguous.failures).toEqual([
      { input: '더 어둡게', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);

    const punctuatedAmbiguous = parseStyleRequest('글자색 흰색 예쁘게! 모서리 8px');
    expect(punctuatedAmbiguous.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
    expect(punctuatedAmbiguous.failures).toEqual([
      { input: '예쁘게!', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);

    const punctuatedMultiWord = parseStyleRequest('글자색 흰색 가운데 정렬! 모서리 8px');
    expect(punctuatedMultiWord.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
    expect(punctuatedMultiWord.failures).toEqual([
      { input: '가운데 정렬!', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);
  });

  it('does not split out-of-scope values inside a valid property phrase', () => {
    const result = parseStyleRequest('표시 방식 flex');
    expect(result.failures).toEqual([]);
    expect(result.declarations).toEqual([
      { property: 'display', value: 'flex', source: '표시 방식 flex' },
    ]);
  });

  it('ignores trailing sentence punctuation on request inputs', () => {
    expect(parseStyleRequest('글자색 흰색.').declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색.' },
    ]);
    expect(parseStyleRequest('모서리 각지게!').declarations).toEqual([
      { property: 'border-radius', value: '0px', source: '모서리 각지게!' },
    ]);
    expect(parseStyleRequest('글자색 흰색으로 바꿔줘.').declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색으로 바꿔줘.' },
    ]);
    const mixed = parseStyleRequest('글자색 흰색, 모서리 8px.');
    expect(mixed.failures).toEqual([]);
    expect(mixed.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px.' },
    ]);
    expect(parseStyleRequest('투명도 0.5.').declarations).toEqual([
      { property: 'opacity', value: '0.5', source: '투명도 0.5.' },
    ]);
    expect(parseStyleRequest('숨기기?').declarations).toEqual([
      { property: 'display', value: 'none', source: '숨기기?' },
    ]);
  });

  it('checks dangerous syntax on the whole chunk before splitting', () => {
    const semicolon = parseStyleRequest('글자색 흰색; 버튼색 파랗게');
    expect(semicolon.declarations).toEqual([]);
    expect(semicolon.failures).toEqual([
      { input: '글자색 흰색; 버튼색 파랗게', reason: 'safety-rejected', deferredToAgent: false },
    ]);

    const url = parseStyleRequest('글자색 흰색 버튼색 파랗게 url(x)');
    expect(url.declarations).toEqual([]);
    expect(url.failures).toEqual([
      {
        input: '글자색 흰색 버튼색 파랗게 url(x)',
        reason: 'safety-rejected',
        deferredToAgent: false,
      },
    ]);
  });

  it('rejects the whole request when safe and dangerous segments are mixed', () => {
    const mixedComma = parseStyleRequest('글자색 흰색, width: 10px;');
    expect(mixedComma.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'width', value: '10px', source: 'width: 10px' },
    ]);
    expect(mixedComma.failures).toEqual([]);

    const mixedSpace = parseStyleRequest('글자색 흰색 버튼색 파랗게 color: red !important');
    expect(mixedSpace.declarations).toEqual([]);
    expect(mixedSpace.failures).toEqual([
      {
        input: '글자색 흰색 버튼색 파랗게 color: red !important',
        reason: 'safety-rejected',
        deferredToAgent: false,
      },
    ]);

    const mixedNewline = parseStyleRequest('모서리 각지게\nwidth: 10px { color: red }');
    expect(mixedNewline.declarations).toEqual([]);
    expect(mixedNewline.failures).toEqual([
      {
        input: '모서리 각지게\nwidth: 10px { color: red }',
        reason: 'safety-rejected',
        deferredToAgent: false,
      },
    ]);
  });

  it('validates every declaration emitted from a space-separated request', () => {
    safeSpy.mockClear();
    const result = parseStyleRequest('글자색 흰색 버튼색 파랗게 모서리 각지게');
    expect(result.declarations).toHaveLength(3);
    expect(safeSpy).toHaveBeenCalledTimes(3);
    expect(safeSpy).toHaveBeenCalledWith('color', 'white');
    expect(safeSpy).toHaveBeenCalledWith('background-color', 'blue');
    expect(safeSpy).toHaveBeenCalledWith('border-radius', '0px');
  });

  it('AC-13: absorbs the state-modifier tail into one deferred failure', () => {
    const hover = parseStyleRequest('배경색 빨강 호버 시 배경색 파랑');
    expect(defaultsOf(hover)).toEqual([
      { property: 'background-color', value: 'red', source: '배경색 빨강' },
    ]);
    expect(hover.declarations).toContainEqual({
      property: 'background-color',
      value: 'blue',
      source: '호버 시 배경색 파랑',
      state: 'hover',
    });
    expect(hover.failures).toEqual([]);

    const english = parseStyleRequest('글자색 흰색 hover 배경색 파랑 모서리 각지게');
    expect(english.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
    ]);
    expect(english.failures).toEqual([
      {
        input: 'hover 배경색 파랑 모서리 각지게',
        reason: 'unsupported-property',
        deferredToAgent: true,
      },
    ]);
  });

  it.each(['마우스 오버', '마우스오버', '포커스', 'focus', 'active', '클릭'])(
    'AC-13: absorbs the tail after state modifier "%s"',
    (modifier) => {
      const result = parseStyleRequest(`배경색 빨강 ${modifier} 배경색 파랑`);
      expect(result.declarations).toEqual([
        { property: 'background-color', value: 'red', source: '배경색 빨강' },
      ]);
      expect(result.failures).toEqual([
        {
          input: `${modifier} 배경색 파랑`,
          reason: 'unsupported-property',
          deferredToAgent: true,
        },
      ]);
    },
  );

  it.each([':hover', ':focus', ':active', '(hover)', 'hover-시'])(
    'AC-13: absorbs the tail after punctuated or compact state modifier "%s"',
    (modifier) => {
      const result = parseStyleRequest(`배경색 빨강 ${modifier} 배경색 파랑`);
      expect(result.declarations).toEqual([
        { property: 'background-color', value: 'red', source: '배경색 빨강' },
      ]);
      expect(result.failures).toEqual([
        {
          input: `${modifier} 배경색 파랑`,
          reason: 'unsupported-property',
          deferredToAgent: true,
        },
      ]);
    },
  );

  it.each([
    ['눌렀을 때', 'active'],
    ['눌렀을때', 'active'],
    ['누르면', 'active'],
    ['호버시', 'hover'],
  ])('INT-20261225-011034: %s 뒤의 값은 %s 상태에만 쓴다', (modifier, state) => {
    const result = parseStyleRequest(`배경색 빨강 ${modifier} 배경색 파랑`);
    expect(defaultsOf(result)).toEqual([
      { property: 'background-color', value: 'red', source: '배경색 빨강' },
    ]);
    expect(result.declarations.filter((entry) => entry.state !== undefined)).toEqual([
      {
        property: 'background-color',
        value: 'blue',
        source: `${modifier} 배경색 파랑`,
        state,
      },
    ]);
    expect(result.failures).toEqual([]);
  });

  it('AC-13: absorbs a parenthesized state modifier containing spaces', () => {
    const result = parseStyleRequest('배경색 빨강 (호버 시) 글자색 흰색');
    expect(result.declarations).toEqual([
      { property: 'background-color', value: 'red', source: '배경색 빨강' },
    ]);
    expect(result.failures).toEqual([
      { input: '(호버 시) 글자색 흰색', reason: 'unsupported-property', deferredToAgent: true },
    ]);
  });

  it('AC-13: does not treat an ASCII word that merely starts with a state keyword as a modifier', () => {
    const result = parseStyleRequest('글자색 흰색 hovered');
    expect(result.declarations).toEqual([]);
    expect(result.failures).toEqual([
      { input: '글자색 흰색 hovered', reason: 'unresolved-value', deferredToAgent: true },
    ]);
  });

  it('AC-13: reports a state tail without a property as a failure', () => {
    const result = parseStyleRequest('배경색 빨강 호버 시 더 밝게');
    expect(defaultsOf(result)).toEqual([
      { property: 'background-color', value: 'red', source: '배경색 빨강' },
    ]);
    expect(result.declarations).toHaveLength(1);
    expect(result.failures).toMatchObject([
      { input: '호버 시 더 밝게', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);
  });

  it('AC-13: keeps the whole chunk as one failure when the prefix cannot emit', () => {
    const result = parseStyleRequest('배경색 호버 시 파랑');
    expect(result.declarations).toEqual([]);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.input).toBe('배경색 호버 시 파랑');
  });

  it('AC-14: keeps leading-state requests and other chunks unaffected', () => {
    const leading = parseStyleRequest('호버 시 배경색 빨강');
    expect(defaultsOf(leading)).toEqual([]);
    expect(leading.failures).toEqual([]);

    // 표시 없는 뒷말은 어느 상태인지 추측하지 않는다(INT-20261225-011034 FR-6).
    const chunked = parseStyleRequest('배경색 빨강 호버 시 글자색 흰색, 모서리 각지게');
    expect(defaultsOf(chunked)).toEqual([
      { property: 'background-color', value: 'red', source: '배경색 빨강' },
    ]);
    expect(chunked.failures).toMatchObject([
      { input: '모서리 각지게', reason: 'state-unclear', deferredToAgent: true },
    ]);

    const outOfScope = parseStyleRequest('글자색 흰색 top 10px 모서리 8px');
    expect(outOfScope.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자색 흰색' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
    expect(outOfScope.failures).toHaveLength(1);
    expect(outOfScope.failures[0]?.input).toBe('top 10px');
  });

  type ParsedResult = ReturnType<typeof parseStyleRequest>;

  const expectNoBlueAndDeferredBlue = (result: ParsedResult): void => {
    const backgrounds = result.declarations.filter(
      (declaration) => declaration.property === 'background-color',
    );
    expect(backgrounds.length).toBeLessThanOrEqual(1);
    for (const declaration of backgrounds) {
      expect(declaration.value).toBe('red');
    }
    expect(result.declarations.some((declaration) => declaration.value === 'blue')).toBe(false);
    expect(
      result.failures.some((failure) => failure.input.includes('파랑') && failure.deferredToAgent),
    ).toBe(true);
  };

  it('AC-15: defers from the first unresolved segment to the end of the chunk', () => {
    expect(parseStyleRequest('글자색 흰색 배경색 빨강 뿅뿅 배경색 파랑')).toEqual({
      declarations: [{ property: 'color', value: 'white', source: '글자색 흰색' }],
      failures: [
        {
          input: '배경색 빨강 뿅뿅 배경색 파랑',
          reason: 'unresolved-value',
          deferredToAgent: true,
        },
      ],
    });
    expect(parseStyleRequest('글자색 흰색 배경색 빨강 터치하면 배경색 파랑')).toEqual({
      declarations: [
        { property: 'color', value: 'white', source: '글자색 흰색' },
        { property: 'background-color', value: 'red', source: '배경색 빨강' },
      ],
      failures: [
        { input: '터치하면 배경색 파랑', reason: 'unsupported-property', deferredToAgent: true },
      ],
    });
    expect(parseStyleRequest('배경색 빨강 disabled 배경색 파랑')).toEqual({
      declarations: [{ property: 'background-color', value: 'red', source: '배경색 빨강' }],
      failures: [
        { input: 'disabled 배경색 파랑', reason: 'unsupported-property', deferredToAgent: true },
      ],
    });
    expect(parseStyleRequest('배경색 빨강 뿅뿅 배경색 파랑')).toEqual({
      declarations: [],
      failures: [
        {
          input: '배경색 빨강 뿅뿅 배경색 파랑',
          reason: 'unresolved-value',
          deferredToAgent: true,
        },
      ],
    });
    expect(parseStyleRequest('모서리 -4px 글자색 흰색')).toEqual({
      declarations: [],
      failures: [
        { input: '모서리 -4px 글자색 흰색', reason: 'invalid-value', deferredToAgent: true },
      ],
    });
  });

  it.each([
    '배경색 빨강:hover 배경색 파랑',
    '배경색 빨강 [hover] 배경색 파랑',
    '배경색 빨강 ：hover 배경색 파랑',
    '배경색 빨강 ｈｏｖｅｒ 배경색 파랑',
    '배경색 빨강 「호버」 시 배경색 파랑',
    '배경색 빨강 mouseover 배경색 파랑',
    '배경색 빨강 누를 때 배경색 파랑',
  ])('AC-16: never applies the post-state value and keeps declarations safe for "%s"', (input) => {
    const result = parseStyleRequest(input);
    expect(result.declarations.some((declaration) => declaration.value === 'blue')).toBe(false);
    for (const declaration of result.declarations) {
      expect(declaration).toMatchObject({ property: 'background-color', value: 'red' });
      expect(validateSafePreviewDeclaration(declaration.property, declaration.value).ok).toBe(true);
    }
    expect(
      result.failures.some((failure) => failure.input.includes('파랑') && failure.deferredToAgent),
    ).toBe(true);
  });

  it.each(['[hover]', '：hover', 'ｈｏｖｅｒ', '「호버」 시', 'mouseover', '누를 때'])(
    'AC-16: absorbs the tail after normalized state modifier "%s" with original text',
    (modifier) => {
      expect(parseStyleRequest(`배경색 빨강 ${modifier} 배경색 파랑`)).toEqual({
        declarations: [{ property: 'background-color', value: 'red', source: '배경색 빨강' }],
        failures: [
          {
            input: `${modifier} 배경색 파랑`,
            reason: 'unsupported-property',
            deferredToAgent: true,
          },
        ],
      });
    },
  );

  it('AC-16: splits a state modifier attached to the value token', () => {
    expect(parseStyleRequest('배경색 빨강:hover 배경색 파랑')).toEqual({
      declarations: [{ property: 'background-color', value: 'red', source: '배경색 빨강' }],
      failures: [
        { input: ':hover 배경색 파랑', reason: 'unsupported-property', deferredToAgent: true },
      ],
    });
  });

  it.each([
    '：hover',
    '[hover]',
    'ｈｏｖｅｒ',
    'hovered',
    'on-hover',
    'onhover',
    'mouseover',
    'mouse over',
    'pressed',
    'visited',
    'disabled',
    'activated',
    'hover2',
    '누를 때',
    '누를때',
    '터치하면',
    '탭하면',
    '오버 시',
    '비활성 시',
    '선택되면',
    '커서 올리면',
    '빨강:hover',
    'a:hover',
    '&:hover',
    '빨강(hover)',
    '*hover*',
    '/hover',
    '「호버」',
    '‘호버’',
    '뿅뿅',
    '무지개',
  ])('AC-17: never applies the value after "%s"', (modifier) => {
    const input = modifier.startsWith('빨강')
      ? `배경색 ${modifier} 배경색 파랑`
      : `배경색 빨강 ${modifier} 배경색 파랑`;
    expectNoBlueAndDeferredBlue(parseStyleRequest(input));
  });

  it.each([
    '빨강hover',
    '빨강-hover',
    '（hover）',
    'ＨＯＶＥＲ',
    '호버된',
    '롤오버',
    '눌렀을 경우',
    '예쁘게 뿅뿅',
    'top 뿅뿅',
    '숨기기호버',
    '/',
    'active-color',
  ])('AC-17: fails closed for adversarial token "%s"', (modifier) => {
    const input = modifier.startsWith('빨강')
      ? `배경색 ${modifier} 배경색 파랑`
      : `배경색 빨강 ${modifier} 배경색 파랑`;
    expectNoBlueAndDeferredBlue(parseStyleRequest(input));
  });

  it('AC-17: fails closed across multiple properties after an unknown modifier', () => {
    const result = parseStyleRequest('글자색 흰색 배경색 빨강 롤오버 배경색 파랑 모서리 각지게');
    expect(
      result.declarations.some((declaration) => declaration.property === 'border-radius'),
    ).toBe(false);
    expect(result.declarations.some((declaration) => declaration.value === 'blue')).toBe(false);
  });

  it.each([
    '배경색 빨강 예쁘게 constructor 배경색 파랑',
    '배경색 빨강 예쁘게 __proto__ 배경색 파랑',
    '배경색 빨강 예쁘게 valueOf 배경색 파랑',
    '배경색 빨강 top hasOwnProperty 배경색 파랑',
    '배경색 빨강 예쁘게 10hov 배경색 파랑',
    '배경색 빨강 top 10hov 배경색 파랑',
  ])('AC-17: does not treat prototype keys or unknown units as clean values in "%s"', (input) => {
    expectNoBlueAndDeferredBlue(parseStyleRequest(input));
  });

  it('FR-12: rejects prototype keys as dictionary values', () => {
    expect(parseStyleRequest('모서리 constructor')).toEqual({
      declarations: [],
      failures: [
        { input: '모서리 constructor', reason: 'unresolved-value', deferredToAgent: true },
      ],
    });
  });
});

describe('parseStyleRequest (INT-20261224-123629 AC-1~AC-5)', () => {
  it('AC-1: parses the representative Korean compound sentence synchronously with zero failures', () => {
    safeSpy.mockClear();
    const result = parseStyleRequest('글자 하얗고 버튼 파랗고 모서리 각지게');
    expect(result.failures).toEqual([]);
    expect(result.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자 하얗고' },
      { property: 'background-color', value: 'blue', source: '버튼 파랗고' },
      { property: 'border-radius', value: '0px', source: '모서리 각지게' },
    ]);
    expect(safeSpy).toHaveBeenCalledWith('color', 'white');
    expect(safeSpy).toHaveBeenCalledWith('background-color', 'blue');
    expect(safeSpy).toHaveBeenCalledWith('border-radius', '0px');
  });

  it('AC-2: normalizes ㅎ-irregular stems and connective/adverbial/adnominal endings', () => {
    const cases: readonly (readonly [string, string])[] = [
      ['하얗고', 'white'],
      ['하얗며', 'white'],
      ['하얗는데', 'white'],
      ['하얀', 'white'],
      ['하얘', 'white'],
      ['하얘지게', 'white'],
      ['빨갛고', 'red'],
      ['빨갛며', 'red'],
      ['빨갛는데', 'red'],
      ['빨간', 'red'],
      ['빨개', 'red'],
      ['파랗고', 'blue'],
      ['파랗며', 'blue'],
      ['파랗는데', 'blue'],
      ['파란', 'blue'],
      ['파래', 'blue'],
      ['노랗고', 'yellow'],
      ['노랗며', 'yellow'],
      ['노랗는데', 'yellow'],
      ['노란', 'yellow'],
      ['노래', 'yellow'],
      ['까맣고', 'black'],
      ['까맣며', 'black'],
      ['까맣는데', 'black'],
      ['까만', 'black'],
      ['까매', 'black'],
      ['검으며', 'black'],
      ['남색으로', 'navy'],
      ['밤색으로', 'maroon'],
      ['파란색으로', 'blue'],
      ['초록색로', 'green'],
      ['투명하게', 'transparent'],
    ];
    for (const [token, expected] of cases) {
      const result = parseStyleRequest(`배경색 ${token}`);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toEqual([
        { property: 'background-color', value: expected, source: `배경색 ${token}` },
      ]);
    }
  });

  it('AC-3: maps element nouns to background-color and text keywords to color/font-size/font-weight', () => {
    const elementCases: readonly (readonly [string, string])[] = [
      ['버튼 파랗게', 'blue'],
      ['박스 노랗게', 'yellow'],
      ['카드 까맣게', 'black'],
      ['영역 하얗게', 'white'],
    ];
    for (const [input, expected] of elementCases) {
      const result = parseStyleRequest(input);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toEqual([
        { property: 'background-color', value: expected, source: input },
      ]);
    }

    const boxShadow = parseStyleRequest('박스 그림자 0 2px 4px rgba(0, 0, 0, 0.2)');
    expect(boxShadow.failures).toEqual([]);
    expect(boxShadow.declarations).toEqual([
      {
        property: 'box-shadow',
        value: '0px 2px 4px rgba(0, 0, 0, 0.2)',
        source: '박스 그림자 0 2px 4px rgba(0, 0, 0, 0.2)',
      },
    ]);

    const textColorCases: readonly (readonly [string, string])[] = [
      ['글자 빨갛게', 'red'],
      ['글씨 하얗게', 'white'],
      ['텍스트 파랗게', 'blue'],
      ['폰트 까맣게', 'black'],
    ];
    for (const [input, expected] of textColorCases) {
      const result = parseStyleRequest(input);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toEqual([{ property: 'color', value: expected, source: input }]);
    }

    const textMultivalueCases: readonly (readonly [string, string, string])[] = [
      ['글자 크게', 'font-size', '1.25em'],
      ['글씨 작게', 'font-size', '0.875em'],
      ['텍스트 굵게', 'font-weight', 'bold'],
      ['폰트 크게', 'font-size', '1.25em'],
      ['글자 16px', 'font-size', '16px'],
      ['글자 700', 'font-weight', '700'],
    ];
    for (const [input, property, value] of textMultivalueCases) {
      const result = parseStyleRequest(input);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toEqual([{ property, value, source: input }]);
    }

    // D-02: 단독 색상이나 단독 요소명은 임의로 매핑하지 않는다.
    for (const standalone of ['파란색', '버튼', '글자']) {
      const result = parseStyleRequest(standalone);
      expect(result.declarations).toEqual([]);
      expect(result.failures).toEqual([
        { input: standalone, reason: 'unresolved-value', deferredToAgent: true },
      ]);
    }
  });

  it('AC-4: supports all 6 qualitative presets in explicit, standalone and compound forms', () => {
    const cases: readonly (readonly [string, string, string])[] = [
      ['모서리 각지게', 'border-radius', '0px'],
      ['각지게', 'border-radius', '0px'],
      ['직각', 'border-radius', '0px'],
      ['모서리 완전 둥글게', 'border-radius', '9999px'],
      ['완전 둥글게', 'border-radius', '9999px'],
      ['완전히 둥글게', 'border-radius', '9999px'],
      ['알약', 'border-radius', '9999px'],
      ['알약형', 'border-radius', '9999px'],
      ['모서리 둥글게', 'border-radius', '8px'],
      ['둥글게', 'border-radius', '8px'],
      ['둥근데', 'border-radius', '8px'],
      ['둥글기 8px', 'border-radius', '8px'],
      ['크게', 'font-size', '1.25em'],
      ['작게', 'font-size', '0.875em'],
      ['굵게', 'font-weight', 'bold'],
      ['볼드', 'font-weight', 'bold'],
    ];
    for (const [input, property, value] of cases) {
      const result = parseStyleRequest(input);
      expect(result.failures).toEqual([]);
      expect(result.declarations).toEqual([{ property, value, source: input }]);
    }

    const compound1 = parseStyleRequest('둥글고 글자 하얗게');
    expect(compound1.failures).toEqual([]);
    expect(compound1.declarations).toEqual([
      { property: 'border-radius', value: '8px', source: '둥글고' },
      { property: 'color', value: 'white', source: '글자 하얗게' },
    ]);

    const compound2 = parseStyleRequest('크고 굵게');
    expect(compound2.failures).toEqual([]);
    expect(compound2.declarations).toEqual([
      { property: 'font-size', value: '1.25em', source: '크고' },
      { property: 'font-weight', value: 'bold', source: '굵게' },
    ]);

    const compound3 = parseStyleRequest('글자 하얗고 완전 둥글게');
    expect(compound3.failures).toEqual([]);
    expect(compound3.declarations).toEqual([
      { property: 'color', value: 'white', source: '글자 하얗고' },
      { property: 'border-radius', value: '9999px', source: '완전 둥글게' },
    ]);
  });

  it('AC-5: continues blocking relative/ambiguous expressions and out-of-scope requests', () => {
    for (const input of [
      '더 크게',
      '더 작게',
      '적당히 둥글게',
      '글자 더 크게',
      '모서리 적당히 둥글게',
      '조금 어둡게',
      '예쁘게',
    ]) {
      const result = parseStyleRequest(input);
      expect(result.declarations).toEqual([]);
      expect(result.failures).toEqual([
        { input, reason: 'relative-or-ambiguous', deferredToAgent: true },
      ]);
    }

    const layout = parseStyleRequest('버튼 왼쪽으로 3*3 배열로 해줘');
    expect(layout.declarations).toEqual([]);
    expect(layout.failures).toEqual([
      {
        input: '버튼 왼쪽으로 3*3 배열로 해줘',
        reason: 'unresolved-value',
        deferredToAgent: true,
      },
    ]);

    const hover = parseStyleRequest('호버 시 버튼 파랗게');
    expect(defaultsOf(hover)).toEqual([]);
    expect(hover.declarations).toMatchObject([{ value: 'blue', state: 'hover' }]);
  });
});

describe('잘못 적용되는 선언 (INT-20261225-011027)', () => {
  const pairs = (input: string): string[] =>
    parseStyleRequest(input).declarations.map(({ property, value }) => `${property}: ${value}`);

  it.each<[string, string[]]>([
    ['테두리 빨간색으로 해줘', ['border-color: red']],
    ['테두리 빨간색', ['border-color: red']],
    ['border: red', ['border-color: red']],
    ['테두리 두껍게', ['border-width: thick']],
    ['테두리 점선으로', ['border-style: dotted']],
    ['테두리색 빨간색', ['border-color: red']],
    ['테두리 2px solid 빨강', ['border: 2px solid red']],
    ['테두리 1px 회색', ['border-width: 1px', 'border-color: gray']],
    ['테두리 1px 실선', ['border-width: 1px', 'border-style: solid']],
    ['테두리 0 none', ['border-width: 0px', 'border-style: none']],
    ['테두리 없음', ['border: none']],
    ['테두리 빨간색, 테두리 점선으로', ['border-color: red', 'border-style: dotted']],
    ['테두리 빨간색, 테두리 파란색', ['border-color: blue']],
    ['글자 20px 굵게', ['font-size: 20px', 'font-weight: bold']],
  ])('%s: 말한 값만 낸다 (AC-1~AC-4·AC-6~AC-8)', (input, expected) => {
    expect(pairs(input)).toEqual(expected);
    expect(parseStyleRequest(input).failures).toEqual([]);
  });

  it('한 구절에서 나온 선언은 같은 source 를 갖는다 (FR-3)', () => {
    expect(parseStyleRequest('테두리 1px 회색').declarations.map(({ source }) => source)).toEqual([
      '테두리 1px 회색',
      '테두리 1px 회색',
    ]);
  });

  it('선언 하나라도 거부되면 구절 전체를 거부한다 (FR-3)', () => {
    safeSpy.mockImplementation((property) =>
      property === 'border-color' ? { ok: false, reason: 'external-url' } : { ok: true },
    );
    try {
      expect(parseStyleRequest('테두리 1px 회색')).toEqual({
        declarations: [],
        failures: [{ input: '테두리 1px 회색', reason: 'safety-rejected', deferredToAgent: false }],
      });
    } finally {
      safeSpy.mockReset();
    }
  });

  it.each([
    '글자 2px 크게',
    '패딩 5px 크게',
    '글자 2px 더 크게',
    '글자 2px 크게 배경 빨강',
    '글자 20px 더 굵게',
    '글자 굵기 700 크게',
  ])('%s: 숫자 뒤 크기 표현은 구절 전체가 실패한다 (AC-7)', (input) => {
    expect(parseStyleRequest(input)).toEqual({
      declarations: [],
      failures: [{ input, reason: 'relative-or-ambiguous', deferredToAgent: true }],
    });
  });

  it('쉼표로 나눈 다른 구절은 적용하고 CSS 표기는 잘못된 값으로 남긴다', () => {
    expect(pairs('글자 2px 크게, 배경 빨강')).toEqual(['background-color: red']);
    expect(parseStyleRequest('font-size: 2px 크게').failures).toEqual([
      { input: 'font-size: 2px 크게', reason: 'invalid-value', deferredToAgent: false },
    ]);
  });
});

describe('입력란에 보이는 예시 (INT-20261225-011029 AC-2)', () => {
  it('placeholder 문장을 그대로 해석한다', () => {
    const result = parseStyleRequest(STYLE_REQUEST_PLACEHOLDER.replace('예: ', ''));
    expect(result.declarations.map((entry) => `${entry.property}: ${entry.value}`)).toEqual([
      'color: blue',
      'background-color: green',
      'font-size: 1.25em',
    ]);
    expect(result.failures).toEqual([]);
  });

  it.each(Object.entries(STYLE_REQUEST_FAILURE_GUIDES))(
    '%s 안내의 예시는 모두 해석된다',
    (_reason, guide) => {
      const examples = [...guide.matchAll(/"([^"]+)"/g)].map((match) => match[1] ?? '');
      expect(examples.length).toBeGreaterThan(0);
      for (const example of examples) {
        const result = parseStyleRequest(example);
        expect(result.declarations.length + (result.structured?.length ?? 0)).toBeGreaterThan(0);
        expect(result.failures).toEqual([]);
      }
    },
  );
});

describe('평소 말투 해석 (INT-20261225-011028)', () => {
  it.each([
    '호버 시 배경 빨강으로 하고 글자 흰색',
    '호버 시 배경 빨강 + 글자 흰색',
    '호버 시 배경 빨강 & 글자 흰색',
    '호버 시 배경 빨강/글자 흰색',
    '모바일에서 배경 빨강/글자 흰색',
    '모바일에서 배경 빨강으로 하고 글자 흰색',
    '휴대폰에서 배경 빨강 + 글자 흰색',
  ])('%s: 상태·조건은 나눈 조각 전체에 걸린다 (INT-20261225-011034)', (input) => {
    const result = parseStyleRequest(input);
    expect(defaultsOf(result)).toEqual([]);
    expect(result.failures).toEqual([]);
    const scoped = result.structured?.[0]?.declarations ?? result.declarations;
    expect(scoped.map(({ property, value }) => `${property}: ${value}`)).toEqual([
      'background-color: red',
      'color: white',
    ]);
  });

  const applied = (input: string): Record<string, string> =>
    Object.fromEntries(
      defaultsOf(parseStyleRequest(input)).map(({ property, value }) => [property, value]),
    );

  /** wrong: 기대에 없는 선언이 나온 문장. complete: 기대한 선언이 모두 나온 문장. */
  const measure = (cases: readonly StyleRequestCase[]) => {
    const wrong: string[] = [];
    let complete = 0;
    let completeApplied = 0;
    for (const [input, expected] of cases) {
      const actual = applied(input);
      const extra = Object.entries(actual).filter(([key, value]) => expected[key] !== value);
      if (extra.length > 0) {
        wrong.push(`${input} → ${JSON.stringify(actual)}`);
      } else if (Object.keys(actual).length === Object.keys(expected).length) {
        complete += 1;
        completeApplied += Object.keys(expected).length > 0 ? 1 : 0;
      }
    }
    return { wrong, complete, completeApplied };
  };

  it('1차 177문장: 잘못 적용 0, 온전 169 이상, 적용이 정답인 문장 145 이상 (AC-1·AC-2)', () => {
    expect(BASE_REQUESTS.length).toBe(177);
    const { wrong, complete, completeApplied } = measure(BASE_REQUESTS);
    expect(wrong).toEqual([]);
    expect(complete).toBeGreaterThanOrEqual(169);
    expect(completeApplied).toBeGreaterThanOrEqual(145);
  });

  it('추가 66문장: 잘못 적용 0 (AC-1)', () => {
    expect(EXTRA_REQUESTS.length).toBe(66);
    const { wrong, complete } = measure(EXTRA_REQUESTS);
    expect(wrong).toEqual([]);
    expect(complete).toBe(66);
  });

  it('구현자가 쓴 61문장: 잘못 적용 0 (AC-1)', () => {
    expect(UNSEEN_REQUESTS.length).toBe(61);
    expect(measure(UNSEEN_REQUESTS).wrong).toEqual([]);
  });

  it.each<[string, Record<string, string>, number]>([
    ['모서리 20px로 둥글게', { 'border-radius': '20px' }, 0],
    ['글자 굵기 700 굵게', { 'font-weight': '700' }, 0],
    ['모서리 0 둥글게', { 'border-radius': '8px' }, 0],
    ['45도 회전하고 배경 노란색', { 'background-color': 'yellow' }, 1],
    ['글자 크게, 네이버처럼, 배경 흰색', { 'font-size': '1.25em', 'background-color': 'white' }, 1],
    ['bg는 white로 해주고 text는 black', { 'background-color': 'white', color: 'black' }, 0],
    ['글자색은 바꾸지 말고 배경만 노란색', { 'background-color': 'yellow' }, 0],
    ['모서리 0', { 'border-radius': '0px' }, 0],
    ['글자색 파란색 🙏\n배경 흰색', { color: 'blue', 'background-color': 'white' }, 0],
    ['글자색 파란색 🙏🏻', { color: 'blue' }, 0],
    ['배경 파란색 크게', { 'background-color': 'blue' }, 1],
    ['테두리 빨간색 크게', { 'border-color': 'red' }, 1],
    ['배경 파랑, 크게', { 'background-color': 'blue' }, 1],
    ['테두리색 빨강 테두리색 회색 크게', { 'border-color': 'gray' }, 1],
    ['배경 노을색, 크게', {}, 2],
    // 여백은 실패가 아니라 정도 버튼으로 묻는다(INT-20261225-011032 FR-6).
    ['배경 연두색으로 하고 안쪽 여백 넓게', { 'background-color': 'limegreen' }, 0],
    ['배경 연두색으로 하고 못생긴 그림 바꿔줘', { 'background-color': 'limegreen' }, 1],
    ['크고 굵게', { 'font-size': '1.25em', 'font-weight': 'bold' }, 0],
    ['글자색 진한 보라색', { color: 'darkviolet' }, 0],
    ['글자색 진한 청록색', { color: 'darkcyan' }, 0],
    ['배경 연한 분홍', { 'background-color': 'lightpink' }, 0],
    ['배경 연한 하늘색', { 'background-color': 'lightskyblue' }, 0],
    ['배경 연한 보라색', { 'background-color': 'lavender' }, 0],
    ['글자 크게 하고 색은 파랑', { 'font-size': '1.25em', color: 'blue' }, 0],
    ['배경 하양으로 하고 색은 파랑', { 'background-color': 'white' }, 1],
  ])('%s (AC-4~AC-7·AC-11·AC-12)', (input, expected, failures) => {
    expect(applied(input)).toEqual(expected);
    expect(parseStyleRequest(input).failures).toHaveLength(failures);
  });

  it.each([
    '글자 굵게 안 하지 말고',
    '배경 파란색 아니다 초록색',
    '글자색 빨간색으로 하지 마',
    '테두리 없애지 마',
    '배경 안 파랗게',
    '글자색 파란색이 아니라 빨간색',
    '배경 빨간색 싫어 파란색',
    '글자색 빨강 배경색 노랑 하지 마',
    '글자색 빨강 배경 파랑 말고 초록',
    '글자색은 바꾸지 말고 빨강',
    '글자색은 그대로 두고 빨강',
    '글자 말고 빨강',
    '글자색 노을색',
    '글자 가운데로 옮겨줘',
    '흰색 글자 파란 배경',
  ])('%s: 적용하지 않는다 (AC-6·AC-10·AC-13)', (input) => {
    const { declarations, failures } = parseStyleRequest(input);
    expect(declarations).toEqual([]);
    expect(failures.length).toBeGreaterThan(0);
  });

  it.each([
    // 조건은 나눈 조각 전체에 걸린다
    '핸드폰은 배경 흰색으로 하고 글자 검정',
    '스마트폰 배경 흰색으로 하고 글자 검정',
    '아이폰에서 배경 흰색으로 하고 글자 검정',
    '갤럭시에서는 배경 흰색 & 글자 검정',
    '좁은 화면 배경 흰색으로 하고 글자 검정',
    '넓은 화면에서 배경 흰색으로 하고 글자 검정',
    '768px 이하 배경 흰색으로 하고 글자 검정',
    '1024px 초과 배경 흰색 + 글자 검정',
    '1024px에서 패딩 20px로 하고 배경 파랑',
    '낮에는 배경 흰색으로 하고 글자 검정',
    '에러면 배경 빨강으로 하고 글자 흰색',
    '로그인했으면 배경 파랑 + 글자 흰색',
    '품절일 때는 글자 회색 + 배경 흰색',
    '사이드바에서 배경 빨강 + 글자 흰색',
    '배경 빨강으로 하고 글자 흰색으로 밤에만',
    // 속성 앞의 모르는 대상도 뒤 조각까지 걸린다
    '제목은 글자색 빨강으로 하고 배경 파랑',
    '왼쪽 버튼 배경 빨강 + 글자 흰색',
    // `에` 앞이 색이 아니면 장소다
    '위에 테두리 빨강',
    '밤에 배경 검정',
    '왼쪽 위에 모서리 20px',
    '제목에 글자색 빨강',
    '두 번째 카드에 배경 빨강',
    // 화살표로 여러 값을 합치지 않는다
    '모서리 10px 5px→20px',
    '테두리색 빨강→파랑',
    '패딩 10px=20px',
    // 부정 표시
    '글자색 빨강 ㄴㄴ',
    '글자색 빨강 ❌',
    '🚫 배경 파랑',
    '배경 파랑 ✖️',
    '배경 파랑 ⛔',
    '글자색 빨강 + 배경 파랑 ❌',
    // 부정이 앞 요청에 걸리는지 모른다
    '굵게 하고 배경 말고 글자 빨강',
    '굵게 하고 배경은 그대로 두고 글자 빨강',
    '글자색 빨강 + 배경 파랑 둘 다 하지 마',
    '글자색 빨강/배경 파랑 하지 마',
    // 앞 구절을 모르면 단독 크기도 모른다
    '45도 회전하고 크게',
    '이미지 바꾸고 크게',
    '아이콘 빨강으로 하고 크게',
    '아이콘 빨강으로 하고 작게',
    // 택일·번복
    '글자색 빨강/파랑',
    '글자색 빨강 + 파랑',
    '파랑/빨강 글자색',
    '글자 크게/작게',
    '글자 굵게/얇게',
    '글자 크게 하고 나서 다시 작게',
    '글자 크게 했다가 작게',
    '글자색은 빨강이고 색은 파랑',
  ])('%s: 뜻이 불확실하면 적용하지 않고 원문을 보인다 (D-04)', (input) => {
    const { declarations, failures } = parseStyleRequest(input);
    expect(declarations).toEqual([]);
    expect(failures.length).toBeGreaterThan(0);
    for (const failure of failures) {
      expect(input).toContain(failure.input);
    }
  });

  it.each([
    '둘 중 하나',
    '둘 다 별로',
    '그만',
    '할까 말까',
    '무효',
    '필요없음',
    '🚷',
    '하지 마',
    '모바일만',
    '별로 안 땡김',
  ])('기호로 나눈 조각 뒤에 모르는 말 `%s` 이 남으면 전체를 적용하지 않는다 (D-07)', (tail) => {
    for (const joint of [' + ', ' & ', '/']) {
      for (const input of [
        `배경 빨강${joint}글자 흰색 ${tail}`,
        `${tail} 배경 빨강${joint}글자 흰색`,
        `배경 빨강 ${tail}${joint}글자 흰색`,
      ]) {
        const { declarations, failures } = parseStyleRequest(input);
        expect(declarations, input).toEqual([]);
        expect(failures.length, input).toBeGreaterThan(0);
      }
    }
  });

  it.each([
    // 대상 이름이 둘 이상이면 어느 요소의 값인지 정할 수 없다
    '카드 배경은 흰색으로 하고 버튼 배경은 파란색으로 해줘',
    '카드 배경은 흰색, 버튼 배경은 파란색',
    '버튼 글자 흰색으로 하고 카드 모서리 둥글게 해줘',
    '제목 글자색 빨강, 버튼 배경 파랑으로 해줘',
    '버튼 배경 파랑으로 해줘, 제목은 글자색 빨강',
    // `말고` 뒤가 앞말의 속성을 이어받았는데 다른 속성으로 읽힌다
    '글자 굵게 말고 보통으로',
    '글씨 굵게 하지 말고 보통으로 해줘',
    '글자 볼드 말고 기본으로',
    '글자 얇게 말고 보통으로',
    '버튼 글자 굵게 말고 보통',
    '글자 빨강 말고 보통으로',
    '글자 빨강 말고 20px',
    '글자 빨강 말고 두껍게',
    '글자 빨강 말고 뾰족하게',
    '배경 빨강 말고 반투명하게',
    '글자 굵게 말고 가운데 정렬 하고 글자 흰색',
    // 부정이 앞 조각까지 걸린다
    '글자색을 파랑으로 하고 싶지 않아',
    '글자색을 파랑으로 하고 싶지 않은데',
    '글자색을 파랑으로 하고 별로야',
    '글자색을 파랑으로 하고 안 돼',
    '글자색을 파랑으로 하고 안돼',
    '글자색을 파랑으로 하고 아니야',
    '글자색을 파랑으로 하고 못 하겠어',
    '글자색을 파랑으로 바꾸고 싫어',
    '글자색을 파랑으로 하고 안할래',
    '글자색을 파랑으로 하고 ❌',
    '버튼 빨강 카드 파랑 싫어',
    // `말고` 앞의 요청을 버려도 되는지 알 수 없다
    '테두리 1px 실선 빨강 말고 파랑',
    '테두리 1px 실선 빨강 말고 테두리 파랑',
    '테두리 2px 빨강 말고 3px',
    '패딩 10px 20px 말고 30px',
    '외곽선 두께 3px 굵게 8px',
    '배경만 빨강으로 하지 말고 글자도 빨강',
    '배경 빨강만 말고 글자도 흰색',
    '배경만 바꾸지 말고 글자도 흰색',
    '배경 빨강으로 하지 말고 글자도 흰색',
    '배경 빨강 잊지 말고 글자는 흰색',
    '배경 빨강 빼먹지 말고 글자는 흰색',
    '너비 100px 넘지 말고 높이 50px',
    '배경 빨강 그대로 두고 글자 흰색',
    // 앞말은 바꾸라는 뜻이 아니라 그대로 두라는 뜻이다
    '빨간 배경은 두고 글자만 파랑',
    '흰 배경은 두고 글자만 크게',
    '배경 빨강 두고 글자만 파랑',
    '패딩 10px 두고 마진만 20px',
    '빨간 배경은 놔두고 글자만 파랑',
    '빨간 배경은 남겨두고 글자만 파랑',
    '빨간 배경은 냅두고 글자만 파랑',
    '빨간 배경은 유지하고 글자만 파랑',
    '빨간 배경은 건드리지 말고 글자만 파랑',
    '배경 빨강 건드리지 말고 파랑',
    '둥근 모서리는 유지하고 글자만 파랑',
    '둥근 모서리 지금처럼 하고 글자만 파랑',
    '둥근 모서리 놔두고 글자만 파랑',
    '둥근 모서리 빼고 글자만 파랑',
    '둥근 모서리 대신 글자만 파랑',
    // 같은 속성에 다른 값
    '바탕 빨강으로 하고 바탕 파랑',
    '바탕 빨강, 배경 파랑',
    '배경 빨강, 바탕 파랑',
    '바탕 빨강으로 하고 글자 흰색 둘 다 별로',
  ])('%s: 대상이나 값이 엇갈리면 적용하지 않는다 (D-04)', (input) => {
    const { declarations, failures } = parseStyleRequest(input);
    expect(declarations).toEqual([]);
    expect(failures.length).toBeGreaterThan(0);
  });

  it.each<[string, Record<string, string>]>([
    ['테두리 1px 실선 연한 회색', { border: '1px solid lightgray' }],
    ['테두리 1px solid 연한 회색', { border: '1px solid lightgray' }],
    ['테두리 2px 점선 연한 회색', { border: '2px dotted lightgray' }],
    ['테두리 1px 실선 진한 회색', { border: '1px solid dimgray' }],
    ['글자가 작은데 크게 해줘', { 'font-size': '1.25em' }],
    ['글자가 큰데 작게 해줘', { 'font-size': '0.875em' }],
    ['모서리가 둥근데 각지게 해줘', { 'border-radius': '0px' }],
    ['글자 크게 하고 작게', { 'font-size': '0.875em' }],
    // 테두리의 `굵게` 는 글자 굵기가 아니며, 수치를 말했으면 수치를 쓴다
    ['테두리 1px에서 2px 굵게', { 'border-width': '2px' }],
    ['외곽선 2px 굵게', { 'border-width': '2px' }],
    ['버튼 테두리 2px 굵게', { 'border-width': '2px' }],
    ['테두리 빨강으로 바꾸고 굵게', { 'border-color': 'red', 'border-width': 'thick' }],
    ['외곽선 빨강, 굵게', { 'border-color': 'red', 'border-width': 'thick' }],
    ['외곽선 빨강 글자 굵게', { 'border-color': 'red', 'font-weight': 'bold' }],
    ['테두리 두께 1px에서 3px로 두껍게', { 'border-width': '3px' }],
    // 사이에 다른 속성이 있으면 `굵게` 는 테두리 수치를 꾸미는 말이 아니다
    [
      '버튼 테두리 회색 글자 크기 20px 굵게',
      { 'border-color': 'gray', 'font-size': '20px', 'font-weight': 'bold' },
    ],
    [
      '버튼 테두리 1px 실선 회색 글자 크기 14px 굵게 해줘',
      { border: '1px solid gray', 'font-size': '14px', 'font-weight': 'bold' },
    ],
    [
      '배경 빨강에 테두리 흰색 글자 크기 20px 굵게',
      {
        'background-color': 'red',
        'border-color': 'white',
        'font-size': '20px',
        'font-weight': 'bold',
      },
    ],
    [
      '카드 테두리 1px 모서리 8px 글자 크기 16px 굵게',
      {
        'border-width': '1px',
        'border-radius': '8px',
        'font-size': '16px',
        'font-weight': 'bold',
      },
    ],
    [
      '테두리 회색 글자 크기 20px 굵게 배경 진한 파랑',
      {
        'border-color': 'gray',
        'font-size': '20px',
        'font-weight': 'bold',
        'background-color': 'darkblue',
      },
    ],
    ['모서리 완전 둥글게 말고 각지게', { 'border-radius': '0px' }],
    ['글자 크게 하지 말고 굵게', { 'font-weight': 'bold' }],
    ['배경 빨강 말고 파란 글자', { color: 'blue' }],
    ['글자 크기는 놔두고 배경만 회색으로', { 'background-color': 'gray' }],
    ['배경은 두고 글자만 파랑', { color: 'blue' }],
    // `~로 두고` 는 그 값으로 바꾸라는 뜻이다
    ['배경 빨강으로 두고 글자 흰색', { 'background-color': 'red', color: 'white' }],
    // `볼드` 는 글자에만 쓰는 말이라 테두리 두께가 아니다
    ['테두리 빨강으로 바꾸고 볼드체로', { 'border-color': 'red', 'font-weight': 'bold' }],
    ['테두리 빨강으로 바꾸고 볼드로', { 'border-color': 'red', 'font-weight': 'bold' }],
    ['배경 빨강 말고 파랑으로 하고 글자 흰색', { 'background-color': 'blue', color: 'white' }],
    ['글자 굵게 말고 얇게', { 'font-weight': 'lighter' }],
    ['테두리 2px 말고 굵게', { 'border-width': 'thick' }],
    [
      '바탕 빨강으로 하고 테두리 두께 3px 두껍게',
      { 'background-color': 'red', 'border-width': '3px' },
    ],
    ['테두리 2px 굵게', { 'border-width': '2px', 'font-weight': 'bold' }],
    ['배경 빨강 말고 투명도 0.5', { opacity: '0.5' }],
    ['배경 바꾸지 말고 글자 빨강', { color: 'red' }],
    ['뾰족하게', { 'border-radius': '0px' }],
    ['글자 볼드체로', { 'font-weight': 'bold' }],
    ['배경 빨강 쫌', { 'background-color': 'red' }],
    ['버튼 배경 빨강으로 하고 버튼 글자 흰색', { 'background-color': 'red', color: 'white' }],
  ])('%s: 뜻이 하나인 말은 실패 없이 적용한다', (input, expected) => {
    expect(applied(input)).toEqual(expected);
    expect(parseStyleRequest(input).failures).toEqual([]);
  });

  it.each([
    '배경 빨강으로 하고 마진 auto 그리고 글자 흰색',
    '배경 빨강으로 하고 패딩 10px 크고 굵게',
  ])('%s: `그리고`·`크고` 는 유지하라는 말이 아니므로 앞 요청은 적용한다', (input) => {
    expect(applied(input)).toEqual({ 'background-color': 'red' });
    expect(parseStyleRequest(input).failures).toHaveLength(1);
  });

  it('허용하지 않는 값은 그 조각만 실패하고 이어지는 요청은 적용한다 (FR-7)', () => {
    const input = '배경 빨강 마진 auto 하고 글자 흰색';
    expect(applied(input)).toEqual({ 'background-color': 'red', color: 'white' });
    expect(parseStyleRequest(input).failures.map((failure) => failure.input)).toEqual([
      '마진 auto',
    ]);
  });

  it.each<[string, Record<string, string>]>([
    ['패딩 10px→20px', { padding: '20px' }],
    ['패딩 10px ➡️ 20px', { padding: '20px' }],
    ['패딩 10px->20px', { padding: '20px' }],
    ['글자색->파란색', { color: 'blue' }],
    ['글자색 파란색으로 하면 좋겠어', { color: 'blue' }],
    ['모서리 20px 하고 둥글게', { 'border-radius': '20px' }],
    ['배경은 건드리지 말고 글자색 파랑', { color: 'blue' }],
    ['배경 회색에 테두리 1px 실선 검정', { 'background-color': 'gray', border: '1px solid black' }],
  ])('%s: 조건·부정 규칙에 막히지 않는다', (input, expected) => {
    expect(applied(input)).toEqual(expected);
    expect(parseStyleRequest(input).failures).toEqual([]);
  });

  it.each([
    ['배경 빨강에 텍스트는 컬러풀하게', '텍스트는 컬러풀하게'],
    ['글자색 = 노을색', '글자색 = 노을색'],
    ['글자색 "노을색"', '글자색 "노을색"'],
    ['배경 r=ed', '배경 r=ed'],
    ['글자 굵게 하고 바탕 컬러는 "노을색"으로 해줘', '바탕 컬러는 "노을색"으로 해줘'],
    ['왼쪽 위 모서리 20px 하고 배경 빨강', '왼쪽 위 모서리 20px'],
    ['배경　　노을색', '배경　　노을색'],
  ])('%s: 실패 문구는 사용자가 쓴 말이다', (input, expected) => {
    expect(parseStyleRequest(input).failures.map((failure) => failure.input)).toEqual([expected]);
  });

  it.each(['투명도 150%', '패딩 -10px'])('%s: invalid-value 로 남긴다 (AC-7)', (input) => {
    const { declarations, failures } = parseStyleRequest(input);
    expect(declarations).toEqual([]);
    expect(failures.map(({ reason }) => reason)).toEqual(['invalid-value']);
  });

  it.each(['글자색 "파란색', '배경색 red; width: 10px', '배경 url(https://example.com/a.png)'])(
    '%s: 안전 거부하고 원문을 남긴다 (AC-9)',
    (input) => {
      expect(parseStyleRequest(input)).toEqual({
        declarations: [],
        failures: [{ input, reason: 'safety-rejected', deferredToAgent: false }],
      });
    },
  );

  it('나눈 조각의 실패에는 바꿔 읽은 말이 아니라 입력한 말을 보인다 (§7)', () => {
    expect(parseStyleRequest('바탕 사이즈 크게 하고 글자 빨강').failures).toEqual([
      { input: '바탕 사이즈 크게', reason: 'unresolved-value', deferredToAgent: true },
    ]);
  });

  /** 다른 프로세스가 CPU 를 쓰는 동안의 지연을 빼려고 다섯 번 중 가장 빠른 값을 잰다. */
  const fastestMs = (input: string): number =>
    Math.min(
      ...Array.from({ length: 5 }, () => {
        const startedAt = performance.now();
        parseStyleRequest(input);
        return performance.now() - startedAt;
      }),
    );

  it.each([
    ['공백', `글자색 빨강${' '.repeat(486)}배경 파랑`],
    ['전각 공백', `글자색 빨강${'\u3000'.repeat(486)}배경 파랑`],
    ['모르는 말 사이 공백', `배경 빨강${' '.repeat(240)}뿅${' '.repeat(240)}하고 굵게`],
    ['되풀이한 기호', '글자색=빨강 '.repeat(70)],
  ])('긴 %s 도 100ms 안에 해석한다 (NFR-3)', (_name, input) => {
    expect(fastestMs(input)).toBeLessThan(100);
  });

  it('500자를 100ms 안에 끝까지 해석한다 (AC-8)', () => {
    const last = '모서리 12px';
    const unit = '글자색 파란색으로 부탁해 바꾸고 배경 진한 회색으로 하고 45도 회전하고 ';
    const input = `${unit.repeat(20).slice(0, 500 - last.length - 2)}, ${last}`;
    expect(input).toHaveLength(500);
    const { declarations } = parseStyleRequest(input);
    expect(fastestMs(input)).toBeLessThan(100);
    expect(declarations.at(-1)).toMatchObject({ property: 'border-radius', value: '12px' });
  });
});

describe('자동완성 추천 (INT-20261225-011041 FR-2)', () => {
  it.each(STYLE_REQUEST_SUGGESTIONS)('%s 는 실패 없이 바로 적용된다', (suggestion) => {
    const { declarations, failures } = parseStyleRequest(suggestion);
    expect(failures).toEqual([]);
    expect(declarations.length).toBeGreaterThan(0);
  });
});
