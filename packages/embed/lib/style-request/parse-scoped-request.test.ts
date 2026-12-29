import { StructuredRequestSchema } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { coversViewport } from './condition-phrases';
import { mergeTransition } from './state-phrases';
import { BASE_REQUESTS, EXTRA_REQUESTS, UNSEEN_REQUESTS } from '../testing/style-request-corpus';
import { parseStyleRequest } from './parse-style-request';
import { intentOfPick, requestOfPick, resolveChoice } from './style-choice';

// INT-20261225-011034 — 상태·화면 크기·위치 문장.

const read = (input: string): string[] =>
  parseStyleRequest(input).declarations.map(
    ({ property, value, state = 'default' }) => `${state} ${property}: ${value}`,
  );
const hintsOf = (input: string): (string | undefined)[] =>
  parseStyleRequest(input).failures.map(({ hint }) => hint);

const UNMARKED = "'마우스 올리면' 또는 '평소에는'을 붙여 주세요";

describe('상태 표현 (FR-5·AC-4)', () => {
  it.each([
    ['마우스 올리면', 'hover'],
    ['마우스를 올리면', 'hover'],
    ['마우스 올렸을 때', 'hover'],
    ['호버하면', 'hover'],
    ['호버 시', 'hover'],
    ['hover시', 'hover'],
    ['hover 시', 'hover'],
    ['클릭하면', 'active'],
    ['누르면', 'active'],
    ['누르는 동안', 'active'],
    ['눌렀을 때', 'active'],
    ['포커스되면', 'focus'],
    ['포커스 시', 'focus'],
    ['focus시', 'focus'],
  ])('%s 뒤의 값은 %s 상태다', (marker, state) => {
    for (const text of [
      `${marker} 배경 파란색`,
      `${marker.replaceAll(' ', '')}배경파란색으로해줘`,
    ]) {
      expect(read(text)).toEqual([`${state} background-color: blue`]);
      expect(parseStyleRequest(text).failures).toEqual([]);
    }
  });

  it.each([
    ['hover시 글자 흰색', ['hover color: white']],
    ['포커스되면 테두리색 파란색', ['focus border-color: blue']],
    ['클릭하면 배경 진한 파란색', ['active background-color: darkblue']],
    ['마우스 올리면 font-size: 2em', ['hover font-size: 2em']],
    ['마우스 올리면, 배경 파란색', ['hover background-color: blue']],
    ['버튼에 마우스 올리면 배경 파란색', ['hover background-color: blue']],
    ['마우스 올리면 배경 빨강, 호버 시 배경 파랑', ['hover background-color: blue']],
    ['평소에는 그대로 두고 마우스 올리면 배경 빨강', ['hover background-color: red']],
    [
      '마우스 올리면 배경 파란색으로 하고 글자는 흰색, 누르면 배경 남색',
      ['hover background-color: blue', 'hover color: white', 'active background-color: navy'],
    ],
    [
      '마우스 올리면 배경 파란색, 평소에는 글자 흰색',
      ['hover background-color: blue', 'default color: white'],
    ],
  ])('%s', (input, expected) => {
    expect(read(input)).toEqual(expected);
    expect(parseStyleRequest(input).failures).toEqual([]);
  });

  it('원문에 상태 표시를 남긴다', () => {
    expect(parseStyleRequest('배경 파란색, 마우스 올리면 글자 흰색').declarations).toMatchObject([
      { source: '배경 파란색' },
      { source: '마우스 올리면 글자 흰색', state: 'hover' },
    ]);
  });

  it.each([
    '방문하면 배경 빨강',
    '비활성일 때 배경 빨강',
    '체크되면 배경 빨강',
    '우클릭하면 배경 빨강',
    '더블 클릭하면 배경 빨강',
    '다른 버튼 누르면 배경 빨강',
    '빨간 버튼 누르면 배경 파랑',
    '카드에 마우스 올리면 배경 파랑',
    '마우스 올리지 않으면 배경 빨강',
    '배경색 호버 시 파랑',
  ])('%s: 적용하지 않는다', (input) => {
    expect(read(input)).toEqual([]);
    expect(parseStyleRequest(input).failures.length).toBeGreaterThan(0);
  });

  it('상태 뒤의 위험한 말은 문장 전체를 거부한다 (AC-19)', () => {
    expect(parseStyleRequest('배경 파란색, 호버 시 url(x) 배경')).toMatchObject({
      declarations: [],
      failures: [{ reason: 'safety-rejected', deferredToAgent: false }],
    });
  });
});

describe('표시 없는 말과 색 이어받기 (FR-6·FR-7)', () => {
  it('상태 뒤의 표시 없는 말은 추측하지 않는다', () => {
    for (const input of [
      '마우스 올리면 배경 파란색, 글자 흰색',
      '마우스 올리면 배경 파란색으로 해줘. 글자 흰색',
      '마우스 올리면 배경 파란색\n글자 흰색',
    ]) {
      expect(read(input)).toEqual(['hover background-color: blue']);
      expect(hintsOf(input)).toEqual([UNMARKED]);
    }
  });

  it.each([
    ['배경 파란색, 마우스 올리면 빨간색', 'background-color'],
    ['글자 파란색, 마우스 올리면 빨간색으로 해줘', 'color'],
    ['배경 파랗게 마우스 올리면 빨갛게', 'background-color'],
  ])('%s: 바로 앞의 색 하나를 이어받는다', (input, property) => {
    expect(read(input)).toEqual([`default ${property}: blue`, `hover ${property}: red`]);
  });

  it.each([
    '글자 14px, 마우스 올리면 빨간색',
    '마우스 올리면 빨간색',
    '배경 파란색으로 하고 글자 흰색, 마우스 올리면 빨간색',
    '글자 흰색, 모서리 8px, 마우스 올리면 빨간색',
    '배경 파란색, 마우스 올리면 진하고 크게',
    '마우스 올리면 배경 파란색, 누르면 빨간색',
  ])('%s: 이어받지 않는다', (input) => {
    expect(read(input).some((entry) => /red/.test(entry))).toBe(false);
    expect(parseStyleRequest(input).failures.length).toBeGreaterThan(0);
  });
});

describe('부드럽게 바뀌게 (FR-10·AC-7)', () => {
  it.each([
    '마우스 올리면 배경 파란색, 부드럽게 바뀌게',
    '마우스 올리면 배경 파란색으로 부드럽게 바뀌게 해줘',
    '부드럽게 바뀌게, 마우스 올리면 배경 파란색',
  ])('%s', (input) => {
    expect(read(input)).toEqual([
      'hover background-color: blue',
      'default transition: background-color 0.2s',
    ]);
  });

  it('상태에서 바뀌는 속성만 적는다', () => {
    expect(
      read('모서리 8px, 마우스 올리면 배경 파란색 글자 흰색, 누르면 배경 남색, 부드럽게 바뀌게').at(
        -1,
      ),
    ).toBe('default transition: background-color 0.2s, color 0.2s');
  });

  it.each([
    '부드럽게 바뀌게',
    '배경 파란색으로 부드럽게 바뀌게',
    '모바일에서는 글자 14px, 부드럽게 바뀌게',
  ])('%s: 상태 변경이 없으면 안내한다', (input) => {
    expect(read(input)).toEqual([]);
    expect(parseStyleRequest(input).failures).toMatchObject([
      {
        reason: 'transition-alone',
        hint: '어떤 변화에 쓸지 함께 적어 주세요. 예: 마우스 올리면 배경 파란색, 부드럽게 바뀌게',
      },
    ]);
  });
});

describe('고르기 (FR-11·FR-15~FR-17)', () => {
  const optionsOf = (input: string) => {
    const choice = parseStyleRequest(input).choices?.find(({ kind }) => kind === 'options');
    if (choice?.kind !== 'options') {
      throw new Error('고르기가 없다');
    }
    return choice;
  };

  it('무엇을 진하게 할지 고르게 하고 고르기 전에는 0건이다 (AC-8)', () => {
    const input = '글자 14px, 마우스 올리면 진하게 해줘';
    const choice = optionsOf(input);
    expect(read(input)).toEqual(['default font-size: 14px']);
    expect(choice.options.map(({ label }) => label)).toEqual([
      '글자 굵게',
      '배경색 정하기',
      '글자색 정하기',
    ]);
    expect(resolveChoice(choice, {})).toEqual([]);
    expect(resolveChoice(choice, { option: '0' })).toEqual([
      {
        property: 'font-weight',
        value: 'bold',
        source: '마우스 올리면 진하게 해줘',
        state: 'hover',
      },
    ]);
    expect(choice.options[1]?.effect).toEqual({
      type: 'replace-text',
      text: '글자 14px, 마우스 올리면 배경색 ',
    });
    expect(choice.dismissText).toBe('글자 14px');
  });

  it.each([
    ['위에 고정해줘', ['pin-viewport', 'pin-scroll']],
    ['스크롤해도 따라오게 해주세요', ['pin-viewport', 'pin-scroll']],
    ['화면 위에 고정', ['pin-viewport', 'pin-scroll']],
    ['다른 거에 가려져', ['raise-above', 'check-clipping']],
    ['다른 요소에 가려져요', ['raise-above', 'check-clipping']],
  ])('%s: 고른 것만 요청이 된다 (AC-12)', (input, kinds) => {
    const result = parseStyleRequest(input);
    expect([result.declarations, result.failures, result.structured]).toEqual([[], [], undefined]);
    const choice = optionsOf(input);
    expect(requestOfPick(choice, {})).toEqual([]);
    expect(intentOfPick(choice, { option: '0' })).toEqual([]);
    expect(['0', '1'].flatMap((option) => requestOfPick(choice, { option }))).toEqual(
      kinds.map((kind) => ({ kind, declarations: [], text: input })),
    );
  });

  it('닫으면 그 구절만 뺀다', () => {
    const texts = (input: string) => optionsOf(input).dismissText ?? '없음';
    expect(texts('위에 고정해줘')).toBe('');
    expect(texts('배경 파란색, 위에 고정해줘, 글자 흰색')).toBe('배경 파란색, 글자 흰색');
    const rest = texts('배경 파란색으로 하고 위에 고정해줘');
    expect(read(rest)).toEqual(['default background-color: blue']);
    expect(parseStyleRequest(rest).choices).toBeUndefined();
  });

  it.each(['위에 고정하지 마', '위에 고정된 배경 빨강', '이것만 위로', '글자가 가려져'])(
    '%s: 고정·겹침으로 읽지 않는다',
    (input) => {
      expect(parseStyleRequest(input).choices).toBeUndefined();
    },
  );

  it('그림자·여백 정도는 그 상태에만 쓴다', () => {
    const [choice] = parseStyleRequest('마우스 올리면 그림자 진하게').choices ?? [];
    expect(choice && resolveChoice(choice, { level: '2' })).toMatchObject([
      { property: 'box-shadow', state: 'hover' },
    ]);
  });
});

describe('화면 크기 조건 (FR-12~FR-14)', () => {
  const viewportsOf = (input: string) =>
    parseStyleRequest(input).structured?.map(({ viewport }) => viewport);

  it.each([
    ['모바일에서는 글자 14px', { device: 'mobile' }],
    ['폰에서 글자 14px', { device: 'mobile' }],
    ['휴대폰에서는 글자 14px', { device: 'mobile' }],
    ['태블릿에서 글자 14px', { device: 'tablet' }],
    ['PC에서는 글자 14px', { device: 'desktop' }],
    ['768px 이하에서 글자 14px', { maxWidth: 768 }],
    ['768px 미만에서는 글자 14px', { maxWidth: 767 }],
    ['768px 이상일 때 글자 14px', { minWidth: 768 }],
    ['768px 초과이면 글자 14px', { minWidth: 769 }],
    ['768px 이상 1024px 미만에서는 글자 14px', { minWidth: 768, maxWidth: 1023 }],
  ])('%s', (input, viewport) => {
    const { declarations, failures, structured } = parseStyleRequest(input);
    expect([declarations, failures]).toEqual([[], []]);
    expect(structured).toEqual([
      {
        kind: 'responsive',
        viewport,
        declarations: [{ property: 'font-size', value: '14px' }],
        text: input,
      },
    ]);
    expect(StructuredRequestSchema.safeParse(structured?.[0]).success).toBe(true);
  });

  it('두 조건은 요청 두 개다 (AC-10)', () => {
    const input = '모바일에서는 숨기고 PC에서는 보이게';
    expect(viewportsOf(input)).toEqual([{ device: 'mobile' }, { device: 'desktop' }]);
    expect(parseStyleRequest(input).structured?.map(({ text }) => text)).toEqual([
      '모바일에서는 숨기고',
      'PC에서는 보이게',
    ]);
  });

  it.each([
    ['세로로', 'column'],
    ['가로로 배치해줘', 'row'],
    ['세로로 해줘', 'column'],
    ['세로로 나란히', 'column'],
  ])('조건 뒤의 %s 는 방향이다 (FR-20)', (text, value) => {
    expect(parseStyleRequest(`모바일에서는 ${text}`).structured).toMatchObject([
      { declarations: [], intents: [{ kind: 'direction', value }] },
    ]);
    expect(parseStyleRequest('세로로').failures).toHaveLength(1);
  });

  it('읽은 조건을 보이고 크기를 묻는다 (AC-11)', () => {
    const { declarations, structured, failures } = parseStyleRequest('폰에서 글자가 너무 커요');
    expect([declarations, structured]).toEqual([[], undefined]);
    expect(failures[0]?.hint).toContain('모바일 화면 조건은 읽었어요');
    expect(failures[0]?.hint).toContain('원하는 크기를 적어 주세요. 예: 모바일에서는 글자 14px');
  });

  it.each([
    '모바일에서 마우스 올리면 배경 빨강',
    '마우스 올리면 배경 빨강, 모바일에서는 글자 14px',
    '모바일, 태블릿에서는 숨겨줘',
    '모바일과 태블릿에서는 숨겨줘',
    '큰 태블릿에서는 글자 14px',
    '1024px 이상 768px 이하에서는 글자 14px',
    '모바일에서는 그림자 진하게',
    '모바일에서는 위에 고정',
    Array.from({ length: 9 }, (_, index) => `${index + 1}00px 이하에서는 글자 14px`).join(', '),
  ])('%s: 저장하지 않고 안내한다', (input) => {
    const { declarations, structured, failures } = parseStyleRequest(input);
    expect([declarations, structured]).toEqual([[], undefined]);
    expect(failures.length).toBeGreaterThan(0);
  });

  it('조건 뒤의 표시 없는 말은 모든 화면인지 추측하지 않는다', () => {
    const { declarations, structured, failures } = parseStyleRequest(
      '배경 파란색, 모바일에서는 글자 14px, 모서리 8px',
    );
    expect(declarations.map(({ property }) => property)).toEqual(['background-color']);
    expect(structured).toHaveLength(1);
    expect(failures).toMatchObject([{ input: '모서리 8px', reason: 'condition-unclear' }]);
  });
});

describe('hover 유지와 상태별 배치 (FR-18·FR-22)', () => {
  it.each([
    '마우스 올려도 색 안 바뀌게',
    '호버해도 배경색 바뀌지 않게 해줘',
    '마우스 올려도 색 그대로',
  ])('%s (AC-13)', (input) => {
    expect(parseStyleRequest(input)).toMatchObject({
      declarations: [],
      failures: [],
      structured: [{ kind: 'keep-on-hover', declarations: [], text: input }],
    });
  });

  it.each(['마우스 올리면 세로로', '호버 시 가로로 나란히', '누르면 간격 12px'])(
    '%s: 0건이고 안내한다 (AC-17)',
    (input) => {
      expect(parseStyleRequest(input)).toMatchObject({
        declarations: [],
        failures: [{ hint: '상태별 부모 배치는 지원하지 않습니다' }],
      });
      expect(parseStyleRequest(input).layoutIntents).toBeUndefined();
    },
  );
});

describe('AI 에 보내는 문장 (NFR-1)', () => {
  it('상태·조건·위치 구절을 뺀다', () => {
    const aiText = (input: string) => parseStyleRequest(input).aiText;
    expect(aiText('배경 노을색, 마우스 올리면 빨간색')).toBe('배경 노을색');
    expect(aiText('마우스 올리면 네온처럼')).toBe('');
    expect(aiText('모바일에서는 예쁘게, 평소에는 네온처럼')).toBe('네온처럼');
    expect(aiText('위에 고정해줘')).toBe('');
    expect(aiText('배경 노을색')).toBeUndefined();
  });
});

describe('부정·유지 규칙과 섞은 대량 조합 (INT-20261225-011028)', () => {
  const plain = [...BASE_REQUESTS, ...EXTRA_REQUESTS, ...UNSEEN_REQUESTS]
    .map(([input]) => input)
    .filter((input) => parseStyleRequest(input).aiText === undefined);
  const NEGATED = [
    '배경 빨강 하지 마',
    '배경 빨강 말고 파랑',
    '배경은 그대로 두고 글자 흰색',
    '글자색은 바꾸지 말고 배경 노랑',
    '배경 빨강으로 하지 말고',
    '말고 배경 빨강',
    '배경 빨강 싫어',
    '배경 안 빨갛게',
    '테두리 없애지 마',
    '배경 빨강 빼고 글자 흰색',
    '배경 빨강 대신 파랑',
    '그대로 유지',
  ];
  const PREFIXES = [
    '배경 초록색',
    '글자 14px',
    '모서리 8px로 하고',
    '배경 초록색 하지 말고',
    '글자 크게 말고',
  ];
  const parsed = new Map<string, ReturnType<typeof parseStyleRequest>>();
  const parseOnce = (input: string) => {
    const result = parsed.get(input) ?? parseStyleRequest(input);
    parsed.set(input, result);
    return result;
  };
  const valuesOf = (input: string, state?: string): Set<string> => {
    const { declarations } = parseOnce(input);
    return new Set(
      declarations
        .filter((entry) => entry.state === state)
        .map(({ property, value }) => `${property}: ${value}`),
    );
  };
  const isWithin = (inner: ReadonlySet<string>, outer: ReadonlySet<string>): boolean =>
    [...inner].every((entry) => outer.has(entry));

  it('상태 뒤의 값은 따로 읽은 값만, 그 상태에만 쓴다', () => {
    const wrong: string[] = [];
    let count = 0;
    // 전체 조합(6천여 개)은 10초가 넘어 세 문장마다 하나씩 본다. 부정 문장은 모두 본다.
    for (const phrase of [...plain.filter((_, index) => index % 3 === 0), ...NEGATED]) {
      const alone = valuesOf(phrase);
      for (const [marker, state] of [
        ['마우스 올리면', 'hover'],
        ['누르면', 'active'],
      ] as const) {
        const single = `${marker} ${phrase}`;
        // 표시 없는 뒷말이 앞 조각의 속성에 기대는 문장은 앞 조각만 읽힌다.
        const [head = ''] = phrase.split(/[,\n]|[.!?]\s/u);
        const allowed = new Set([...alone, ...valuesOf(head)]);
        count += 1;
        if (valuesOf(single).size > 0 || !isWithin(valuesOf(single, state), allowed)) {
          wrong.push(single);
        }
        for (const prefix of PREFIXES) {
          for (const mixed of [`${prefix} ${single}`, `${prefix}, ${single}`]) {
            count += 1;
            const colors = [...alone].map((entry) => entry.split(': ')[1]);
            const extra = [...valuesOf(mixed, state)].filter(
              (entry) => !allowed.has(entry) && !colors.includes(entry.split(': ')[1]),
            );
            const isInherited =
              prefix === '배경 초록색' && extra.every((entry) => entry.startsWith('background'));
            if (
              !isWithin(valuesOf(mixed), valuesOf(prefix)) ||
              (extra.length > 0 && !isInherited)
            ) {
              wrong.push(`${mixed} → ${[...valuesOf(mixed), '|', ...extra].join(' ')}`);
            }
          }
        }
      }
    }
    expect(count).toBeGreaterThan(2_000);
    expect(wrong).toEqual([]);
  }, 30_000);

  it('화면 크기 조건 뒤의 값은 지금 화면에 하나도 쓰지 않는다', () => {
    const wrong: string[] = [];
    for (const phrase of [...plain, ...NEGATED]) {
      const input = `모바일에서는 ${phrase}`;
      const { declarations, layoutIntents, structured = [] } = parseStyleRequest(input);
      const [head = ''] = phrase.split(/[,\n]|[.!?]\s/u);
      const allowed = new Set([...valuesOf(phrase), ...valuesOf(head)]);
      const requested = structured.flatMap((entry) =>
        entry.declarations.map(({ property, value }) => `${property}: ${value}`),
      );
      if (
        declarations.length > 0 ||
        layoutIntents !== undefined ||
        !isWithin(new Set(requested), allowed)
      ) {
        wrong.push(`${input} → ${requested.join(' ')}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each([
    '마우스 올리면 말고 배경 빨강',
    '마우스 올리면 배경 빨강으로 하지 말고 글자 흰색 싫어',
    '배경 초록색 마우스 올리면 배경 빨강 하지 마',
    '배경 빨강 말고 마우스 올리면 글자 흰색',
  ])('%s: 부정이 어디에 걸리는지 모르면 0건이다', (input) => {
    expect(read(input)).toEqual([]);
    expect(parseStyleRequest(input).failures.length).toBeGreaterThan(0);
  });
});

describe('mergeTransition (AC-21)', () => {
  it.each([
    ['', 'color 0.2s'],
    ['none', 'color 0.2s'],
    ['all', 'color 0.2s'],
    ['all 0s ease 0s', 'color 0.2s'],
    ['background-color 0.2s', 'background-color 0.2s, color 0.2s'],
    [
      'transform .3s cubic-bezier(0.4, 0, 0.2, 1)',
      'transform .3s cubic-bezier(0.4, 0, 0.2, 1), color 0.2s',
    ],
    ['color 1s ease-in, transform 0.3s', 'transform 0.3s, color 0.2s'],
    ['0.5s ease COLOR, --x 1s', '--x 1s, color 0.2s'],
    ['all 0.3s', 'all 0.3s, color 0.2s'],
    ['0.3s', '0.3s, color 0.2s'],
    ['opacity 0s linear 1s allow-discrete', 'opacity 0s linear 1s allow-discrete, color 0.2s'],
    ['var(--speed)', null],
    ['color var(--speed)', null],
    ['inherit', null],
    ['color opacity 1s', null],
    ['color 1s, ', null],
    ['color 1s; background: url(x)', null],
    ['color 1s) , opacity 1s', null],
  ])('%s', (current, expected) => {
    expect(mergeTransition(current, ['color'])).toBe(expected);
  });
});

describe('coversViewport (AC-22)', () => {
  it.each([
    ['같은 기기', { device: 'mobile' }, { device: 'mobile' }, true],
    ['다른 기기', { device: 'mobile' }, { device: 'tablet' }, false],
    ['넓은 상한', { maxWidth: 768 }, { maxWidth: 480 }, true],
    ['좁은 상한', { maxWidth: 480 }, { maxWidth: 768 }, false],
    ['낮은 하한', { minWidth: 600 }, { minWidth: 900 }, true],
    ['높은 하한', { minWidth: 900 }, { minWidth: 600 }, false],
    ['안쪽 범위', { maxWidth: 1000 }, { minWidth: 600, maxWidth: 900 }, true],
    ['하한이 없는 안쪽', { minWidth: 600, maxWidth: 900 }, { maxWidth: 800 }, false],
    ['겹치지 않음', { minWidth: 900 }, { maxWidth: 480 }, false],
    ['기기와 px', { device: 'mobile' }, { maxWidth: 480 }, false],
    ['px 와 기기', { maxWidth: 480 }, { device: 'mobile' }, false],
  ] as const)('%s', (_name, outer, inner, expected) => {
    expect(coversViewport(outer, inner)).toBe(expected);
  });
});
