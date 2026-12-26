import { describe, expect, it } from 'vitest';
import { createBaseline } from '../diff/baseline';
import { editReducer } from '../edit-store/reducer';
import { INITIAL_EDIT_STATE, type DraftPatch, type EditItem } from '../edit-store/types';
import { UUID_B, createEditItem } from '../testing/edit-item';
import { mergeLayoutIntents, type LayoutIntent } from './layout-intent';
import { resolveLayout, type LayoutBox } from './resolve-layout';

// INT-20261225-011031 — 어떤 순서로 조작해도 저장한 값이 미리보기와 같고 마지막 조작이 이긴다.

type Declaration = { readonly property: string; readonly value: string };
type Target = 'parent' | 'self';

const source = '조작';
const OPERATIONS: readonly LayoutIntent[] = [
  { kind: 'direction', value: 'row', source },
  { kind: 'direction', value: 'column', source },
  { kind: 'columns', count: 3, source },
  { kind: 'gap', axis: 'both', value: '12px', source },
  { kind: 'gap', axis: 'both', value: '4px', source },
  { kind: 'gap', axis: 'horizontal', value: '4px', source },
  { kind: 'gap', axis: 'horizontal', value: '9px', source },
  { kind: 'gap', axis: 'vertical', value: '4px', source },
  { kind: 'align', axis: 'horizontal', value: 'end', source },
  { kind: 'align', axis: 'vertical', value: 'start', source },
  { kind: 'distribute', source },
];
const FLEX: LayoutBox = {
  display: 'flex',
  'flex-direction': 'row',
  'flex-wrap': 'nowrap',
  'justify-content': 'normal',
  'align-items': 'normal',
  'justify-items': 'normal',
  'grid-template-columns': 'none',
  'row-gap': '4px',
  'column-gap': '4px',
  direction: 'ltr',
  'writing-mode': 'horizontal-tb',
};
const BOXES: readonly LayoutBox[] = [
  FLEX,
  { ...FLEX, 'flex-direction': 'column-reverse', 'align-items': 'flex-end' },
  { ...FLEX, display: 'grid', direction: 'rtl' },
  { ...FLEX, display: 'grid', 'grid-template-columns': '90px 90px', 'column-gap': '8px' },
];

const paint = (box: LayoutBox, declarations: readonly Declaration[]): LayoutBox => {
  const next: Record<string, string> = { ...box };
  for (const { property, value } of declarations) {
    for (const name of property === 'gap' ? ['row-gap', 'column-gap'] : [property]) {
      next[name] = value;
    }
  }
  return next as LayoutBox;
};

/** 지금 배치에서 효과가 없는 속성은 비교하지 않는다. */
const shown = (box: LayoutBox): readonly (string | undefined)[] => {
  const values: Readonly<Record<string, string>> = box;
  const only =
    box.display === 'flex' ? ['flex-direction'] : ['grid-template-columns', 'justify-items'];
  return ['display', 'justify-content', 'align-items', 'row-gap', 'column-gap', ...only].map(
    (property) =>
      // flex 에서 주축의 normal 은 시작 정렬과 같다.
      property === 'justify-content' && box.display === 'flex' && values[property] === 'normal'
        ? 'flex-start'
        : values[property],
  );
};

const draftOf = (box: LayoutBox, target: Target): EditItem => {
  const entries = Object.entries(box);
  // 부모에는 지금 화면에 걸리지 않은 @media 값이 작성 값으로 잡힌 상태를 섞는다.
  const inactive: Readonly<Record<string, string>> = {
    'flex-direction': 'column',
    'column-gap': '9px',
  };
  if (target === 'parent' && box['row-gap'] === box['column-gap']) {
    entries.push(['gap', box['row-gap']]);
  }
  const baseline = createBaseline(
    entries.map(([property, value]) => ({
      property,
      before:
        value === '90px 90px'
          ? 'repeat(2, 1fr)'
          : ((target === 'parent' ? inactive[property] : undefined) ?? value),
      beforeComputed: value,
    })),
    entries.map(([property, beforeComputed]) => ({ property, beforeComputed })),
  );
  const item = createEditItem({ changes: [], edits: {}, baseline });
  return { ...item, parentTarget: { reactTarget: item.reactTarget, baseline } };
};

const save = (
  item: EditItem,
  target: Target,
  declarations: readonly Declaration[],
  others: readonly EditItem[] = [],
): EditItem => {
  const patch: DraftPatch =
    target === 'parent'
      ? { parent: { declarations, affectedCount: 2 } }
      : {
          edits: Object.fromEntries(declarations.map(({ property, value }) => [property, value])),
          appendEdits: true,
        };
  const { items } = editReducer(
    { ...INITIAL_EDIT_STATE, items: [...others, item] },
    { type: 'draft/update', changeId: item.changeId, patch },
  );
  return items.at(-1) ?? item;
};

const savedOf = (item: EditItem, target: Target): readonly Declaration[] =>
  (target === 'parent' ? (item.parentChange?.changes ?? []) : item.changes).map(
    ({ property, after }) => ({ property, value: after }),
  );

/** 조작을 `confirmAt` 에서 한 번 확정하고 나머지를 이어서 확정한다. */
const mismatchOf = (
  first: LayoutBox,
  target: Target,
  operations: readonly LayoutIntent[],
  confirmAt: number,
): string | null => {
  let item = draftOf(first, target);
  let page = first;
  for (const round of [operations.slice(0, confirmAt), operations.slice(confirmAt)]) {
    let intents: readonly LayoutIntent[] = [];
    for (const operation of round) {
      intents = mergeLayoutIntents(intents, [operation]);
      const { declarations } = resolveLayout(page, intents);
      const again = resolveLayout(paint(page, declarations), [operation]).declarations;
      if (operation.kind !== 'columns' && again.length > 0) {
        return `마지막 조작이 졌다: ${JSON.stringify([target, operations, again])}`;
      }
    }
    const { declarations } = resolveLayout(page, intents);
    const preview = shown(paint(page, declarations));
    item = save(item, target, declarations);
    page = paint(first, savedOf(item, target));
    if (JSON.stringify(shown(page)) !== JSON.stringify(preview)) {
      return `저장 값이 다르다: ${JSON.stringify([target, confirmAt, operations, preview, page])}`;
    }
  }
  return null;
};

describe('배치 조작 불변 조건', () => {
  it.each(
    (['parent', 'self'] as const).flatMap((target) =>
      BOXES.map((box, index) => [target, index, box] as const),
    ),
  )('%s 상자 %i: 미리보기 = 저장, 마지막 조작이 이긴다', (target, _index, box) => {
    const mismatches: string[] = [];
    for (const a of OPERATIONS) {
      for (const b of OPERATIONS) {
        for (const c of OPERATIONS) {
          for (const confirmAt of [0, 2]) {
            const mismatch = mismatchOf(box, target, [a, b, c], confirmAt);
            if (mismatch !== null) {
              mismatches.push(mismatch);
            }
          }
        }
      }
    }
    expect(mismatches.slice(0, 3)).toEqual([]);
  });

  it('부모의 모든 값을 원복하면 부모 변경이 없다', () => {
    const gap = (axis: 'horizontal' | 'vertical' | 'both', value: string): LayoutIntent => ({
      kind: 'gap',
      axis,
      value,
      source,
    });
    const start: LayoutIntent = { kind: 'align', axis: 'horizontal', value: 'start', source };
    const changes: readonly LayoutIntent[] = [
      { kind: 'direction', value: 'column', source },
      { kind: 'direction', value: 'row', source },
      { kind: 'columns', count: 3, source },
      { kind: 'columns', count: 2, source },
      gap('both', '12px'),
      gap('horizontal', '9px'),
      gap('vertical', '9px'),
      { kind: 'distribute', source },
    ];
    const row: LayoutIntent = { kind: 'direction', value: 'row', source };
    const cases: readonly (readonly [LayoutBox, readonly LayoutIntent[]])[] = [
      [FLEX, [row, start, gap('both', '4px')]],
      [FLEX, [row, start, gap('horizontal', '4px'), gap('vertical', '4px')]],
      [{ ...FLEX, 'row-gap': 'normal', 'column-gap': 'normal' }, [row, start, gap('both', '0')]],
      [
        { ...FLEX, display: 'grid', 'grid-template-columns': '90px 90px', 'column-gap': '8px' },
        [{ kind: 'columns', count: 2, source }, gap('horizontal', '8px'), gap('vertical', '4px')],
      ],
    ];
    const left: string[] = [];
    for (const [box, restores] of cases) {
      for (const a of changes) {
        for (const b of changes) {
          // grid 의 주축 정렬은 처음 값으로 되돌리는 조작이 없다.
          if (box.display === 'grid' && [a, b].some(({ kind }) => kind === 'distribute')) {
            continue;
          }
          let item = draftOf(box, 'parent');
          for (const operation of [a, b, ...restores]) {
            const page = paint(box, savedOf(item, 'parent'));
            item = save(item, 'parent', resolveLayout(page, [operation]).declarations);
          }
          if (item.parentChange !== undefined) {
            left.push(JSON.stringify([a, b, restores, savedOf(item, 'parent')]));
          }
        }
      }
    }
    expect(left.slice(0, 3)).toEqual([]);
  });

  it('형제 A 확정 → B 선택 → A 유지·삭제·끄기 → B 확정에서도 저장 = 미리보기', () => {
    const mismatches: string[] = [];
    for (const box of [...BOXES, { ...FLEX, display: 'block' }]) {
      for (const a of OPERATIONS) {
        for (const b of OPERATIONS) {
          for (const c of [b, ...OPERATIONS.slice(0, 6)]) {
            for (const mode of ['keep', 'remove', 'off'] as const) {
              const draft = draftOf(box, 'parent');
              const first = save(draft, 'parent', resolveLayout(box, [a]).declarations);
              const isShown = mode === 'keep';
              const page = isShown ? paint(box, savedOf(first, 'parent')) : box;
              const { declarations } = resolveLayout(page, mergeLayoutIntents([b], [c]));
              const second = save(
                { ...draft, changeId: UUID_B },
                'parent',
                declarations,
                mode === 'remove' ? [] : [{ ...first, previewEnabled: isShown }],
              );
              const saved = shown(paint(page, savedOf(second, 'parent')));
              if (JSON.stringify(saved) !== JSON.stringify(shown(paint(page, declarations)))) {
                mismatches.push(JSON.stringify([mode, a, b, c, declarations, saved]));
              }
            }
          }
        }
      }
    }
    expect(mismatches.slice(0, 3)).toEqual([]);
  });

  it('부모 항목과 자식 항목이 같은 상자를 번갈아 확정해도 저장 = 미리보기', () => {
    const mismatches: string[] = [];
    for (const box of BOXES) {
      for (const [first, second] of [
        ['parent', 'self'],
        ['self', 'parent'],
      ] as const) {
        for (const a of OPERATIONS) {
          for (const b of OPERATIONS) {
            const { parentTarget, ...rest } = draftOf(box, 'self');
            if (parentTarget === undefined) {
              throw new Error('parentTarget expected');
            }
            const place = { ...rest.reactTarget, slotSelector: 'box' };
            const drafts = {
              parent: { ...rest, parentTarget: { ...parentTarget, reactTarget: place } },
              self: { ...rest, reactTarget: place },
            };
            const one = save(drafts[first], first, resolveLayout(box, [a]).declarations);
            const page = paint(box, savedOf(one, first));
            const { declarations } = resolveLayout(page, [b]);
            const two = save({ ...drafts[second], changeId: UUID_B }, second, declarations, [one]);
            const saved = shown(paint(page, savedOf(two, second)));
            if (JSON.stringify(saved) !== JSON.stringify(shown(paint(page, declarations)))) {
              mismatches.push(JSON.stringify([first, a, b, declarations, saved]));
            }
          }
        }
      }
    }
    expect(mismatches.slice(0, 3)).toEqual([]);
  });
});
