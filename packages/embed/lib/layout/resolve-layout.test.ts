import { describe, expect, it } from 'vitest';
import { createBaseline } from '../diff/baseline';
import { mergeLayoutIntents, type LayoutIntent } from './layout-intent';
import { chooseLayoutTarget } from './layout-target';
import {
  LAYOUT_FIRST_HINT,
  LAYOUT_SAME_NOTE,
  isFirstLayoutValue,
  layoutEntriesOf,
  readLayoutBox,
  resolveLayout,
  type LayoutBox,
} from './resolve-layout';

const box = (overrides: Partial<LayoutBox> = {}): LayoutBox => ({
  display: 'flex',
  'flex-direction': 'row',
  'flex-wrap': 'nowrap',
  'justify-content': 'normal',
  'align-items': 'normal',
  'justify-items': 'normal',
  'grid-template-columns': 'none',
  'row-gap': 'normal',
  'column-gap': 'normal',
  direction: 'ltr',
  'writing-mode': 'horizontal-tb',
  ...overrides,
});
const source = '문장';
const direction = (value: 'row' | 'column' | 'flex'): LayoutIntent => ({
  kind: 'direction',
  value,
  source,
});
const columns = (count: number): LayoutIntent => ({ kind: 'columns', count, source });
const gap = (axis: 'both' | 'horizontal' | 'vertical', value: string): LayoutIntent => ({
  kind: 'gap',
  axis,
  value,
  source,
});
const align = (
  axis: 'horizontal' | 'vertical',
  value: 'start' | 'center' | 'end',
): LayoutIntent => ({ kind: 'align', axis, value, source });
const css = (overrides: Partial<LayoutBox>, ...intents: LayoutIntent[]): string =>
  resolveLayout(box(overrides), intents)
    .declarations.map(({ property, value }) => `${property}: ${value}`)
    .join('; ');

describe('resolveLayout (INT-20261225-011031 §6.4)', () => {
  it.each<[string, Partial<LayoutBox>, LayoutIntent, string]>([
    ['row 가로 끝', {}, align('horizontal', 'end'), 'justify-content: flex-end'],
    ['row 세로 가운데', {}, align('vertical', 'center'), 'align-items: center'],
    [
      'row-reverse 가로 시작',
      { 'flex-direction': 'row-reverse' },
      align('horizontal', 'start'),
      'justify-content: flex-end',
    ],
    [
      'row-reverse 세로 끝',
      { 'flex-direction': 'row-reverse' },
      align('vertical', 'end'),
      'align-items: flex-end',
    ],
    [
      'column 가로 끝',
      { 'flex-direction': 'column' },
      align('horizontal', 'end'),
      'align-items: flex-end',
    ],
    [
      'column 세로 가운데',
      { 'flex-direction': 'column' },
      align('vertical', 'center'),
      'justify-content: center',
    ],
    [
      'column-reverse 가로 시작',
      { 'flex-direction': 'column-reverse' },
      align('horizontal', 'start'),
      'align-items: flex-start',
    ],
    [
      'column-reverse 세로 시작',
      { 'flex-direction': 'column-reverse' },
      align('vertical', 'start'),
      'justify-content: flex-end',
    ],
    ['grid 가로 끝', { display: 'grid' }, align('horizontal', 'end'), 'justify-items: end'],
    ['grid 세로 시작', { display: 'grid' }, align('vertical', 'start'), 'align-items: start'],
    [
      'rtl row 왼쪽',
      { direction: 'rtl' },
      align('horizontal', 'start'),
      'justify-content: flex-end',
    ],
    [
      'rtl column 오른쪽',
      { direction: 'rtl', 'flex-direction': 'column' },
      align('horizontal', 'end'),
      'align-items: flex-start',
    ],
    [
      'rtl grid 왼쪽',
      { display: 'grid', direction: 'rtl' },
      align('horizontal', 'start'),
      'justify-items: end',
    ],
    [
      'rtl row-reverse 오른쪽',
      { direction: 'rtl', 'flex-direction': 'row-reverse' },
      align('horizontal', 'end'),
      'justify-content: flex-end',
    ],
    [
      'wrap-reverse 위',
      { 'flex-wrap': 'wrap-reverse' },
      align('vertical', 'start'),
      'align-items: flex-end',
    ],
    ['양쪽 끝', {}, { kind: 'distribute', source }, 'justify-content: space-between'],
    [
      'grid 양쪽 끝',
      { display: 'inline-grid' },
      { kind: 'distribute', source },
      'justify-content: space-between',
    ],
    ['block 가로', { display: 'block' }, direction('row'), 'display: flex; flex-direction: row'],
    [
      'grid 세로',
      { display: 'grid' },
      direction('column'),
      'display: flex; flex-direction: column',
    ],
    ['block flex', { display: 'block' }, direction('flex'), 'display: flex'],
    ['inline-flex 세로', { display: 'inline-flex' }, direction('column'), 'flex-direction: column'],
    [
      '한 줄 3개',
      { display: 'block' },
      columns(3),
      'display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))',
    ],
    [
      'inline-grid 한 줄 2개',
      { display: 'inline-grid' },
      columns(2),
      'grid-template-columns: repeat(2, minmax(0, 1fr))',
    ],
    ['간격', {}, gap('both', '10px'), 'gap: 10px'],
    ['가로 간격', {}, gap('horizontal', '10px'), 'column-gap: 10px'],
    ['세로 간격', {}, gap('vertical', '20px'), 'row-gap: 20px'],
    ['간격 없애기', { 'row-gap': '8px' }, gap('both', '0'), 'gap: 0'],
  ])('%s', (_name, overrides, intent, expected) => {
    expect(css(overrides, intent)).toBe(expected);
  });

  it('evaluates intents in order against the layout made so far', () => {
    expect(css({ display: 'block' }, direction('row'), gap('both', '10px'))).toBe(
      'display: flex; flex-direction: row; gap: 10px',
    );
    const early = resolveLayout(box({ display: 'block' }), [gap('both', '10px'), direction('row')]);
    expect(early.failures).toEqual([{ source, hint: LAYOUT_FIRST_HINT }]);
    expect(css({ display: 'block' }, direction('column'), columns(3))).toBe(
      'display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))',
    );
    expect(css({}, gap('horizontal', '4px'), gap('both', '10px'))).toBe('gap: 10px');
    expect(css({}, align('horizontal', 'end'), align('vertical', 'end'))).toBe(
      'justify-content: flex-end; align-items: flex-end',
    );
  });

  it('says so instead of declaring a value that is already there', () => {
    for (const intent of [
      direction('row'),
      direction('flex'),
      gap('both', '0'),
      align('horizontal', 'start'),
    ]) {
      expect(resolveLayout(box(), [intent])).toMatchObject({
        declarations: [],
        notes: [LAYOUT_SAME_NOTE],
      });
    }
    // 앞 의도로 바뀐 값은 처음 값이라도 다시 선언해야 한다.
    expect(css({ 'column-gap': '4px' }, gap('both', '9px'), gap('horizontal', '4px'))).toBe(
      'gap: 9px; column-gap: 4px',
    );
  });

  it('refuses axis changes in vertical writing and non-layout boxes', () => {
    const vertical = resolveLayout(box({ 'writing-mode': 'vertical-rl' }), [
      align('horizontal', 'end'),
    ]);
    expect(vertical).toMatchObject({ declarations: [], failures: [{ source }] });
    const block = resolveLayout(box({ display: 'block' }), [{ kind: 'distribute', source }]);
    expect(block).toMatchObject({ declarations: [], failures: [{ hint: LAYOUT_FIRST_HINT }] });
  });

  it('notes that a column spreads vertically', () => {
    expect(
      resolveLayout(box({ 'flex-direction': 'column' }), [{ kind: 'distribute', source }]).notes,
    ).toEqual(['세로로 벌어집니다']);
  });
});

describe('무효 값 (§6.4)', () => {
  const raw = (value: object): LayoutIntent => ({ source, ...value }) as LayoutIntent;
  it.each([
    columns(2.5),
    columns(0),
    columns(25),
    columns(Number.NaN),
    gap('both', '10pz'),
    gap('horizontal', 'abc'),
    gap('vertical', '-1px'),
    raw({ kind: 'direction', value: '가' }),
    raw({ kind: 'align', axis: 'horizontal', value: 'middle' }),
    raw({ kind: 'align', axis: 'diagonal', value: 'start' }),
    raw({ kind: 'gap', axis: 'diagonal', value: '1px' }),
    raw({ kind: 'unknown' }),
  ])('%j 는 선언 없이 실패로 남긴다', (intent) => {
    for (const display of ['block', 'flex', 'grid']) {
      expect(resolveLayout(box({ display }), [intent])).toEqual({
        declarations: [],
        notes: [],
        failures: [{ source, reason: 'invalid-value' }],
      });
    }
  });
});

describe('이미 그 칸 수인 grid (§7)', () => {
  it.each(['100px 100px 100px', '[a] 100.33px [b] 100.33px 100.34px [c]'])(
    '%s 는 3칸과 같다',
    (tracks) => {
      const current = box({ display: 'grid', 'grid-template-columns': tracks });
      expect(resolveLayout(current, [columns(3)])).toMatchObject({
        declarations: [],
        notes: [LAYOUT_SAME_NOTE],
      });
      expect(resolveLayout(current, [columns(2)]).declarations).toHaveLength(1);
    },
  );
  it('너비가 다르거나 grid 가 아니면 새로 정한다', () => {
    const uneven = { 'grid-template-columns': '100px 200px 100px' };
    expect(css({ display: 'grid', ...uneven }, columns(3))).toContain('repeat(3');
    const hidden = { display: 'block', 'grid-template-columns': 'repeat(3, minmax(0px, 1fr))' };
    expect(css(hidden, columns(3))).toContain('repeat(3');
  });
});

describe('flex-end 의 계산값이 flow-end 인 브라우저', () => {
  const withComputed = (values: Readonly<Record<string, string>>): Element => {
    const view = {
      getComputedStyle: () => ({ getPropertyValue: (property: string) => values[property] ?? '' }),
    };
    return { ownerDocument: { defaultView: view } } as unknown as Element;
  };

  it.each([
    ['flow-end', 'flex-end', 'end'],
    ['flow-start', 'flex-start', 'start'],
  ] as const)('%s 를 %s 와 같은 값으로 본다', (computed, authored, side) => {
    const element = withComputed({ ...box(), 'align-items': computed });
    expect(readLayoutBox(element)['align-items']).toBe(authored);
    expect(resolveLayout(readLayoutBox(element), [align('vertical', side)])).toMatchObject({
      declarations: [],
      notes: [LAYOUT_SAME_NOTE],
    });
    const baseline = createBaseline([], layoutEntriesOf(element));
    expect(isFirstLayoutValue('align-items', authored, baseline, 'flex')).toBe(true);
  });

  it('safe 를 유지하고 다른 값은 바꾸지 않는다', () => {
    const element = withComputed({
      'justify-content': 'safe flow-end',
      'align-items': 'end',
      display: 'flow-root',
    });
    expect(readLayoutBox(element)).toMatchObject({
      'justify-content': 'safe flex-end',
      'align-items': 'end',
      display: 'flow-root',
    });
  });
});

describe('세로 정렬 안내 (R-3)', () => {
  const note = '높이에 여유가 없으면 차이가 안 보일 수 있습니다';
  it('세로 정렬을 바꿀 때만 알린다', () => {
    expect(resolveLayout(box(), [align('vertical', 'end')]).notes).toEqual([note]);
    expect(
      resolveLayout(box({ 'flex-direction': 'column' }), [align('vertical', 'end')]).notes,
    ).toEqual([note]);
    expect(resolveLayout(box(), [align('horizontal', 'end')]).notes).toEqual([]);
    expect(
      resolveLayout(box({ 'align-items': 'center' }), [align('vertical', 'center')]).notes,
    ).toEqual([LAYOUT_SAME_NOTE]);
  });
});

describe('chooseLayoutTarget (§6.3)', () => {
  it.each([
    [true, 3, 0, undefined, 'parent'],
    [true, 1, 2, undefined, 'self'],
    [false, 3, 2, undefined, 'inside'],
    [true, 3, 2, undefined, 'choose'],
    [true, 1, 0, undefined, 'parent'],
    [false, 3, 1, undefined, 'blocked'],
    [true, 3, 2, 'self', 'self'],
    [true, 3, 2, 'parent', 'parent'],
    [false, 3, 2, 'self', 'self'],
    [false, 3, 2, 'parent', 'inside'],
  ] as const)(
    'parentAllowed=%s 부모 자식 %s 안쪽 %s 답 %s → %s',
    (parentAllowed, parentChildCount, selfChildCount, answer, expected) => {
      expect(
        chooseLayoutTarget({
          parentAllowed,
          parentChildCount,
          selfChildCount,
          ...(answer === undefined ? {} : { answer }),
        }),
      ).toBe(expected);
    },
  );
});

describe('mergeLayoutIntents', () => {
  it('keeps the later one per kind and axis and puts a new layout first', () => {
    const merged = mergeLayoutIntents(
      [gap('both', '10px'), align('vertical', 'end')],
      [direction('row'), gap('both', '4px'), gap('horizontal', '2px')],
    );
    expect(merged).toEqual([
      direction('row'),
      align('vertical', 'end'),
      gap('both', '4px'),
      gap('horizontal', '2px'),
    ]);
    expect(mergeLayoutIntents([direction('row')], [columns(3)])).toEqual([columns(3)]);
    expect(mergeLayoutIntents([], [gap('both', '1px'), direction('row')])[0]).toEqual(
      gap('both', '1px'),
    );
  });
});
