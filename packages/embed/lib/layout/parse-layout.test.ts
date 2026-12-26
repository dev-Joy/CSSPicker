import { describe, expect, it } from 'vitest';
import { parseStyleRequest } from '../style-request/parse-style-request';

const read = (text: string) => {
  const { declarations, layoutIntents = [], failures } = parseStyleRequest(text);
  return {
    css: declarations.map(({ property, value }) => `${property}: ${value}`),
    intents: layoutIntents.map(({ source: _source, ...intent }) => intent),
    reasons: failures.map(({ reason }) => reason),
    hints: failures.map(({ hint }) => hint),
  };
};
const gap = (axis: string, value: string) => ({ kind: 'gap', axis, value });
const align = (axis: string, value: string) => ({ kind: 'align', axis, value });

describe('배치 문장 해석 (INT-20261225-011031 §6.5)', () => {
  it.each<[string, readonly object[]]>([
    ['가로로 나란히', [{ kind: 'direction', value: 'row' }]],
    ['옆으로 나란히 놓아 주세요', [{ kind: 'direction', value: 'row' }]],
    ['세로로 쌓아줘', [{ kind: 'direction', value: 'column' }]],
    ['세로로 나란히', [{ kind: 'direction', value: 'column' }]],
    ['한 줄에 3개씩', [{ kind: 'columns', count: 3 }]],
    ['한줄에세개씩', [{ kind: 'columns', count: 3 }]],
    ['한 줄에 열 개씩 배치해줘', [{ kind: 'columns', count: 10 }]],
    ['한 줄에 24개', [{ kind: 'columns', count: 24 }]],
    ['3×3배열', [{ kind: 'columns', count: 3 }]],
    ['3*3 배열로 해줘', [{ kind: 'columns', count: 3 }]],
    ['간격 10px', [gap('both', '10px')]],
    ['간격은 10px로 해주세요', [gap('both', '10px')]],
    ['요소 사이 간격 1.5rem', [gap('both', '1.5rem')]],
    ['gap 12', [gap('both', '12px')]],
    ['간격 없애줘', [gap('both', '0')]],
    ['간격 0', [gap('both', '0')]],
    ['가로 간격 10px, 세로 간격 20px', [gap('horizontal', '10px'), gap('vertical', '20px')]],
    ['가로 간격 10px 세로 간격 20px', [gap('horizontal', '10px'), gap('vertical', '20px')]],
    ['가로 가운데 맞춰줘', [align('horizontal', 'center')]],
    ['세로 가운데 맞춰줘', [align('vertical', 'center')]],
    ['가로 오른쪽으로 보내줘', [align('horizontal', 'end')]],
    ['세로 위로', [align('vertical', 'start')]],
    ['세로 아래쪽 끝으로 맞춰줘', [align('vertical', 'end')]],
    ['가운데로 보내줘', [align('choose', 'center')]],
    ['양쪽 끝으로 벌려줘', [{ kind: 'distribute' }]],
    ['양쪽 끝으로 벌려줄 수 있나요?', [{ kind: 'distribute' }]],
    ['가로로 나란히 하고 간격 10px', [{ kind: 'direction', value: 'row' }, gap('both', '10px')]],
    ['flex로 하고 gap 12', [{ kind: 'direction', value: 'flex' }, gap('both', '12px')]],
    ['가로 말고 세로로 나란히', [{ kind: 'direction', value: 'column' }]],
    [
      '가로로 나란히, 간격 4px, 세로로 쌓아줘',
      [{ kind: 'direction', value: 'column' }, gap('both', '4px')],
    ],
  ])('%s', (text, intents) => {
    expect(read(text)).toEqual({ css: [], intents, reasons: [], hints: [] });
  });

  it('mixes with ordinary declarations and keeps the source words', () => {
    expect(read('배경 파랑 가로로 나란히')).toMatchObject({
      css: ['background-color: blue'],
      intents: [{ kind: 'direction', value: 'row' }],
      reasons: [],
    });
    expect(parseStyleRequest('글자색 빨강, 간격 10px로 해줘').layoutIntents).toEqual([
      { kind: 'gap', axis: 'both', value: '10px', source: '간격 10px로 해줘' },
    ]);
  });

  it.each([
    ['한 줄에 0개', 'invalid-value', '1~24 사이로 적어 주세요'],
    ['한 줄에 25개', 'invalid-value', '1~24 사이로 적어 주세요'],
    ['한 줄에 100개', 'invalid-value', '1~24 사이로 적어 주세요'],
    ['간격 -5px', 'invalid-value', undefined],
    ['3×2 배열', 'relative-or-ambiguous', '"한 줄에 3개씩"처럼 적어 주세요'],
    ['너무 붙어 있어', 'relative-or-ambiguous', '배치의 요소 사이 간격에서 숫자를 정해 주세요'],
    ['보기 좋게 배치해줘', 'unresolved-value', undefined],
  ])('%s → %s', (text, reason, hint) => {
    expect(read(text)).toEqual({ css: [], intents: [], reasons: [reason], hints: [hint] });
  });

  it.each([
    '줄간격 넓게',
    '버튼 왼쪽으로 3*3 배열로 해줘',
    '한 줄에 여러 개씩',
    '가로로 위에 나란히',
    '세로 왼쪽',
    '간격 10px 안 해줘',
  ])('%s 는 배치로 읽지 않는다', (text) => {
    const { css, intents, reasons } = read(text);
    expect([css, intents]).toEqual([[], []]);
    expect(reasons.length).toBeGreaterThan(0);
  });

  it('바꿔 읽은 문장에서 같은 배치를 다르게 말하면 고르지 않는다', () => {
    const { css, intents, reasons } = read('한 줄에 2개씩 하고 한 줄에 3개씩');
    expect([css, intents]).toEqual([[], []]);
    expect(reasons.length).toBeGreaterThan(0);
    expect(read('가로 말고 세로로 나란히').intents).toEqual([
      { kind: 'direction', value: 'column' },
    ]);
  });

  it.each(['간격 10 20', '간격 10 .5', '가로 간격 10 20px', '한 줄에 2 3개', '3×1 2 배열'])(
    '%s 는 숫자를 이어 붙이지 않고 에이전트에 넘긴다',
    (text) => {
      const { declarations, layoutIntents, failures } = parseStyleRequest(text);
      expect([declarations, layoutIntents]).toEqual([[], undefined]);
      expect(failures.length).toBeGreaterThan(0);
      expect(failures.every(({ deferredToAgent }) => deferredToAgent)).toBe(true);
    },
  );

  it('같은 배치를 다시 말하면 마지막 자리로 옮긴다', () => {
    expect(
      read('간격 10px, 가로 간격 4px, 간격 12px').intents.map((intent) =>
        'axis' in intent ? intent.axis : intent.kind,
      ),
    ).toEqual(['horizontal', 'both']);
  });

  it.each([
    ['한 줄에 하나씩', 1],
    ['한 줄에 둘씩 놓아줘', 2],
    ['한 줄에 셋씩', 3],
    ['한 줄에 넷', 4],
  ])('%s 는 단위 없이도 읽는다', (text, count) => {
    expect(read(text).intents).toEqual([{ kind: 'columns', count }]);
  });

  it.each([
    '가로 간격 10px 말고 20px',
    '세로 간격 10px 말고 20px',
    '가로 간격 10px 말고 세로 20px',
    '가로로 나란히 말고 20px',
  ])('%s 는 앞말의 속성을 붙여 거짓으로 적용하지 않는다', (text) => {
    const { css, intents, reasons } = read(text);
    expect([css, intents]).toEqual([[], []]);
    expect(reasons.length).toBeGreaterThan(0);
  });

  it.each<[string, readonly string[], readonly object[]]>([
    ['가로로 나란히 말고 간격 10px', [], [{ kind: 'gap', axis: 'both', value: '10px' }]],
    ['너비 100px 말고 간격 10px', [], [{ kind: 'gap', axis: 'both', value: '10px' }]],
    ['가로 간격 10px 말고 배경 빨강', ['background-color: red'], []],
  ])('%s 는 뒷말만 적용한다', (text, css, intents) => {
    expect(read(text)).toMatchObject({ css, intents });
  });

  it.each([
    '간격 10pz',
    '간격 10p',
    '간격 10deg',
    '가로 간격 3fr',
    '한 줄에 25개',
    '한 줄에 2.5개',
    'gap: abc',
    'gap: 10',
    'justify-content: middle',
    'align-items: 이상한값',
    'flex-direction: 가로',
    'grid-template-columns: repeat(2.5, 1fr)',
  ])('%s 는 적용하지 않고 실패로 알린다', (text) => {
    const { css, intents, reasons } = read(text);
    expect([css, intents]).toEqual([[], []]);
    expect(reasons.length).toBeGreaterThan(0);
  });

  it('leaves CSS notation and size words on the selected element', () => {
    expect(read('display: flex')).toMatchObject({ css: ['display: flex'], intents: [] });
    expect(read('gap: 10px')).toMatchObject({ css: ['gap: 10px'], intents: [] });
    expect(read('grid-template-columns: repeat(3, minmax(0, 1fr))').css).toHaveLength(1);
    expect(read('gap: url(x)').css).toEqual([]);
    expect(read('가운데 정렬')).toMatchObject({ css: ['text-align: center'], intents: [] });
    expect(read('글자 간격 2px')).toMatchObject({ css: ['letter-spacing: 2px'], intents: [] });
    expect(read('가로 200px').css).toEqual(['width: 200px']);
    expect(read('세로 길이 40px').css).toEqual(['height: 40px']);
  });
});
