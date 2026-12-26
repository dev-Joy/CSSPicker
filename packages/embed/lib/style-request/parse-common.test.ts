import { describe, expect, it } from 'vitest';
import { sanitizeLlmDeclarations, withoutLocallyCovered } from './llm-declarations';
import { parseStyleRequest } from './parse-style-request';
import { resolveChoice, type UnsourcedChoice } from './style-choice';
import { CHOICE_REQUESTS } from '../testing/style-request-corpus';

// INT-20261225-011032 — 자주 쓰는 스타일과 고르기.

const css = (input: string): string[] =>
  parseStyleRequest(input).declarations.map(({ property, value }) => `${property}: ${value}`);

const read = (input: string) => {
  const { failures, choices = [] } = parseStyleRequest(input);
  return {
    css: css(input),
    reasons: failures.map(({ reason }) => reason),
    choices: choices.map(({ source: _source, at: _at, ...choice }) => choice),
  };
};

it('고르기가 문장에서 몇 번째 선언 뒤인지 알린다 (FR-3)', () => {
  const { choices } = parseStyleRequest('그림자 넣어줘, 글자색 빨강, 여백 넓게, 둥글게');
  expect(choices?.map(({ at }) => at)).toEqual([0, 1, 1]);
});

describe('바로 적용하는 말', () => {
  it.each<[string, string[]]>([
    ['줄간격 1.8', ['line-height: 1.8']],
    ['줄간격 +2', ['line-height: 2']],
    ['line-height: +1.5', ['line-height: 1.5']],
    ['줄간격 +24px', ['line-height: 24px']],
    ['줄 간격을 1.8로 해줘', ['line-height: 1.8']],
    ['line-height: 24px', ['line-height: 24px']],
    ['자간 2px', ['letter-spacing: 2px']],
    ['글자 간격 2px', ['letter-spacing: 2px']],
    ['자간 -1px', ['letter-spacing: -1px']],
    ['밑줄 그어줘', ['text-decoration: underline']],
    ['글자에 밑줄 넣어주세요', ['text-decoration: underline']],
    ['밑줄 빼줘', ['text-decoration: none']],
    ['최대 너비 300px', ['max-width: 300px']],
    ['최대 너비 없음', ['max-width: none']],
    ['패딩 위아래 10px', ['padding-top: 10px', 'padding-bottom: 10px']],
    ['패딩 위쪽 5px', ['padding-top: 5px']],
    ['위쪽 패딩 5px', ['padding-top: 5px']],
    ['위쪽 안쪽 여백을 5px로 해줘', ['padding-top: 5px']],
    ['바깥 여백 좌우 auto', ['margin-left: auto', 'margin-right: auto']],
    ['마진 왼쪽 -8px', ['margin-left: -8px']],
    ['margin-left: -8px', ['margin-left: -8px']],
    ['패딩 20px, 패딩 위쪽 5px', ['padding: 20px', 'padding-top: 5px']],
    ['패딩 위쪽 5px, 패딩 20px', ['padding-top: 5px', 'padding: 20px']],
    [
      '글자색 파란색, 밑줄, 줄간격 1.5',
      ['color: blue', 'text-decoration: underline', 'line-height: 1.5'],
    ],
    ['underline 해주고 line-height 1.5', ['text-decoration: underline', 'line-height: 1.5']],
    ['줄간격 1.5 글자색 빨강', ['line-height: 1.5', 'color: red']],
    ['글자색 빨강 패딩 위쪽 5px', ['color: red', 'padding-top: 5px']],
    ['길면 ... 처리해줘', ['overflow: hidden', 'text-overflow: ellipsis', 'white-space: nowrap']],
    [
      '글자가 길면 … 처리해줘',
      ['overflow: hidden', 'text-overflow: ellipsis', 'white-space: nowrap'],
    ],
    ['말줄임', ['overflow: hidden', 'text-overflow: ellipsis', 'white-space: nowrap']],
    ['스크롤되게', ['overflow: auto']],
    ['스크롤 되게 해줘', ['overflow: auto']],
    ['object-fit: cover', ['object-fit: cover']],
    [
      '위에서 아래로 파란색에서 흰색 그라데이션',
      ['background-image: linear-gradient(to bottom, blue, white)'],
    ],
    [
      '아래에서 위로 파란색에서 흰색으로 배경 그라데이션',
      ['background-image: linear-gradient(to bottom, white, blue)'],
    ],
    [
      '배경 왼쪽에서 오른쪽으로 #ff0000 rgb(0, 0, 255) 그라데이션 넣어줘',
      ['background-image: linear-gradient(to right, #ff0000, rgb(0, 0, 255))'],
    ],
    [
      '대각선으로 연한 파란색이랑 흰색 그라데이션',
      ['background-image: linear-gradient(to bottom right, lightblue, white)'],
    ],
  ])('%s', (input, expected) => {
    expect(read(input)).toEqual({ css: expected, reasons: [], choices: [] });
    expect(parseStyleRequest(input).layoutIntents).toBeUndefined();
  });

  it.each([
    ['줄간격 넓게', 'relative-or-ambiguous'],
    ['자간 좁게', 'relative-or-ambiguous'],
    ['자간 2', 'invalid-value'],
    ['줄간격 0', 'invalid-value'],
    ['줄간격 -1', 'invalid-value'],
  ])('%s 는 적용하지 않고 숫자 예시를 보인다 (AC-2)', (input, reason) => {
    expect(read(input)).toEqual({ css: [], reasons: [reason], choices: [] });
    expect(parseStyleRequest(input).failures[0]?.hint).toContain('줄간격 1.8');
  });

  it.each([
    '패딩 위쪽 -5px',
    '최대 너비 -5px',
    '밑줄 두껍게',
    '제목은 밑줄',
    '밑줄 넣지 마',
    '취소선',
    '그림자 넣지 마',
    '그림자 안 넣어줘',
    '그라데이션 넣지 마',
    '모바일에서 파란색 그라데이션',
    'white-space: pre',
    'overflow: scroll',
    '빨강 노랑 초록 그라데이션',
  ])('%s 는 적용도 고르기도 하지 않는다', (input) => {
    const result = read(input);
    expect([result.css, result.choices]).toEqual([[], []]);
    expect(result.reasons).toHaveLength(1);
  });

  it('색은 2개까지라고 알린다 (FR-11)', () => {
    expect(parseStyleRequest('빨강 노랑 초록 그라데이션').failures[0]?.hint).toContain('2개');
  });

  it.each([
    '배경 그라데이션 url(a.png)',
    'background-image: linear-gradient(red, blue)',
    'background-image: linear-gradient(to bottom, red, blue)',
    'background-image: url(a.png)',
  ])('%s 는 안전 거부한다 (AC-13)', (input) => {
    expect(read(input)).toEqual({ css: [], reasons: ['safety-rejected'], choices: [] });
  });

  it('AI 응답에서는 로컬 전용 속성을 계속 버린다 (AC-15)', () => {
    const declarations = [
      { property: 'overflow', value: 'hidden' },
      { property: 'background-image', value: 'linear-gradient(to bottom, blue, white)' },
      { property: 'padding', value: '8px' },
    ];
    expect(sanitizeLlmDeclarations(declarations)).toEqual({
      declarations: [{ property: 'padding', value: '8px' }],
      droppedCount: 2,
    });
    const local = [{ property: 'padding-top', value: '5px' }];
    expect(withoutLocallyCovered([{ property: 'padding', value: '8px' }], local)).toHaveLength(1);
  });
});

describe('고르게 하는 말', () => {
  it.each(CHOICE_REQUESTS)('%s: 고르기 전 적용 0건 (FR-4·FR-6)', (input) => {
    const { css: declared, reasons, choices } = read(input);
    expect([declared, reasons]).toEqual([[], []]);
    expect(choices).toHaveLength(1);
  });

  it.each<[string, UnsourcedChoice]>([
    ['그림자 넣어줘', { kind: 'level', target: 'shadow' }],
    ['그림자 살짝', { kind: 'level', target: 'shadow' }],
    ['그림자 좀 살짝만 넣어주실 수 있나요?', { kind: 'level', target: 'shadow' }],
    ['여백 넓게', { kind: 'level', target: 'space', sides: [] }],
    ['패딩 넓게', { kind: 'level', target: 'space', sides: [], property: 'padding' }],
    ['위쪽 여백 10px', { kind: 'space-side', sides: ['top'], value: '10px' }],
    ['사진 안 찌그러지게', { kind: 'object-fit' }],
    ['이미지 찌그러지지 않게 해줘', { kind: 'object-fit' }],
    ['그라데이션 배경', { kind: 'gradient', colors: ['', ''] }],
    [
      '위아래 파란색 그라데이션',
      { kind: 'gradient', direction: 'to bottom', colors: ['blue', ''] },
    ],
    ['노을색에서 흰색 그라데이션', { kind: 'gradient', colors: ['', 'white'] }],
  ])('%s', (input, choice) => {
    expect(read(input)).toEqual({ css: [], reasons: [], choices: [choice] });
  });

  it('둥글게는 바로 8px 이고 버튼도 준다 (AC-8)', () => {
    const radius = [{ kind: 'level', target: 'radius' }];
    expect(read('둥글게')).toEqual({ css: ['border-radius: 8px'], reasons: [], choices: radius });
    expect(read('모서리 둥글게 해줘').choices).toEqual(radius);
    for (const input of [
      '모서리 8px',
      '모서리 20px로 둥글게',
      '모서리 완전 둥글게',
      '둥글게, 모서리 3px',
    ]) {
      expect(read(input).choices).toEqual([]);
    }
  });

  it('다른 구절의 선언은 그대로 적용한다 (FR-13)', () => {
    expect(read('글자색 빨강, 그림자 넣어줘, 패딩 10px, 여백 넓게')).toMatchObject({
      css: ['color: red', 'padding: 10px'],
      reasons: [],
      choices: [{ target: 'shadow' }, { target: 'space' }],
    });
    expect(read('그림자 없애줘')).toEqual({ css: ['box-shadow: none'], reasons: [], choices: [] });
    expect(read('글자색 빨강 배경 그라데이션')).toMatchObject({
      css: ['color: red'],
      choices: [{ kind: 'gradient' }],
    });
    expect(read('배경 파란색 그라데이션')).toMatchObject({
      css: [],
      choices: [{ kind: 'gradient', colors: ['blue', ''] }],
    });
  });

  it('답이 모두 모여야 선언이 된다 (§6.2·§6.3)', () => {
    const answer = (input: string, pick: Record<string, string>): string[] => {
      const choice = parseStyleRequest(input).choices?.[0];
      return choice === undefined
        ? ['none']
        : resolveChoice(choice, pick).map(({ property, value }) => `${property}: ${value}`);
    };
    expect(answer('그림자 넣어줘', { level: '0' })).toEqual([
      'box-shadow: 0 4px 12px -2px rgba(15,23,42,0.08)',
    ]);
    expect(answer('둥글게', { level: '2' })).toEqual(['border-radius: 16px']);
    expect(answer('여백 넓게', { level: '2' })).toEqual([]);
    expect(answer('여백 넓게', { side: 'margin' })).toEqual([]);
    expect(answer('여백 넓게', { side: 'margin', level: '2' })).toEqual(['margin: 24px']);
    expect(answer('위아래 여백 10px', { side: 'padding' })).toEqual([
      'padding-top: 10px',
      'padding-bottom: 10px',
    ]);
    expect(answer('사진 안 찌그러지게', { fit: 'contain' })).toEqual(['object-fit: contain']);
    expect(answer('그라데이션 배경', { direction: 'to right', from: '#000000' })).toEqual([]);
    expect(
      answer('그라데이션 배경', { direction: 'to right', from: '#000000', to: '#ffffff' }),
    ).toEqual(['background-image: linear-gradient(to right, #000000, #ffffff)']);
  });
});

describe('말고·유지·부정 (INT-20261225-011028 규칙)', () => {
  const SUBJECTS =
    '밑줄 그어줘|밑줄 빼줘|그림자 넣어줘|그림자 살짝|줄간격 1.5|자간 2px|최대 너비 300px|여백 넓게|패딩 넓게|패딩 위쪽 5px|마진 왼쪽 5px|패딩 위아래 5px|안쪽 여백 위쪽 5px|패딩 위쪽 넓게|위쪽 패딩 5px|위쪽 여백 5px|여백 20px|여백 10px 20px|위아래 파란색에서 흰색 그라데이션|그라데이션 배경|말줄임|스크롤|사진 안 찌그러지게|둥글게|글자 빨강|테두리 2px'.split(
      '|',
    );
  const SAID =
    '패딩 10px|위쪽 패딩 10px|여백 10px|글자 빨강|밑줄|그림자 넣어줘|줄간격 2|스크롤|그라데이션 배경|둥글게|테두리 굵게|굵게|볼드'.split(
      '|',
    );
  const VALUES = '10px|2|3px로|넓게|강하게|빨강|보통으로|없음|아래쪽 10px'.split('|');
  /** 바꾸는 속성. 여백은 종류를 묻든 정도를 묻든 방향이 같으면 같은 속성이다. */
  const shapeOf = ({ css: declared, choices }: ReturnType<typeof read>): string =>
    [
      ...declared.map((entry) =>
        entry.replace(/:.*/u, '').replace(/^(?:padding|margin)-?/u, 'space '),
      ),
      ...choices.flatMap((choice) => {
        if ('sides' in choice) {
          return choice.sides?.length === 0
            ? 'space '
            : choice.sides?.map((side) => `space ${side}`);
        }
        return 'target' in choice ? choice.target : choice.kind;
      }),
    ].join();
  const isRejected = ({ css: declared, choices, reasons }: ReturnType<typeof read>): boolean =>
    declared.length === 0 && choices.length === 0 && reasons.length > 0;

  it.each(SUBJECTS)(
    '%s 말고·두고 B: B 그대로이거나 0건이고, 값만 말하면 같은 속성만 바꾼다',
    (subject) => {
      const before = shapeOf(read(subject));
      const wrong: string[] = [];
      for (const next of [...SAID, ...VALUES]) {
        const alone = SAID.includes(next) ? JSON.stringify(read(next)) : '';
        for (const joiner of [' 말고 ', ' 하지 말고 ', ' 그대로 두고 ', ' 유지하고 ']) {
          const input = subject + joiner + next;
          const actual = read(input);
          const isInherited =
            joiner.includes('말고') && actual.reasons.length === 0 && shapeOf(actual) === before;
          if (!isRejected(actual) && JSON.stringify(actual) !== alone && !isInherited) {
            wrong.push(`${input} → ${JSON.stringify(actual)}`);
          }
        }
      }
      expect(wrong).toEqual([]);
    },
  );

  it.each(SUBJECTS)('%s: 부정·유지로 끝나면 0건이고 다른 요청만 남는다', (subject) => {
    const wrong: string[] = [];
    const endings =
      ' 하지 마| 말고| 싫어| 안 되게| 그대로 둬| 유지| 하지 말아줘| 넣지 마| 별로| 대신 배경 파랑| 없이| 취소'.split(
        '|',
      );
    for (const ending of endings) {
      const input = subject + ending;
      if (!isRejected(read(input))) {
        wrong.push(input);
      }
      for (const mixed of [`${input}, 글자 파랑`, `글자 파랑, ${input}`]) {
        const { css: declared, choices, reasons } = read(mixed);
        const isOther = declared.every((entry) => entry === 'color: blue');
        if (!isOther || choices.length > 0 || reasons.length === 0) {
          wrong.push(mixed);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each<[string, string[]]>([
    ['패딩 위쪽 5px 말고 10px', ['padding-top: 10px']],
    ['위쪽 패딩 5px 말고 10px', ['padding-top: 10px']],
    ['마진 왼쪽 5px 말고 10px', ['margin-left: 10px']],
    ['패딩 위아래 5px 말고 10px로 해줘', ['padding-top: 10px', 'padding-bottom: 10px']],
    ['안쪽 여백 위쪽 5px 말고 10px', ['padding-top: 10px']],
    ['패딩 위쪽 넓게 말고 10px', ['padding-top: 10px']],
    ['패딩 위쪽 넓게 하지 말고 10px', ['padding-top: 10px']],
    ['패딩 위쪽 5px 말고 10px 하고 글자 빨강', ['padding-top: 10px', 'color: red']],
    ['패딩 넓게 말고 10px', ['padding: 10px']],
  ])('%s: 말한 방향만 바꾼다 (FR-2)', (input, expected) => {
    expect(read(input)).toEqual({ css: expected, reasons: [], choices: [] });
  });

  it.each([
    '밑줄',
    '줄간격 1.5',
    '스크롤',
    '패딩 위쪽 5px',
    '그림자 넣어줘',
    '그라데이션 배경',
    '여백 넓게',
  ])('%s: 테두리의 굵게는 테두리에만, 볼드는 글자에만 걸린다', (phrase) => {
    const { css: own, choices } = read(phrase);
    const expected = (...entries: string[]) => ({ css: entries, reasons: [], choices });
    expect(read(`테두리 빨강으로 바꾸고 굵게 하고 ${phrase}`)).toEqual(
      expected('border-color: red', 'border-width: thick', ...own),
    );
    expect(read(`테두리 빨강으로 바꾸고 볼드로 하고 ${phrase}`)).toEqual(
      expected('border-color: red', 'font-weight: bold', ...own),
    );
    expect(read(`테두리 2px, ${phrase}, 굵게`)).toEqual(
      expected('border-width: 2px', ...own, 'font-weight: bold'),
    );
  });

  it('여백의 종류를 말하지 않았으면 방향을 지키고 종류만 묻는다', () => {
    expect(read('위쪽 여백 5px 말고 10px')).toEqual({
      css: [],
      reasons: [],
      choices: [{ kind: 'space-side', sides: ['top'], value: '10px' }],
    });
  });

  it.each([
    '패딩 위쪽 5px 말고 아래쪽 10px',
    '패딩 위쪽 5px 말고 패딩 10px',
    '위쪽 패딩 5px 말고 패딩 10px',
    '위쪽 여백 5px 말고 여백 10px',
    '위쪽 여백 넓게 말고 마진 10px',
    '패딩 위쪽 5px 말고 빨강',
    '여백 10px 20px 말고 30px',
    '패딩 넓게 말고 아래쪽 10px',
    '패딩 넓게 하지 말고 밑줄',
    '패딩 위쪽 5px 두고 10px',
  ])('%s: 방향이 분명하지 않으면 0건 + 실패', (input) => {
    expect(read(input)).toMatchObject({ css: [], choices: [] });
    expect(read(input).reasons.length).toBeGreaterThan(0);
  });
});
