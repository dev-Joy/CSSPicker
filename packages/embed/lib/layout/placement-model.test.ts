import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createBaseline } from '../diff/baseline';
import {
  confirmedDeclarationsOf,
  confirmedPatchOf,
  savedLayoutOf,
} from '../edit-store/confirmed-patch';
import { editReducer } from '../edit-store/reducer';
import { INITIAL_EDIT_STATE, type DraftPatch, type EditItem } from '../edit-store/types';
import {
  applyInlineStylePreview,
  clearInlineStylePreview,
  type InlineStyleApplyResult,
} from '../preview/inline-style';
import { createPreviewEngine, type PreviewEngine } from '../preview/engine';
import { PREVIEW_ATTR, buildPreviewRule, parentPreviewKey } from '../preview/rule';
import { referencePatchOf, type CopiedReference } from '../style-copy/compose-reference-edits';
import { UUID_A, createEditItem, testReactTarget } from '../testing/edit-item';
import { mergeLayoutIntents, type LayoutIntent } from './layout-intent';
import { LAYOUT_SAME_NOTE, layoutEntriesOf } from './resolve-layout';
import { confirmedLayoutOf } from './resolve-self-layout';

// INT-20261225-011033 §6.1 — 밀기를 어떤 순서로 저장해도 미리보기에서 본 위치가 저장되는지 전수로 본다.
// 실제 해석·미리보기·규칙·리듀서를 돌리고, 여기서는 위치 판정만 따로 계산한다.

type Side = 'left' | 'right' | 'top' | 'bottom' | 'center';
type Action = Side | 'row' | 'column' | 'columns' | 'toggle' | 'confirm' | 'copy' | 'cancelCopy';
/** 요청문에 직접 적는 값. 파서가 실제로 읽는 문장의 결과다. */
const TYPED = {
  '바깥 여백 10px': { margin: '10px' },
  '바깥 여백 없애줘': { margin: '0px' },
  '왼쪽 바깥 여백 10px': { 'margin-left': '10px' },
  'margin-left auto': { 'margin-left': 'auto' },
  'align-self: center': { 'align-self': 'center' },
  'justify-self: end': { 'justify-self': 'end' },
  'flex: none': { flex: 'none' },
} as const;
/** 배치 밖에서 편집을 바꾸는 나머지 조작. */
const OTHERS = [
  ...(Object.keys(TYPED) as (keyof typeof TYPED)[]),
  'fill',
  'span',
  'unspan',
  'wrap',
  'margin control',
  'ai margin',
  'ai align',
  'reset parent',
  'raw css',
] as const;
type AnyAction = Action | (typeof OTHERS)[number];
type Model = {
  readonly item: EditItem;
  readonly pending: readonly LayoutIntent[];
  /** 확정하지 않은 직접 적은 값과 AI 값. */
  readonly typed?: Readonly<Record<string, string>>;
  readonly ai?: Readonly<Record<string, string>>;
  /** 사용자가 `auto` 여백을 직접 적었다. */
  readonly isAutoTyped?: boolean;
  /** 다른 요소에서 가져온 스타일. */
  readonly copied?: CopiedReference;
};

const ACTIONS: readonly Action[] = [
  'left',
  'right',
  'top',
  'bottom',
  'center',
  'row',
  'column',
  'columns',
  'toggle',
  'confirm',
  'copy',
  'cancelCopy',
];
const DEPTH = 4;
const WALKS = 25;
const PARENTS = {
  가로: 'display: flex; flex-direction: row',
  세로: 'display: flex; flex-direction: column',
  reverse: 'display: flex; flex-direction: row-reverse',
  rtl: 'display: flex; flex-direction: row; direction: rtl',
  grid: 'display: grid; grid-template-columns: 90px 90px',
} as const;
const MARGINS = {
  없음: '',
  '왼쪽 auto': 'margin-left: auto',
  '오른쪽 auto': 'margin-right: auto',
  양쪽: 'margin-left: auto; margin-right: auto',
  '위쪽 auto': 'margin-top: auto',
} as const;
const SELF_NAMES = [
  'margin-left',
  'margin-right',
  'margin-top',
  'margin-bottom',
  'align-self',
  'justify-self',
  'flex',
  'grid-column',
];

let engine: PreviewEngine;
beforeAll(() => {
  engine = createPreviewEngine({ doc: document });
});
afterEach(() => {
  clearInlineStylePreview(document);
  engine.clear();
  document.body.replaceChildren();
});
afterAll(() => {
  engine.destroy();
});

const find = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
const read = (id: string, names: readonly string[]): Record<string, string> => {
  const computed = getComputedStyle(find(id));
  return Object.fromEntries(
    names.map((name) => {
      const value = computed.getPropertyValue(name);
      // 테스트 DOM 은 처음 값을 비워 돌려준다.
      return [name, value === '0px' || (value === 'auto' && name.endsWith('self')) ? '' : value];
    }),
  );
};

/** 부모는 지금 배치에서 효력이 있는 값만 본다. */
const readBox = (): Record<string, string> =>
  read('box', [
    'display',
    getComputedStyle(find('box')).display === 'grid' ? 'grid-template-columns' : 'flex-direction',
  ]);

/** 저장한 값만 화면에 건다. 미리보기를 끄면 규칙만 빠지고 표식은 남는다. */
const showSaved = (item: EditItem, isOn = item.previewEnabled): void => {
  clearInlineStylePreview(document);
  engine.clear();
  for (const [id, key, changes] of [
    ['self', item.changeId, item.changes],
    ['box', parentPreviewKey(item.changeId), item.parentChange?.changes ?? []],
  ] as const) {
    find(id).setAttribute(PREVIEW_ATTR, key);
    engine.set(key, buildPreviewRule({ changeId: key, changes }));
    engine.toggle(key, isOn);
  }
};

const listOf = (values: Readonly<Record<string, string>> = {}) =>
  Object.entries(values).map(([property, value]) => ({ property, value }));

const preview = ({ item, pending, typed, ai }: Model): InlineStyleApplyResult | null => {
  showSaved(item);
  const saved = savedLayoutOf(item);
  return pending.length + listOf(typed).length + listOf(ai).length === 0
    ? null
    : applyInlineStylePreview(document, {
        changeId: item.changeId,
        declarations: listOf(typed),
        target: { scope: 'instance', mountTokens: ['i-1'] },
        intents: pending,
        ...(ai === undefined ? {} : { llmPatches: [{ target: 'self', declarations: listOf(ai) }] }),
        ...(saved === undefined ? {} : { saved }),
      });
};

const reduce = (item: EditItem, action: Parameters<typeof editReducer>[1]): EditItem => {
  const state = { ...INITIAL_EDIT_STATE, items: [item] };
  return editReducer(state, action).items[0] as EditItem;
};

const update = (item: EditItem, patch: DraftPatch): EditItem =>
  reduce(item, { type: 'draft/update', changeId: item.changeId, patch });

const COPY: Pick<CopiedReference, 'groups' | 'reference'> = {
  groups: { color: { color: 'red' }, spacing: { 'padding-left': '30px' } },
  reference: { location: null, classTokens: [], selector: '#ref', tokens: [], previewed: false },
};

const confirm = ({ item, typed, ai }: Model, result: InlineStyleApplyResult | null): EditItem => {
  const { layout, parentChildCount = 0 } = result ?? {};
  const own = confirmedDeclarationsOf(listOf(typed), layout?.declarations, listOf(ai));
  const parent = confirmedLayoutOf(layout?.parentDeclarations ?? []);
  return own.length + parent.length === 0
    ? item
    : update(
        item,
        confirmedPatchOf(
          own,
          parent.length === 0
            ? undefined
            : { declarations: parent, affectedCount: parentChildCount },
        ),
      );
};

const TYPED_SET: Readonly<Record<string, Readonly<Record<string, string>>>> = TYPED;
const INTENTS: Readonly<Record<string, LayoutIntent>> = {
  row: { kind: 'direction', value: 'row', source: 'row' },
  column: { kind: 'direction', value: 'column', source: 'column' },
  columns: { kind: 'columns', count: 2, source: 'columns' },
  fill: { kind: 'fill', source: 'fill' },
  span: { kind: 'span', count: 2, source: 'span' },
  unspan: { kind: 'span', count: 1, source: 'unspan' },
  wrap: { kind: 'wrap', value: 'wrap', source: 'wrap' },
};

const step = (model: Model, action: AnyAction): Model => {
  const typed = TYPED_SET[action];
  if (typed !== undefined) {
    const isAutoTyped = model.isAutoTyped === true || Object.values(typed).includes('auto');
    return { ...model, isAutoTyped, typed: { ...model.typed, ...typed } };
  }
  switch (action) {
    case 'ai margin':
      return { ...model, ai: { margin: '3px 5px' } };
    case 'ai align':
      return { ...model, ai: { 'align-self': 'end', 'flex-grow': '2' } };
    case 'margin control':
      return {
        ...model,
        item: update(model.item, { edits: { 'margin-top': '5' }, units: { 'margin-top': 'px' } }),
      };
    case 'reset parent':
      return { ...model, item: update(model.item, { parent: null }) };
    case 'raw css':
      return { ...model, item: update(model.item, { rawCss: 'color: blue' }) };
    case 'toggle':
      return {
        ...model,
        item: reduce(model.item, {
          type: 'item/togglePreview',
          changeId: model.item.changeId,
          enabled: !model.item.previewEnabled,
        }),
      };
    case 'confirm':
      return {
        ...model,
        item: confirm(model, preview(model)),
        pending: [],
        typed: {},
        ai: {},
      };
    case 'copy': {
      const { edits, units, styleReference } = model.item;
      const copied: CopiedReference = {
        ...COPY,
        base: { edits, units, styleReference },
        enabled: null,
      };
      const enabled = ['color', 'spacing'] as const;
      return {
        // 기준을 고르기 시작하면 확정 전 미리보기를 걷는다.
        pending: [],
        isAutoTyped: model.isAutoTyped === true,
        item: update(model.item, referencePatchOf(copied, model.item, enabled)),
        copied: { ...copied, enabled },
      };
    }
    case 'cancelCopy': {
      const { copied, ...rest } = model;
      return copied === undefined
        ? model
        : { ...rest, item: update(model.item, referencePatchOf(copied, model.item, null)) };
    }
    default: {
      const intent = INTENTS[action] ?? {
        kind: 'self-place',
        to: action as Side,
        source: action,
      };
      return { ...model, pending: mergeLayoutIntents(model.pending, [intent]) };
    }
  }
};

/** 브라우저의 배치 규칙대로 지금 놓인 쪽을 구한다. 알 수 없으면 null. */
const sideOf = (isHorizontal: boolean): Side | null => {
  const self = read('self', SELF_NAMES);
  const box = getComputedStyle(find('box'));
  const [first, last]: readonly [Side, Side] = isHorizontal ? ['left', 'right'] : ['top', 'bottom'];
  const autos = [first, last].map((side) => self[`margin-${side}`] === 'auto');
  if (autos[0] || autos[1]) {
    return autos[0] && autos[1] ? 'center' : autos[0] ? last : first;
  }
  const isGrid = box.display === 'grid';
  const direction = box.flexDirection || 'row';
  const isMain = !isGrid && isHorizontal === direction.startsWith('row');
  const isReversed =
    (isHorizontal && box.direction === 'rtl') !== (isMain && direction.endsWith('reverse'));
  const [start, end] = isReversed ? [last, first] : [first, last];
  if (isMain) {
    return start;
  }
  const value = self[isGrid && isHorizontal ? 'justify-self' : 'align-self'] ?? '';
  return value.endsWith('start')
    ? start
    : value.endsWith('end')
      ? end
      : value === 'center'
        ? value
        : null;
};
const isColumn = (): boolean => {
  const { display, flexDirection } = getComputedStyle(find('box'));
  return display === 'flex' && flexDirection.startsWith('column');
};

const isHorizontalOf = (to: Side): boolean =>
  to === 'center' ? isColumn() : to === 'left' || to === 'right';

const violationOf = (model: Model): string | null => {
  showSaved(model.item);
  const before = [sideOf(false), sideOf(true)];
  const result = preview(model);
  const { layout } = result ?? {};
  if (result === null) {
    return null;
  }
  const places = model.pending.flatMap((intent) =>
    intent.kind === 'self-place' && !layout?.failures.some(({ source }) => source === intent.source)
      ? [intent]
      : [],
  );
  const seen = {
    // 선택 요소의 배치를 말하지 않으면 꺼 둔 나머지 값은 보이지 않는다.
    self:
      model.item.previewEnabled || layout?.declarations.some(({ axis }) => axis !== undefined)
        ? read('self', SELF_NAMES)
        : null,
    box: model.item.previewEnabled || layout?.parentDeclarations.length ? readBox() : null,
  };
  const saved = confirm(model, result);
  showSaved(saved, true);
  const stored = {
    self: seen.self === null ? null : read('self', SELF_NAMES),
    box: seen.box === null ? null : readBox(),
  };
  const isSame = layout?.notes.includes(LAYOUT_SAME_NOTE) === true;
  if (
    (result.applied || (isSame && model.item.previewEnabled)) &&
    JSON.stringify(seen) !== JSON.stringify(stored)
  ) {
    return `본 것 ${JSON.stringify(seen)} 저장 ${JSON.stringify(stored)}`;
  }
  // 같은 방향으로 여러 번 말하면 마지막만 남는다.
  const last = new Map(places.map(({ to }) => [isHorizontalOf(to), to]));
  // 밀기 하나만 말했으면 이미 그렇다는 안내는 그 밀기를 가리킨다.
  const isOnlyPlace =
    model.pending.length === 1 && listOf(model.typed).length + listOf(model.ai).length === 0;
  for (const [isHorizontal, to] of last) {
    // 페이지나 사용자가 반대쪽에 auto 를 두었을 때만 끝까지 가지 못해도 된다.
    const isHeld =
      to !== 'center' &&
      (find('self').style.getPropertyValue(`margin-${to}`) === 'auto' ||
        model.isAutoTyped === true) &&
      layout?.notes.some((note) => note.startsWith('반대쪽에 원래'));
    if (isHeld) {
      continue;
    }
    if (sideOf(isHorizontal) !== to) {
      return `${to} 요청이 ${sideOf(isHorizontal)}: ${JSON.stringify(stored)} ${layout?.notes.join()}`;
    }
    if (isSame && isOnlyPlace && before[Number(isHorizontal)] !== to) {
      return `${to} 요청에 이미 그렇다고 하지만 화면은 ${before[Number(isHorizontal)]}`;
    }
  }
  const autos = Object.entries(saved.edits).filter(([, value]) => value === 'auto');
  const names = autos.map(([property]) => property);
  if (
    model.isAutoTyped !== true &&
    [
      ['margin-left', 'margin-right'],
      ['margin-top', 'margin-bottom'],
    ].some((pair) => pair.every((name) => names.includes(name)))
  ) {
    return `양쪽 auto 저장: ${JSON.stringify(saved.edits)}`;
  }
  return null;
};

const keyOf = ({ item, pending, copied, typed, ai }: Model): string =>
  JSON.stringify([
    item.changes.map(({ property, after }) => [property, after]),
    item.edits,
    Object.entries(item.placed ?? {}),
    item.parentChange?.changes.map(({ property, after }) => [property, after]),
    item.previewEnabled,
    pending,
    typed,
    ai,
    copied?.base.edits,
    item.styleReference?.direct,
  ]);

const CASES = Object.entries(PARENTS).flatMap(([parent, box]) =>
  Object.entries(MARGINS).map(([margin, self]) => [parent, margin, box, self] as const),
);

const startOf = (boxCss: string, selfCss: string): Model => {
  document.body.innerHTML = `<section id="box" style="${boxCss}"><b id="self"
      data-cp-mount="i-1" style="${selfCss}"></b><i></i></section>`;
  const authored = selfCss
    .split('; ')
    .filter(Boolean)
    .map((entry) => ({
      property: entry.split(':')[0] ?? '',
      before: 'auto',
      beforeComputed: '0px',
    }));
  return {
    pending: [],
    item: createEditItem({
      changeId: UUID_A,
      changes: [],
      baseline: createBaseline(authored, []),
      layoutBaseline: createBaseline(authored, layoutEntriesOf(find('self'))),
      parentTarget: {
        reactTarget: testReactTarget,
        baseline: createBaseline([], layoutEntriesOf(find('box'))),
      },
    } as Partial<EditItem>),
  };
};

describe('저장한 밀기의 상태 모델', () => {
  it.each(CASES)(
    '%s 부모, 원래 여백 %s',
    (_parent, _margin, boxCss, selfCss) => {
      const start = startOf(boxCss, selfCss);
      const visited = new Set([keyOf(start)]);
      let frontier: readonly (readonly [Model, readonly Action[]])[] = [[start, []]];
      const found: string[] = [];
      for (let depth = 0; depth < DEPTH; depth += 1) {
        const next: (readonly [Model, readonly Action[]])[] = [];
        for (const [model, path] of frontier) {
          for (const action of ACTIONS) {
            const moved = step(model, action);
            const key = keyOf(moved);
            if (visited.has(key)) {
              continue;
            }
            visited.add(key);
            const steps = [...path, action];
            const violation = violationOf(moved);
            if (violation !== null) {
              found.push(`${steps.join(' → ')}: ${violation}`);
            }
            next.push([moved, steps]);
          }
        }
        frontier = next;
      }
      expect(visited.size).toBeGreaterThan(100);
      expect(found.slice(0, 5)).toEqual([]);
    },
    60_000,
  );

  it.each(CASES)(
    '%s 부모, 원래 여백 %s 에서 가져온 뒤 다시 밀고 취소한다',
    (_parent, _margin, boxCss, selfCss) => {
      const start = startOf(boxCss, selfCss);
      const found: string[] = [];
      const run = (model: Model, path: readonly Action[]): Model =>
        path.reduce((now, action) => {
          const next = step(now, action);
          const violation = violationOf(next);
          if (violation !== null) {
            found.push(`${path.join(' → ')} (${action}): ${violation}`);
          }
          return next;
        }, model);
      const sides = ['left', 'right', 'top', 'center'] as const;
      const placeAt = (model: Model) => {
        showSaved(model.item, true);
        return read('self', SELF_NAMES);
      };
      for (const first of sides) {
        const copied = run(start, [first, 'confirm', 'copy']);
        for (const second of sides) {
          for (const middle of [[], ['column', 'confirm'], ['toggle']] as const) {
            const moved = run(copied, [...middle, second, 'confirm']);
            const cancelled = run(moved, ['cancelCopy']);
            // 취소는 가져온 값만 되돌리고 그 뒤에 민 위치는 남긴다.
            expect(placeAt(cancelled)).toEqual(placeAt(moved));
            for (const third of sides) {
              run(cancelled, [third]);
            }
          }
        }
      }
      expect(found.slice(0, 5)).toEqual([]);
    },
    60_000,
  );

  it.each(CASES)(
    '%s 부모, 원래 여백 %s 에서 다른 편집과 섞는다',
    (parent, margin, boxCss, selfCss) => {
      const start = startOf(boxCss, selfCss);
      const found: string[] = [];
      const run = (path: readonly AnyAction[]): void => {
        let model = start;
        for (const [index, action] of path.entries()) {
          model = step(model, action);
          const violation = violationOf(model);
          if (violation !== null) {
            found.push(`${path.slice(0, index + 1).join(' → ')}: ${violation}`);
            return;
          }
        }
      };
      const sides = ['left', 'right', 'center'] as const;
      const paths = sides.flatMap((first) =>
        OTHERS.flatMap((other): (readonly AnyAction[])[] => [
          ...sides.flatMap((third): (readonly AnyAction[])[] => [
            [first, 'confirm', other, 'confirm', third, 'confirm'],
            [first, 'confirm', other, third],
          ]),
          [first, 'confirm', other, 'confirm', 'toggle', first, 'confirm', first],
        ]),
      );
      // 원래 여백 5가지에 나눠 돌려 부모마다 모든 조합을 한 번씩 본다.
      const margins = Object.keys(MARGINS);
      for (const [index, path] of paths.entries()) {
        if (index % margins.length === margins.indexOf(margin)) {
          run(path);
        }
      }
      // 나머지 순서는 표본으로 본다. 씨앗이 같으므로 결과는 늘 같다.
      let seed = [...`${parent}${margin}`].reduce((sum, letter) => sum + letter.charCodeAt(0), 7);
      const pick = (): AnyAction => {
        seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
        const all: readonly AnyAction[] = [...ACTIONS, ...OTHERS, 'confirm', 'confirm', 'confirm'];
        return all[Math.floor((seed / 2_147_483_648) * all.length)] ?? 'confirm';
      };
      for (let walk = 0; walk < WALKS; walk += 1) {
        run(Array.from({ length: 9 }, pick));
      }
      expect(found.toSorted((left, right) => left.length - right.length).slice(0, 5)).toEqual([]);
    },
    60_000,
  );
});
