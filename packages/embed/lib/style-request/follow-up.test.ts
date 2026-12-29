import { describe, expect, it } from 'vitest';
import { validateSafePreviewDeclaration } from '@csspicker/shared';
import {
  BASE_REQUESTS,
  CHOICE_REQUESTS,
  EXTRA_REQUESTS,
  UNSEEN_REQUESTS,
} from '../testing/style-request-corpus';
import {
  adjustValue,
  directionOf,
  readFollowUp,
  requestTextOf,
  type AdjustAmount,
} from './follow-up';
import { loggableTextOf } from './loggable-text';
import { parseStyleRequest, type ParsedStyleDeclaration } from './parse-style-request';

const step = (direction: 'up' | 'down' | 'same', rest = '') => ({
  kind: 'adjust',
  direction,
  amount: 'step',
  rest,
});

describe('readFollowUp (INT-20261225-011040 §6.1)', () => {
  it.each([
    ['조금 더', 'same'],
    ['조금만 더요', 'same'],
    ['쫌만 더', 'same'],
    ['좀 더 해줘', 'same'],
    ['더!!', 'same'],
    ['더 크게', 'up'],
    ['더 키워', 'up'],
    ['좀 더 크게 해주세요', 'up'],
    ['너무 커 조금만 줄여', 'down'],
    ['아 너무 커요, 조금만 줄여줘', 'down'],
    ['너무 작아 더 키워줘', 'up'],
    ['조금만 줄여', 'down'],
    ['줄여줘', 'down'],
  ] as const)('%s → 한 단계 %s', (input, direction) => {
    expect(readFollowUp(input)).toEqual(step(direction));
  });

  it.each([
    ['5px만 더', 'same', { delta: '5px' }],
    ['5픽셀만 더 줄여줘', 'down', { delta: '5px' }],
    ['0.5em 더 크게', 'up', { delta: '0.5em' }],
    ['5px 줄여줘', 'down', { delta: '5px' }],
    ['0.1 더', 'same', { delta: '0.1' }],
    ['두 배로', 'up', { factor: 2 }],
    ['1.5배로 키워줘', 'up', { factor: 1.5 }],
    ['절반으로', 'down', { factor: 0.5 }],
    ['반으로 줄여줘', 'down', { factor: 0.5 }],
  ] as const)('%s → 수치 지정', (input, direction, amount) => {
    expect(readFollowUp(input)).toEqual({ kind: 'adjust', direction, amount, rest: '' });
  });

  it.each([
    ['글자 더 크게', 'font-size', 'up'],
    ['세로 조금 더', 'height', 'same'],
    ['글자 크기를 조금 더 줄여줘', 'font-size', 'down'],
    ['글자 더 굵게', 'font-weight', 'up'],
    ['더 굵게', 'font-weight', 'up'],
    ['모서리 더 둥글게', 'border-radius', 'up'],
    ['테두리 더 굵게', 'border-width', 'up'],
    ['패딩 조금 더', 'padding', 'same'],
    ['너비 더 줄여줘', 'width', 'down'],
    ['높이를 더 키워줘', 'height', 'up'],
    ['간격 조금 더', 'gap', 'same'],
    ['불투명도 더 낮춰줘', 'opacity', 'down'],
  ] as const)('%s → %s', (input, property, direction) => {
    expect(readFollowUp(input)).toEqual({ ...step(direction), property });
  });

  it('반복·되돌리기·바꾸기·전체 취소', () => {
    expect(readFollowUp('한 번 더')).toEqual({ kind: 'repeat', rest: '' });
    expect(readFollowUp('한번만 더 해줘')).toEqual({ kind: 'repeat', rest: '' });
    for (const input of ['아까 걸로', '아까 거로 바꿔줘', '방금 거 취소', '방금 거 취소해줘']) {
      expect(readFollowUp(input), input).toEqual({ kind: 'back' });
    }
    for (const input of ['다 취소', '전부 취소해주세요', '모두 취소']) {
      expect(readFollowUp(input), input).toEqual({ kind: 'cancel-all' });
    }
    expect(readFollowUp('방금 거 말고 배경만 노란색')).toEqual({
      kind: 'replace',
      rest: '배경만 노란색',
    });
  });

  it('뒤에 이어진 요청은 원문 그대로 rest 로 넘긴다 (AC-9)', () => {
    expect(readFollowUp('조금 더, 글자색 흰색')).toEqual(step('same', '글자색 흰색'));
    expect(readFollowUp('조금 더\n배경 rgb(1, 2, 3)')).toEqual(step('same', '배경 rgb(1, 2, 3)'));
    expect(readFollowUp('더 크게 하고 글자색 흰색')).toEqual(step('up', '글자색 흰색'));
    expect(readFollowUp('한 번 더, 예쁘게')).toEqual({ kind: 'repeat', rest: '예쁘게' });
    expect(readFollowUp('조금 더, 글자색 파란색 말고 빨간색')).toEqual(
      step('same', '글자색 파란색 말고 빨간색'),
    );
    expect(parseStyleRequest('배경만 노란색').declarations).toMatchObject([
      { property: 'background-color', value: 'yellow' },
    ]);
  });

  it.each([
    '',
    '아 너무 큰데요',
    '너무 커',
    'little more',
    '조금만',
    '크게',
    '글자 크게',
    '글자 줄여줘',
    '글자 2배로 크게',
    '패딩 5px 늘려줘',
    '너무 커 더 키워',
    '너무 커 조금 더',
    '두 배로 줄여줘',
    '절반으로 키워줘',
    '0배로',
    '-5px 더',
    '14px로 줄여줘',
    '5px 크게',
    '투명도 더 높여줘',
    '배경 더 진하게',
    '배경 조금 더',
    '글자 조금 더',
    '패딩 더 둥글게',
    // 부정·유지·조건
    '더 키우지 마',
    '더 크게 하지 마',
    '더 크게 말고 작게',
    '조금 더 크게 하지 말고 그대로',
    '지금 크기 유지',
    '조금 더 말고',
    '방금 거 취소하지 마',
    '방금 거 말고',
    '방금 거 유지',
    '아까 거',
    '아까 걸로 말고',
    '아까 걸로 하지 말고 빨간색',
    '다 취소하지 말고 글자만 크게',
    '조금 더, 하지 마',
    '방금 거 말고 다 그대로 유지',
    '조금 더, 모바일에서만',
    '마우스 올리면 조금 더 크게',
    // 되돌리기·전체 취소 뒤의 말은 버리지 않고 기존 해석에 맡긴다
    '다 취소, 글자색 흰색',
    '아까 걸로, 글자색 흰색',
    // 첫 조각에서만 인정한다
    '글자색 흰색, 조금 더',
  ])('이어받는 말로 보지 않는다: %s', (input) => {
    expect(readFollowUp(input)).toBeNull();
  });

  it('현재 파서가 읽는 문장은 하나도 가로채지 않는다 (NFR-2)', () => {
    const inputs = [
      ...[...BASE_REQUESTS, ...EXTRA_REQUESTS, ...UNSEEN_REQUESTS].map(([input]) => input),
      ...CHOICE_REQUESTS,
    ];
    const taken = inputs.filter((input) => readFollowUp(input) !== null);
    for (const input of taken) {
      const { declarations, choices = [], layoutIntents = [] } = parseStyleRequest(input);
      expect([...declarations, ...choices, ...layoutIntents], input).toEqual([]);
    }
    expect(taken.toSorted()).toEqual(['글자 더 크게', '모서리 더 둥글게', '좀 더 굵게 해줘']);
  });

  it('긴 입력에서도 바로 끝난다', () => {
    const started = performance.now();
    expect(readFollowUp(`${'조금 더 '.repeat(20_000)}x`)).toBeNull();
    expect(readFollowUp(`조금${' '.repeat(50_000)}x`)).toBeNull();
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

type Row = readonly [
  property: string,
  value: string,
  direction: 'up' | 'down',
  expected: string,
  amount?: AdjustAmount,
];

const rows = (...list: readonly Row[]) =>
  list.map(
    ([property, value, direction, expected, amount = 'step']) =>
      [property, value, direction, expected, amount] as const,
  );

describe('adjustValue (§6.2)', () => {
  it.each(
    rows(
      ['font-size', '16px', 'up', '18px'],
      ['font-size', '16px', 'down', '14px'],
      ['font-size', '1.25em', 'up', '1.375em'],
      ['font-size', '1.25em', 'down', '1.125em'],
      ['font-size', '1rem', 'up', '1.125rem'],
      ['font-size', '1rem', 'down', '0.875rem'],
      ['font-size', '100%', 'up', '110%'],
      ['font-size', '100%', 'down', '90%'],
      ['padding', '10px', 'up', '14px'],
      ['padding', '10px', 'down', '6px'],
      ['padding', '1em', 'up', '1.25em'],
      ['padding-top', '1rem', 'down', '0.75rem'],
      ['margin', '8px', 'up', '12px'],
      ['margin', '-8px', 'up', '-4px'],
      ['margin-left', '-0.5em', 'up', '-0.25em'],
      ['gap', '8px', 'up', '12px'],
      ['row-gap', '8px', 'down', '4px'],
      ['border-radius', '8px', 'up', '12px'],
      ['border-radius', '8px', 'down', '4px'],
      ['border-radius', '20%', 'up', '30%'],
      ['border-width', '1px', 'up', '2px'],
      ['border-width', '2px', 'down', '1px'],
      ['border', '1px solid rgba(0, 0, 0, 0.2)', 'up', '2px solid rgba(0, 0, 0, 0.2)'],
      ['width', '200px', 'up', '220px'],
      ['width', '50%', 'down', '45%'],
      ['height', '10vh', 'up', '11vh'],
      ['opacity', '0.5', 'up', '0.6'],
      ['opacity', '.5', 'down', '0.4'],
      ['opacity', '50%', 'down', '40%'],
      ['font-weight', '400', 'up', '500'],
      ['font-weight', 'bold', 'up', '800'],
      ['font-weight', 'normal', 'down', '300'],
      // 수치 지정
      ['padding', '10px', 'up', '15px', { delta: '5px' }],
      ['padding', '10px', 'down', '5px', { delta: '5px' }],
      ['padding', '10px', 'up', '20px', { factor: 2 }],
      ['padding', '10px', 'down', '5px', { factor: 0.5 }],
      ['font-size', '1.25em', 'up', '1.333em', { delta: '0.0834em' }],
      ['opacity', '0.1', 'up', '0.3', { delta: '0.2' }],
      ['font-weight', '400', 'up', '600', { factor: 1.5 }],
      // 한 단계가 한계를 넘으면 한계까지만 간다
      ['font-size', '159px', 'up', '160px'],
      ['font-size', '9.95em', 'up', '10em'],
      ['padding', '3px', 'down', '0px'],
      ['margin', '-2px', 'up', '0px'],
      ['border-radius', '45%', 'up', '50%'],
      ['width', '95%', 'up', '100%'],
      ['opacity', '0.95', 'up', '1'],
      ['opacity', '0.05', 'down', '0'],
      ['margin', '0px', 'up', '4px'],
      ['font-size', '200px', 'down', '198px'],
    ),
  )('%s %s %s → %s', (property, value, direction, expected, amount) => {
    expect(adjustValue(property, value, direction, amount)).toEqual({ ok: true, value: expected });
    expect(validateSafePreviewDeclaration(property, expected).ok).toBe(true);
    expect(parseStyleRequest(`${property}: ${expected}`).failures.length).toBe(0);
  });

  it.each(
    rows(
      ['font-size', '160px', 'up', 'limit-max'],
      ['font-size', '10em', 'up', 'limit-max'],
      ['font-size', '10rem', 'up', 'limit-max'],
      ['font-size', '200px', 'up', 'limit-max'],
      ['font-size', '2px', 'down', 'limit-min'],
      ['font-size', '0.125em', 'down', 'limit-min'],
      ['padding', '0px', 'down', 'limit-min'],
      ['margin', '0px', 'down', 'limit-min'],
      ['margin', '-8px', 'down', 'limit-min'],
      ['margin', '-8px', 'down', 'limit-min', { factor: 2 }],
      ['gap', '0px', 'down', 'limit-min'],
      ['border-radius', '50%', 'up', 'limit-max'],
      ['border-width', '0px', 'down', 'limit-min'],
      ['width', '100%', 'up', 'limit-max'],
      ['width', '0px', 'down', 'limit-min'],
      ['width', '0.001px', 'down', 'limit-min'],
      ['opacity', '1', 'up', 'limit-max'],
      ['opacity', '0', 'down', 'limit-min'],
      ['font-weight', '900', 'up', 'limit-max'],
      ['font-weight', '100', 'down', 'limit-min'],
      // 직접 말한 수치는 한계에 맞춰 바꾸지 않는다
      ['padding', '10px', 'down', 'limit-min', { delta: '20px' }],
      ['font-size', '20px', 'up', 'limit-max', { delta: '300px' }],
      // 단위 불일치
      ['font-size', '1.25em', 'up', 'unit-mismatch', { delta: '5px' }],
      ['padding', '10px', 'up', 'unit-mismatch', { delta: '5' }],
      ['opacity', '0.5', 'up', 'unit-mismatch', { delta: '5px' }],
      // 조절하지 않는 것
      ['padding', '10px 20px', 'up', 'not-adjustable'],
      ['width', 'calc(100% - 10px)', 'up', 'not-adjustable'],
      ['width', 'auto', 'up', 'not-adjustable'],
      ['padding', 'var(--space)', 'up', 'not-adjustable'],
      ['padding', '2vw', 'up', 'not-adjustable'],
      ['border-width', 'thick', 'up', 'not-adjustable'],
      ['border', 'none', 'down', 'not-adjustable'],
      ['font-size', 'large', 'up', 'not-adjustable'],
      ['font-weight', 'bolder', 'up', 'not-adjustable'],
      ['font-weight', '400', 'up', 'not-adjustable', { delta: '50' }],
      ['color', 'blue', 'up', 'not-adjustable'],
      ['max-width', '100px', 'up', 'not-adjustable'],
      ['constructor', '10px', 'up', 'not-adjustable'],
      ['padding', '10px', 'up', 'not-adjustable', { factor: Number.NaN }],
      ['padding', '10px', 'up', 'not-adjustable', { factor: 1e30 }],
    ),
  )('%s %s %s → %s', (property, value, direction, reason, amount) => {
    expect(adjustValue(property, value, direction, amount)).toEqual({ ok: false, reason });
  });

  it('글자 크게 뒤 조금 더를 네 번 하면 1.75em 이다 (AC-1)', () => {
    let value = '1.25em';
    for (let count = 0; count < 4; count += 1) {
      const result = adjustValue('font-size', value, 'up', 'step');
      value = result.ok ? result.value : '';
    }
    expect(value).toBe('1.75em');
  });
});

const pairsOf = (declarations: readonly ParsedStyleDeclaration[]): string[] =>
  declarations.map(({ property, value }) => `${property}: ${value}`).toSorted();

const roundTrip = (
  input: string,
  changes: Readonly<Record<string, string>> = {},
): { readonly text: string; readonly declarations: readonly ParsedStyleDeclaration[] } => {
  const parsed = parseStyleRequest(input);
  const declarations = parsed.declarations.map((entry) => ({
    ...entry,
    value: changes[entry.property] ?? entry.value,
  }));
  const keptSources = (parsed.layoutIntents ?? []).map(({ source }) => source);
  const text = requestTextOf({ declarations, keptSources });
  const again = parseStyleRequest(text);
  expect(again.failures, text).toEqual([]);
  expect(pairsOf(again.declarations), text).toEqual(pairsOf(declarations));
  expect(again.layoutIntents?.length ?? 0, text).toBe(parsed.layoutIntents?.length ?? 0);
  return { text, declarations };
};

describe('directionOf', () => {
  it.each([
    ['font-size', '16px', '0.875em', 'down'],
    ['font-size', '16px', '1.25em', 'up'],
    ['font-size', '20px', '16px', 'down'],
    ['font-weight', 'bold', 'normal', 'down'],
    ['opacity', '1', '0.5', 'down'],
    ['padding', undefined, '10px', 'up'],
    ['width', '200px', '50%', 'up'],
  ] as const)('%s %s → %s 은 %s', (property, before, after, expected) => {
    expect(directionOf(property, before, after)).toBe(expected);
  });
});

describe('실패 문장 기록 (FR-11)', () => {
  it.each([
    ['조금 더', null],
    ['다 취소', null],
    ['조금 더, 예쁘게', '예쁘게'],
    ['방금 거 말고 예쁘게', '예쁘게'],
    ['조금 더, "문구" 예쁘게', null],
    ['예쁘게', '예쁘게'],
  ])('%s → %s', (value, expected) => {
    expect(loggableTextOf(value)).toBe(expected);
  });
});

describe('requestTextOf (FR-9)', () => {
  it('바뀐 선언만 CSS 표기로 쓴다', () => {
    expect(roundTrip('글자 크게', { 'font-size': '1.375em' }).text).toBe('font-size: 1.375em');
    expect(roundTrip('글자 크게, 배경 파란색', { 'font-size': '1.375em' }).text).toBe(
      'font-size: 1.375em, 배경 파란색',
    );
    expect(roundTrip('font-size: 1.375em', { 'font-size': '1.5em' }).text).toBe('font-size: 1.5em');
  });

  it('한 구절이 낸 선언은 함께 쓴다', () => {
    expect(roundTrip('테두리 2px 빨간색', { 'border-width': '3px' }).text).toBe(
      'border-width: 3px, border-color: red',
    );
    expect(roundTrip('테두리 1px 실선 빨강', { border: '2px solid red' }).text).toBe(
      'border: 2px solid red',
    );
    roundTrip('패딩 좌우 10px', { 'padding-left': '14px', 'padding-right': '14px' });
  });

  it('배치·그라데이션·쉼표가 든 값도 다시 읽힌다', () => {
    expect(roundTrip('가로로 나란히 배치, 글자 크게', { 'font-size': '1.375em' }).text).toBe(
      '가로로 나란히 배치, font-size: 1.375em',
    );
    expect(
      roundTrip('배경 rgba(0, 0, 0, 0.2), 글자 크게', { 'font-size': '1.375em' }).text,
    ).toContain('rgba(0, 0, 0, 0.2)');
    roundTrip('위에서 아래로 빨강 파랑 그라데이션, 패딩 10px', { padding: '14px' });
  });

  it.each([
    'linear-gradient(to bottom, red, blue)',
    'linear-gradient(to right, #fff, rgba(1, 2, 3, 0.5))',
    'linear-gradient(to bottom right, navy, skyblue)',
  ])('고른 그라데이션 %s 은 문장으로 쓴다', (value) => {
    const text = requestTextOf({
      declarations: [{ property: 'background-image', value, source: '배경 그라데이션' }],
    });
    expect(pairsOf(parseStyleRequest(text).declarations)).toEqual([`background-image: ${value}`]);
  });

  it('고른 여백은 CSS 표기로, 파서가 못 읽는 그림자 값은 원래 말로 쓴다', () => {
    expect(
      requestTextOf({
        declarations: [
          { property: 'margin', value: '16px', source: '여백 넓게' },
          {
            property: 'box-shadow',
            value: '0 4px 12px -2px rgba(15,23,42,0.08)',
            source: '그림자 넣어줘',
          },
        ],
      }),
    ).toBe('margin: 16px, 그림자 넣어줘');
  });

  it('덮인 선언이 원래 말과 함께 되살아나지 않는다', () => {
    const { text } = roundTrip('테두리 2px 빨강, 테두리색 파랑');
    expect(text).toBe('border-width: 2px, 테두리색 파랑');
  });

  it('코퍼스 전체에서 결과를 다시 읽으면 같은 선언이다', () => {
    for (const [input] of [...BASE_REQUESTS, ...EXTRA_REQUESTS, ...UNSEEN_REQUESTS]) {
      const { declarations } = parseStyleRequest(input);
      if (declarations.length === 0) {
        continue;
      }
      roundTrip(input);
      for (const { property, value } of declarations) {
        const next = adjustValue(property, value, 'up', 'step');
        if (next.ok) {
          roundTrip(input, { [property]: next.value });
        }
      }
    }
  });

  it('빈 단계는 빈 문장이다', () => {
    expect(requestTextOf({ declarations: [] })).toBe('');
  });
});
