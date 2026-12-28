import { describe, expect, it } from 'vitest';
import { mergeLayoutIntents, type LayoutIntent, type SelfIntent } from './layout-intent';
import { resolveLayout, trackCountOf, type LayoutBox } from './resolve-layout';
import {
  REORDER_HINT,
  confirmedLayoutOf,
  resolveSelfLayout,
  type PlacementBase,
  type SelfBox,
} from './resolve-self-layout';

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
type Item = Partial<SelfBox> & Partial<PlacementBase>;
const self = ({ autos = [], withoutOthers = {}, ...overrides }: Item = {}): SelfBox => {
  const values = {
    'align-self': 'auto',
    'justify-self': 'auto',
    flex: '0 1 auto',
    'grid-column': 'auto',
    ...overrides.values,
  };
  return {
    position: 'static',
    before: 0,
    after: 0,
    isFilled: false,
    placed: {},
    readBase: () => ({ values, autos, withoutOthers }),
    ...overrides,
    values,
  };
};
const source = '문장';
type To = Extract<SelfIntent, { kind: 'self-place' }>['to'];
const place = (to: To): SelfIntent => ({ kind: 'self-place', to, source });
const fill: SelfIntent = { kind: 'fill', source };
const span = (count: number): SelfIntent => ({ kind: 'span', count, source });

const run = (parent: Partial<LayoutBox>, item: Item, ...intents: readonly SelfIntent[]) => {
  const { declarations, notes, failures } = resolveSelfLayout(box(parent), self(item), intents);
  return {
    css: declarations.map(({ property, value }) => `${property}: ${value}`).join('; '),
    notes: notes.join(' / '),
    hint: failures.map(({ hint, reason }) => hint ?? reason).join(' / '),
  };
};

const COLUMN = { 'flex-direction': 'column' };
const GRID = { display: 'grid', 'grid-template-columns': '100px 100px 100px' };

describe('resolveSelfLayout (INT-20261225-011033 §6.1)', () => {
  it.each<[string, SelfIntent, string, string, string]>([
    ['오른쪽', place('right'), 'margin-left: auto', 'align-self: flex-end', 'justify-self: end'],
    ['왼쪽', place('left'), 'margin-right: auto', 'align-self: flex-start', 'justify-self: start'],
    ['위', place('top'), 'align-self: flex-start', 'margin-bottom: auto', 'align-self: start'],
    ['아래', place('bottom'), 'align-self: flex-end', 'margin-top: auto', 'align-self: end'],
    ['가운데', place('center'), 'align-self: center', 'align-self: center', 'align-self: center'],
    ['채우기', fill, 'flex: 1', 'flex: 1', ''],
    ['칸', span(2), '', '', 'grid-column: span 2'],
  ])('%s 는 가로·세로·grid 에 맞는 값을 쓴다', (_name, intent, row, column, grid) => {
    expect([{}, COLUMN, GRID].map((parent) => run(parent, {}, intent).css)).toEqual([
      row,
      column,
      grid,
    ]);
    // 배치가 없으면 아무것도 적용하지 않고 이유를 알린다.
    expect(run({ display: 'block' }, {}, intent)).toMatchObject({
      css: '',
      hint: expect.stringMatching(/먼저/),
    });
  });

  it.each<[string, Partial<LayoutBox>, To, string]>([
    ['row-reverse 오른쪽', { 'flex-direction': 'row-reverse' }, 'right', 'margin-left: auto'],
    ['row-reverse 왼쪽', { 'flex-direction': 'row-reverse' }, 'left', 'margin-right: auto'],
    ['column-reverse 위', { 'flex-direction': 'column-reverse' }, 'top', 'margin-bottom: auto'],
    [
      'column-reverse 오른쪽',
      { 'flex-direction': 'column-reverse' },
      'right',
      'align-self: flex-end',
    ],
    ['rtl row 오른쪽', { direction: 'rtl' }, 'right', 'margin-left: auto'],
    ['rtl row 위', { direction: 'rtl' }, 'top', 'align-self: flex-start'],
    ['rtl column 오른쪽', { ...COLUMN, direction: 'rtl' }, 'right', 'align-self: flex-start'],
    ['rtl grid 오른쪽', { ...GRID, direction: 'rtl' }, 'right', 'justify-self: start'],
    ['rtl grid 위', { ...GRID, direction: 'rtl' }, 'top', 'align-self: start'],
    ['wrap-reverse 위', { 'flex-wrap': 'wrap-reverse' }, 'top', 'align-self: flex-end'],
    [
      'rtl column wrap-reverse 오른쪽',
      { ...COLUMN, direction: 'rtl', 'flex-wrap': 'wrap-reverse' },
      'right',
      'align-self: flex-end',
    ],
    [
      'grid 는 flex 값에 영향받지 않는다',
      { ...GRID, 'flex-wrap': 'wrap-reverse' },
      'top',
      'align-self: start',
    ],
  ])('%s', (_name, parent, to, css) => {
    expect(run(parent, {}, place(to)).css).toBe(css);
  });

  // 뒤로 밀면 뒤 요소와 함께 움직이고, 앞으로는 앞 요소를 넘을 수 없다.
  it.each<[string, Partial<LayoutBox>, To, To]>([
    ['row', {}, 'right', 'left'],
    ['column', COLUMN, 'bottom', 'top'],
    ['row-reverse', { 'flex-direction': 'row-reverse' }, 'left', 'right'],
    ['column-reverse', { 'flex-direction': 'column-reverse' }, 'top', 'bottom'],
    ['rtl row', { direction: 'rtl' }, 'left', 'right'],
    ['rtl row-reverse', { direction: 'rtl', 'flex-direction': 'row-reverse' }, 'right', 'left'],
  ])('%s 에서 끝에 다른 요소가 있을 때 (§6.2)', (_name, parent, toEnd, toStart) => {
    const middle = { before: 1, after: 2 };
    expect(run(parent, middle, place(toEnd))).toMatchObject({
      css: expect.stringMatching(/^margin-\w+: auto$/),
      notes: expect.stringContaining('뒤에 있는 요소 2개도 함께 밀립니다'),
    });
    expect(run(parent, middle, place(toStart))).toMatchObject({ css: '', hint: REORDER_HINT });
    expect(run(parent, { before: 0, after: 2 }, place(toStart))).toMatchObject({
      css: expect.stringMatching(/^margin-\w+: auto$/),
      hint: '',
    });
    expect(run(parent, { before: 2 }, place(toEnd)).notes).not.toContain('함께');
  });

  it('축을 알리고, 남는 공간이 없을 수 있으면 알린다', () => {
    expect(run({}, {}, place('center')).notes).toContain('세로 가운데');
    expect(run(COLUMN, {}, place('center')).notes).toContain('가로 가운데');
    expect(run(COLUMN, {}, fill).notes).toContain('높이를 채웁니다');
    expect(run({}, { isFilled: true }, place('right')).notes).toContain('남는 공간이 없으면');
    expect(run({}, {}, place('right')).notes).toBe('');
  });

  it('칸 수를 넘거나 셀 수 없으면 적용하지 않는다 (FR-7)', () => {
    expect(run(GRID, {}, span(3)).css).toBe('grid-column: span 3');
    expect(run(GRID, {}, span(5))).toMatchObject({
      css: '',
      hint: '한 줄이 3칸이라 최대 3칸까지 됩니다',
    });
    for (const value of ['none', 'subgrid', 'repeat(auto-fill, 100px)']) {
      expect(run({ ...GRID, 'grid-template-columns': value }, {}, span(2))).toMatchObject({
        css: '',
        hint: '한 줄 개수를 먼저 정해 주세요',
      });
    }
    expect([0, 2.5, 25, NaN].map((count) => run(GRID, {}, span(count)).hint)).toEqual(
      Array(4).fill('invalid-value'),
    );
  });

  it.each([
    ['[a] 1fr [b c] 2fr', 2],
    ['minmax(0, 1fr) 100px', 2],
    ['fit-content(10px) minmax(10px, 20px) 5px', 3],
    ['repeat(4, minmax(0, 1fr))', 4],
    ['none', 0],
    ['', 0],
  ])('%s 는 %d칸이다', (value, count) => {
    expect(trackCountOf(value)).toBe(count);
  });

  it('떠 있는 요소와 세로쓰기에는 적용하지 않는다', () => {
    for (const intent of [place('right'), fill]) {
      expect(run({}, { position: 'absolute' }, intent)).toMatchObject({
        css: '',
        hint: expect.stringContaining('따로'),
      });
      expect(run({ 'writing-mode': 'vertical-rl' }, {}, intent).hint).toContain('세로쓰기');
    }
  });

  it('이미 같은 값이면 새 선언을 만들지 않는다', () => {
    const values = { 'align-self': 'flex-end', flex: '1 1 0%', 'grid-column': 'span 2 / auto' };
    expect(run({}, { values }, place('bottom'), fill)).toMatchObject({
      css: '',
      notes: expect.stringContaining('이미 그렇게'),
    });
    expect(run(GRID, { values }, span(2)).css).toBe('');
    expect(run(GRID, { values }, span(1)).css).toBe('grid-column: auto');
  });

  it('같은 축에서는 마지막 요청만 남고 확정한 반대쪽 auto 는 걷는다', () => {
    expect(run({}, {}, place('right'), place('left')).css).toBe('margin-right: auto');
    // 다른 항목이 넣은 auto 는 그 항목 없이 읽은 값으로 이긴다.
    expect(
      run({}, { autos: ['margin-left'], withoutOthers: { 'margin-left': '8px' } }, place('left'))
        .css,
    ).toBe('margin-left: 8px; margin-right: auto');
    expect(run({}, { autos: ['margin-right'] }, place('right'))).toMatchObject({
      css: 'margin-left: auto',
      notes: expect.stringContaining('원래 자동 여백'),
    });
  });
});

describe('저장한 밀기를 새 밀기로 바꾼다 (INT-20261225-011033 §6.1·§7)', () => {
  /** 이전 밀기를 저장한 상자. covered 는 뒤에 적은 값이 덮어 실제로는 걸리지 않은 상태다. */
  const saved = (
    property: string,
    value: string,
    { autos = [], covered = false }: { autos?: readonly string[]; covered?: boolean } = {},
  ): Item => {
    const values = { 'align-self': 'auto', 'justify-self': 'auto' };
    const withoutOthers = {};
    return {
      placed: { [property]: { axis: 'horizontal', value } },
      readBase: (lifted) =>
        lifted.length > 0 || covered
          ? { values, autos, withoutOthers }
          : {
              values: { ...values, [property]: value },
              autos: [...autos, property],
              withoutOthers,
            },
    };
  };

  it('화면과 저장값이 모두 요청과 같을 때만 이미 그렇다고 알린다', () => {
    expect(run({}, saved('margin-left', 'auto'), place('right'))).toMatchObject({
      css: '',
      notes: expect.stringContaining('이미 그렇게'),
    });
    expect(run({}, { autos: ['margin-left'] }, place('right')).notes).toContain('이미 그렇게');
    for (const item of [
      saved('margin-left', 'auto', { covered: true }),
      { autos: ['margin-left', 'margin-right'] },
    ]) {
      expect(run({}, item, place('right')).notes).not.toContain('이미 그렇게');
    }
  });

  it('원래 자동 여백으로 충분하면 저장한 반대쪽만 지운다', () => {
    const { declarations } = resolveSelfLayout(
      box(),
      self(saved('margin-left', 'auto', { autos: ['margin-right'] })),
      [place('left')],
    );
    expect(declarations).toMatchObject([{ property: 'margin-left', isReset: true }]);
    expect(confirmedLayoutOf(declarations)).toMatchObject([{ property: 'margin-left', value: '' }]);
  });

  it('부모 방향이 바뀌어 다른 속성을 써도 같은 방향의 이전 밀기를 지운다', () => {
    expect(run(COLUMN, saved('margin-left', 'auto'), place('left')).css).toBe(
      'margin-left: 0px; align-self: flex-start',
    );
    expect(run({}, saved('justify-self', 'end'), place('left')).css).toBe(
      'justify-self: auto; margin-right: auto',
    );
    // 세로 부모에서 좌우로 민 align-self 는 가로 부모가 되어도 좌우 밀기다.
    expect(run({}, saved('align-self', 'flex-end'), place('left')).css).toBe(
      'align-self: auto; margin-right: auto',
    );
    // 다른 방향의 밀기는 그대로 둔다.
    expect(run({}, saved('margin-left', 'auto'), place('top')).css).toBe('align-self: flex-start');
  });

  it('자동 여백이 정렬을 막으면 적용하지 않고 이유를 알린다', () => {
    expect(run(COLUMN, { autos: ['margin-left'] }, place('left'))).toMatchObject({
      css: '',
      hint: expect.stringContaining('자동 여백'),
    });
  });
});

describe('줄바꿈과 의도 합치기 (INT-20261225-011033 FR-1)', () => {
  const wrap = (parent: Partial<LayoutBox>, value: 'wrap' | 'nowrap' = 'wrap') =>
    resolveLayout(box(parent), [{ kind: 'wrap', value, source }]);

  it('flex 상자에만 적용한다', () => {
    expect(wrap({}).declarations).toEqual([{ property: 'flex-wrap', value: 'wrap', source }]);
    expect(wrap(COLUMN).notes).toEqual(['세로 배치라 넘치면 옆 줄로 넘어갑니다']);
    expect(wrap({ 'flex-wrap': 'wrap' }).declarations).toEqual([]);
    expect(wrap({ 'flex-wrap': 'wrap-reverse' }).declarations).toEqual([]);
    expect(wrap({ 'flex-wrap': 'wrap-reverse' }, 'nowrap').declarations).toHaveLength(1);
    expect(wrap(GRID)).toMatchObject({
      declarations: [],
      failures: [{ hint: expect.stringContaining('한 줄 개수') }],
    });
    expect(wrap({ display: 'block' }).failures).toHaveLength(1);
  });

  it('같은 요청에서 바꾼 배치를 돌려준다', () => {
    const { box: next } = resolveLayout(box({ display: 'block' }), [
      { kind: 'columns', count: 3, source },
    ]);
    expect(resolveSelfLayout(next, self(), [span(3)]).declarations).toHaveLength(1);
    expect(resolveSelfLayout(next, self(), [span(4)]).declarations).toHaveLength(0);
  });

  it('축이 같은 밀기만 서로를 대신한다', () => {
    const merged = (earlier: LayoutIntent, later: LayoutIntent) =>
      mergeLayoutIntents([earlier], [later]).length;
    expect(merged(place('left'), place('right'))).toBe(1);
    expect(merged(place('top'), place('bottom'))).toBe(1);
    expect(merged(place('left'), place('top'))).toBe(2);
    expect(merged(fill, place('top'))).toBe(2);
  });
});
