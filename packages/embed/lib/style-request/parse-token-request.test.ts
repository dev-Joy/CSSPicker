import type { CssVariableEntry } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { BASE_REQUESTS } from '../testing/style-request-corpus';
import { readFollowUp, requestTextOf } from './follow-up';
import { parseStyleRequest } from './parse-style-request';
import { resolveChoice } from './style-choice';

// INT-20261225-011039 — 색 자리에 말한 변수 이름의 해석.

const variablesOf = (...names: readonly string[]): CssVariableEntry[] =>
  names.map((name) => ({ name: `--${name}`, value: 'red', scope: 'root' }));

const VARIABLES = variablesOf('primary', 'secondary', 'accent', 'foreground', 'blue', 'radius');

const parse = (input: string, cssVariables = VARIABLES) =>
  parseStyleRequest(input, { cssVariables });
const applied = (input: string, cssVariables = VARIABLES): string[] =>
  parse(input, cssVariables).declarations.map(
    ({ property, value, state }) =>
      `${state === undefined ? '' : `${state} `}${property}: ${value}`,
  );
const PRIMARY = 'background-color: var(--primary)';
const SECONDARY = 'background-color: var(--secondary)';

describe('변수 이름으로 말한 색 (INT-20261225-011039)', () => {
  it.each<readonly [string, readonly string[]]>([
    ['배경 메인 색으로', [PRIMARY]],
    ['배경 메인컬러', [PRIMARY]],
    ['배경색 메인', [PRIMARY]],
    ['배경 주 색상으로 바꿔주세요', [PRIMARY]],
    ['배경 primary로 해주세요', [PRIMARY]],
    ['배경 var(--primary)', [PRIMARY]],
    ['배경 --primary', [PRIMARY]],
    ['배경은 메인 색으로 될까요?', [PRIMARY]],
    ['background-color: var(--primary)', [PRIMARY]],
    ['글자색 기본 글자색으로', ['color: var(--foreground)']],
    ['글자 본문 글자색으로', ['color: var(--foreground)']],
    ['테두리색 강조색', ['border-color: var(--accent)']],
    ['배경 radius로', ['background-color: var(--radius)']],
    ['배경 파란색', ['background-color: blue']],
    ['배경 blue', ['background-color: blue']],
    ['배경 메인 색으로, 글자 흰색', [PRIMARY, 'color: white']],
    ['배경 메인 색으로 하고 글자 흰색', [PRIMARY, 'color: white']],
    ['배경 메인 색이랑 글자 흰색', [PRIMARY, 'color: white']],
    ['배경 메인 색 글자 크게', [PRIMARY, 'font-size: 1.25em']],
    ['글자색 기본 글자색으로 하고 배경 메인 색으로', ['color: var(--foreground)', PRIMARY]],
    ['보조 색으로 배경', [SECONDARY]],
    ['메인 색 말고 보조 색으로 배경', [SECONDARY]],
    ['배경 메인 색 말고 보조 색으로', [SECONDARY]],
    ['배경 파란색 말고 메인 색으로', [PRIMARY]],
    ['배경 메인 색 말고 파란색으로', ['background-color: blue']],
    [
      '테두리 1px 실선 메인 색',
      ['border-width: 1px', 'border-style: solid', 'border-color: var(--primary)'],
    ],
    ['테두리 메인 색으로', ['border-color: var(--primary)']],
    ['마우스 올리면 배경 메인 색으로', [`hover ${PRIMARY}`]],
    ['배경 파란색, 마우스 올리면 메인 색으로', ['background-color: blue', `hover ${PRIMARY}`]],
  ])('%s', (input, expected) => {
    expect(parse(input).failures).toEqual([]);
    expect(applied(input)).toEqual(expected);
  });

  it('--color- 이름만 있어도 찾는다 (AC-4)', () => {
    expect(applied('배경색 브랜드색으로 될까요?', variablesOf('color-brand'))).toEqual([
      'background-color: var(--color-brand)',
    ]);
  });

  it.each([
    '배경색 브랜드색으로 될까요?',
    '배경 브랜드 색으로',
    '브랜드색으로 배경',
    '메인 색 말고 브랜드 색으로 배경',
    '모바일에서는 배경 브랜드 색으로',
    '마우스 올리면 배경 브랜드 색으로',
    '배경 --nope',
    'background-color: var(--nope)',
    '테두리 1px 실선 브랜드 색',
  ])('%s: 못 찾으면 적용하지 않고 까닭을 알린다 (AC-6)', (input) => {
    const { declarations, failures, structured, choices } = parse(input);
    expect({ declarations, structured, choices }).toEqual({ declarations: [] });
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({ reason: 'token-not-found', deferredToAgent: false });
    expect(failures[0]?.hint).toContain('맞는 변수를 찾지 못했어요');
  });

  it.each(['배경 primary로 해주세요', '배경 brand로 해주세요', '배경 secondary 색으로'])(
    '%s: 영어 이름도 못 찾은 까닭을 알린다 (AC-6)',
    (input) => {
      for (const [variables, hint] of [
        [[], '이 화면에서 색 변수를 찾지 못했어요'],
        [variablesOf('radius'), '맞는 변수를 찾지 못했어요'],
        [
          variablesOf(...Array.from({ length: 64 }, (_, index) => `v-${index}`)),
          '변수가 많아 일부만 확인했어요',
        ],
      ] as const) {
        const { declarations, failures } = parse(input, [...variables]);
        expect(declarations).toEqual([]);
        expect(failures).toHaveLength(1);
        expect(failures[0]).toMatchObject({ reason: 'token-not-found', deferredToAgent: false });
        expect(failures[0]?.hint).toContain(hint);
      }
    },
  );

  it.each([
    '배경 메인 색 그라데이션',
    '메인 색 그라데이션',
    '배경 메인색 그라데이션',
    '배경 primary 그라데이션',
    '배경 메인 색에서 보조 색으로 그라데이션',
    '배경 메인 색 그라데이션으로 바꿔주세요',
    '마우스 올리면 배경 메인 색 그라데이션',
  ])('%s: 그라데이션을 말하면 단색을 칠하지 않는다', (input) => {
    const { declarations, choices = [], failures } = parse(input);
    expect(declarations).toEqual([]);
    expect(choices.filter(({ kind }) => kind !== 'gradient')).toEqual([]);
    expect(choices.length + failures.length).toBeGreaterThan(0);
  });

  it.each([
    'text 크게',
    '배경 이미지 cover',
    'border 1px solid red',
    '글자 text 크게',
    'main 버튼',
    'text-align: center',
    'background: red',
    '배경 warning 문구처럼',
  ])('%s: 다른 뜻으로 쓴 영어는 결과가 그대로다', (input) => {
    expect(parse(input, [])).toEqual(parseStyleRequest(input));
  });

  it('못 찾은 변수가 있어도 쉼표로 나눈 다른 말은 적용한다', () => {
    expect(applied('배경 브랜드 색으로, 글자 흰색')).toEqual(['color: white']);
  });

  it('모은 변수가 없으면 이 화면에 없다고 알린다', () => {
    expect(parse('배경 메인 색으로', []).failures[0]?.hint).toContain('이 화면에서 색 변수를');
  });

  it.each(['배경 gorgeous', '글자 강조해줘', '배경 var(--primary, red)', '메인 버튼', '강조해줘'])(
    '%s: 변수 이름이 아니면 결과가 그대로다',
    (input) => {
      expect(parse(input)).toEqual(parseStyleRequest(input));
    },
  );

  it('변수를 줘도 기존 문장의 해석은 같다 (AC-7)', () => {
    const all = variablesOf(
      ...'primary secondary accent brand foreground background border muted blue red'.split(' '),
    );
    for (const [input] of BASE_REQUESTS) {
      expect(parse(input, all), input).toEqual(parseStyleRequest(input));
    }
  });
});

describe('변수 고르기 (INT-20261225-011039 FR-3)', () => {
  const BOTH = variablesOf('primary', 'color-primary');

  it('속성을 말하지 않으면 어디에 쓸지 묻는다 (AC-1)', () => {
    const { declarations, choices, failures } = parse('메인 색으로');
    expect(declarations).toEqual([]);
    expect(failures).toEqual([]);
    expect(choices?.[0]).toMatchObject({
      kind: 'options',
      options: [
        { label: '배경색 --primary' },
        { label: '글자색 --primary' },
        { label: '테두리색 --primary' },
      ],
    });
  });

  it('이름이 둘이면 어느 것인지 묻는다 (AC-5)', () => {
    const { declarations, choices = [] } = parse('배경 메인 색으로', BOTH);
    expect(declarations).toEqual([]);
    expect(choices).toHaveLength(1);
    expect(resolveChoice(choices[0]!, { option: '1' })).toEqual([
      {
        property: 'background-color',
        value: 'var(--color-primary)',
        source: '배경 메인 색으로',
      },
    ]);
    expect(resolveChoice(choices[0]!, { option: 'dismiss' })).toEqual([]);
  });

  it.each([
    ['배경 메인 색으로, 글자 메인 색으로', ['background-color', 'color']],
    ['배경이랑 글자 둘 다 메인 색으로', ['background-color', 'color']],
    ['마우스 올리면 배경 메인 색으로', ['background-color']],
    ['배경 파란색, 마우스 올리면 메인 색으로', ['background-color']],
    ['테두리 1px 실선 메인 색', ['border-color']],
    ['배경 파란색 말고 메인 색으로', ['background-color']],
  ])('%s: 속성마다 하나씩 묻는다', (input, properties) => {
    const { choices = [], failures } = parse(input, BOTH);
    expect(failures).toEqual([]);
    expect(
      choices.map((choice) => (choice.kind === 'options' ? choice.property : choice.kind)),
    ).toEqual(properties);
  });

  it('테두리는 고르기 전에 두께와 모양도 적용하지 않는다', () => {
    const { declarations, choices = [] } = parse('테두리 1px 실선 메인 색', BOTH);
    expect(declarations).toEqual([]);
    expect(
      resolveChoice(choices[0]!, { option: '0' }).map(
        (entry) => `${entry.property}: ${entry.value}`,
      ),
    ).toEqual(['border-width: 1px', 'border-style: solid', 'border-color: var(--primary)']);
  });

  it('같은 색을 다시 말하면 앞의 고르기를 묻지 않는다', () => {
    const later = parse('배경 메인 색으로, 배경 파란색', BOTH);
    expect(later.choices).toBeUndefined();
    expect(later.declarations).toHaveLength(1);
    const earlier = parse('배경 파란색, 배경 메인 색으로', BOTH);
    expect(earlier.choices).toHaveLength(1);
    expect(earlier.declarations).toEqual([]);
  });

  it('화면 크기 요청에서는 하나로 적어 달라고 알린다', () => {
    const { structured, choices, failures } = parse('모바일에서는 배경 메인 색으로', BOTH);
    expect({ structured, choices }).toEqual({});
    expect(failures[0]?.hint).toContain('(--primary, --color-primary)');
    expect(failures[0]?.hint).toContain('"배경색 var(--primary)"');
  });

  it('화면 크기 요청의 후보가 많으면 앞의 셋과 나머지 수만 알린다', () => {
    const many = variablesOf('danger', 'color-danger', 'error', 'color-error', 'destructive');
    const { failures } = parse('모바일에서는 글자 위험 색으로', many);
    expect(failures[0]?.hint).toContain('(--danger, --color-danger, --error 외 2개)');
    expect(failures[0]?.hint).toContain('"글자색 var(--danger)"');
  });

  it('화면 크기 요청에 속성이 없으면 어디에 쓸지 적어 달라고 알린다', () => {
    for (const variables of [VARIABLES, BOTH]) {
      const { structured, choices, failures } = parse('모바일에서는 메인 색으로', variables);
      expect({ structured, choices }).toEqual({});
      expect(failures[0]?.hint).toContain('배경·글자·테두리 중 어디');
      expect(failures[0]?.hint).not.toContain('크기를 적어');
    }
  });
});

describe('이어받기와 변수 (INT-20261225-011039)', () => {
  it('변수를 알아야 뒤 요청을 읽는다', () => {
    const input = '조금 더, 메인 색 말고 보조 색으로 배경';
    expect(readFollowUp(input)).toBeNull();
    expect(readFollowUp(input, VARIABLES)).toMatchObject({ kind: 'adjust' });
  });

  it('바꾸지 않은 변수 구절은 말한 그대로 둔다', () => {
    const { declarations } = parse('배경 메인 색으로, 글자 크게');
    const next = declarations.map((entry) =>
      entry.property === 'font-size' ? { ...entry, value: '1.4em' } : entry,
    );
    expect(requestTextOf({ declarations: next }, VARIABLES)).toBe(
      '배경 메인 색으로, font-size: 1.4em',
    );
  });
});
