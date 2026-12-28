import type { SelfIntent } from './layout-intent';
import {
  LAYOUT_FIRST_HINT,
  LAYOUT_SAME_NOTE,
  VERTICAL_ROOM_NOTE,
  VERTICAL_WRITING_HINT,
  isFlippedSide,
  isSameLayoutValue,
  layoutTypeOf,
  trackCountOf,
  type LayoutAxis,
  type LayoutBox,
  type LayoutDeclaration,
  type LayoutFailure,
  type LayoutResolution,
} from './resolve-layout';

// INT-20261225-011033 §6.1·§6.2 — 상자 안에서 선택 요소 하나만 다르게 놓는 선언을 만든다(순수 함수).

export type PlacedEdit = {
  readonly axis: LayoutAxis;
  readonly value: string;
};

export type PlacementBase = {
  /** 정렬과 네 여백의 계산값. */
  readonly values: Readonly<Record<string, string>>;
  /** `auto` 로 걸린 여백. */
  readonly autos: readonly string[];
  /** 다른 항목이 `auto` 로 만든 여백을 그 항목 없이 읽은 값. */
  readonly withoutOthers: Readonly<Record<string, string>>;
};

export type SelfBox = {
  readonly position: string;
  /** `SELF_LAYOUT_PROPERTIES` 의 계산값. */
  readonly values: Readonly<Record<string, string>>;
  /** 순서에서 앞·뒤에 있는 형제 수. */
  readonly before: number;
  readonly after: number;
  /** 선택 요소나 형제가 남는 공간을 이미 채운다. */
  readonly isFilled: boolean;
  /** 이 항목이 저장한 이전 밀기. */
  readonly placed: Readonly<Record<string, PlacedEdit>>;
  /** `lifted` 에 든 이전 밀기만 걷고, 저장한 나머지 편집과 함께 적은 값을 순서대로 건 상태를 읽는다. */
  readonly readBase: (lifted: readonly string[]) => PlacementBase;
};

const OUT_OF_FLOW_HINT = '따로 떠 있는 요소(absolute·fixed)라 부모 배치를 따르지 않아요';
const FLEX_ONLY_HINT = '가로·세로 배치에서만 됩니다';
const GRID_ONLY_HINT = '격자(grid) 배치에서만 됩니다. 먼저 한 줄 개수를 정해 주세요';
const COLUMNS_FIRST_HINT = '한 줄 개수를 먼저 정해 주세요';
export const REORDER_HINT = '순서를 바꿔야 해요. 위쪽 도구의 순서 바꾸기로 옮겨 주세요';
const FILL_HEIGHT_NOTE = '세로 배치라 높이를 채웁니다';
const OPPOSITE_AUTO_NOTE = '반대쪽에 원래 자동 여백이 있어 끝까지 가지 않습니다';
const CROSS_AUTO_HINT = '원래 자동 여백이 있는 요소라 위치를 바꿀 수 없어요';
const NO_ROOM_NOTE = '남는 공간이 없으면 차이가 안 보일 수 있습니다';

const MAIN_MARGINS = {
  right: 'margin-left',
  left: 'margin-right',
  bottom: 'margin-top',
  top: 'margin-bottom',
} as const;
/** 밀기가 쓰는 속성과 방향. `align-self` 는 부모 방향에 따라 다르다. */
const AXIS_OF: Readonly<Record<string, LayoutAxis>> = {
  'margin-left': 'horizontal',
  'margin-right': 'horizontal',
  'margin-top': 'vertical',
  'margin-bottom': 'vertical',
  'justify-self': 'horizontal',
};
export const PLACEMENT_PROPERTIES = [...Object.keys(AXIS_OF), 'align-self'];

/** 확정할 때 저장할 배치 선언. 되돌린 값은 편집을 지우고, 이미 저장한 값은 뺀다. */
export const confirmedLayoutOf = (
  declarations: readonly LayoutDeclaration[],
): readonly LayoutDeclaration[] =>
  declarations
    .filter(({ isSaved }) => isSaved !== true)
    .map(({ isReset, axis, ...entry }) =>
      isReset === true ? { ...entry, value: '' } : { ...entry, ...(axis && { axis }) },
    );

const isValidIntent = (intent: SelfIntent): boolean => {
  switch (intent.kind) {
    case 'fill':
      return true;
    case 'span':
      return Number.isInteger(intent.count) && intent.count >= 1 && intent.count <= 24;
    case 'self-place':
      return intent.to === 'center' || Object.hasOwn(MAIN_MARGINS, intent.to);
    default:
      intent satisfies never;
      return false;
  }
};

/** `box` 는 같은 요청에서 바꾼 배치까지 반영한 부모다. */
export const resolveSelfLayout = (
  box: LayoutBox,
  self: SelfBox,
  intents: readonly SelfIntent[],
): LayoutResolution => {
  const declared = new Map<string, LayoutDeclaration>();
  /** 방향마다 마지막 밀기만 남긴다. */
  const placements = new Map<LayoutAxis, readonly LayoutDeclaration[]>();
  const notes = new Set<string>();
  const failures: LayoutFailure[] = [];
  const layout = layoutTypeOf(box.display);
  const isColumn = layout === 'flex' && box['flex-direction'].startsWith('column');

  for (const intent of intents) {
    const { source } = intent;
    const fail = (hint: string): void => void failures.push({ source, hint });
    const set = (property: string, value: string): void => {
      if (
        isSameLayoutValue(property, declared.get(property)?.value ?? self.values[property], value)
      ) {
        notes.add(LAYOUT_SAME_NOTE);
        return;
      }
      declared.delete(property);
      declared.set(property, { property, value, source });
    };
    if (!isValidIntent(intent)) {
      failures.push({ source, reason: 'invalid-value' });
    } else if (/^(?:absolute|fixed)$/.test(self.position)) {
      fail(OUT_OF_FLOW_HINT);
    } else if (intent.kind === 'span' && layout !== 'grid') {
      fail(GRID_ONLY_HINT);
    } else if (layout === undefined) {
      fail(LAYOUT_FIRST_HINT);
    } else if (!/^(?:horizontal-tb)?$/.test(box['writing-mode'])) {
      fail(VERTICAL_WRITING_HINT);
    } else if (intent.kind === 'span') {
      const max = trackCountOf(box['grid-template-columns']);
      if (intent.count === 1) {
        set('grid-column', 'auto');
      } else if (max === 0) {
        fail(COLUMNS_FIRST_HINT);
      } else if (intent.count > max) {
        fail(`한 줄이 ${max}칸이라 최대 ${max}칸까지 됩니다`);
      } else {
        set('grid-column', `span ${intent.count}`);
      }
    } else if (intent.kind === 'fill') {
      if (layout === 'grid') {
        fail(FLEX_ONLY_HINT);
        continue;
      }
      set('flex', '1');
      if (isColumn) {
        notes.add(FILL_HEIGHT_NOTE);
      }
    } else {
      const { to } = intent;
      const isHorizontal = to === 'center' ? isColumn : to === 'left' || to === 'right';
      const axis: LayoutAxis = isHorizontal ? 'horizontal' : 'vertical';
      const isEnd = (to === 'right' || to === 'bottom') !== isFlippedSide(box, isHorizontal);
      const isMain = to !== 'center' && layout === 'flex' && isHorizontal !== isColumn;
      // 앞에 있는 요소는 넘어갈 수 없다. 여백을 넣으면 이 요소는 그대로이고 다른 요소만 밀린다.
      if (isMain && !isEnd && self.before > 0) {
        fail(REORDER_HINT);
        continue;
      }
      // 같은 방향의 이전 밀기를 걷은 상태에서 다시 계산하고, 결과로 통째로 바꾼다.
      const lifted = Object.keys(self.placed).filter(
        (property) =>
          self.placed[property]?.axis === axis ||
          (AXIS_OF[property] ?? (isColumn ? 'horizontal' : 'vertical')) === axis,
      );
      const { values, autos, withoutOthers } = self.readBase(lifted);
      const wanted = to === 'center' ? undefined : MAIN_MARGINS[to];
      const next = new Map<string, string>();
      let hasOwnAuto = false;
      for (const margin of autos) {
        if (AXIS_OF[margin] === axis && margin !== wanted) {
          const value = withoutOthers[margin];
          if (value === undefined) {
            hasOwnAuto = true;
          } else {
            next.set(margin, value);
          }
        }
      }
      const isPushed = wanted !== undefined && autos.includes(wanted);
      if (isMain) {
        if (!isPushed) {
          next.set(wanted ?? '', 'auto');
        }
      } else if (hasOwnAuto) {
        // 자동 여백이 있으면 정렬이 듣지 않는다.
        fail(CROSS_AUTO_HINT);
        continue;
      } else if (!isPushed) {
        const side = to === 'center' ? to : isEnd ? 'end' : 'start';
        const property = layout === 'grid' && isHorizontal ? 'justify-self' : 'align-self';
        const value = layout === 'flex' && to !== 'center' ? `flex-${side}` : side;
        if (!isSameLayoutValue(property, values[property], value)) {
          next.set(property, value);
        }
      }
      // 기록이 같아도 뒤에 적은 값이 덮었을 수 있으므로 실제로 걸린 값까지 본다.
      const actual = next.size === 0 ? undefined : self.readBase([]);
      const isSaved =
        lifted.every((property) => next.has(property)) &&
        [...next].every(([property, value]) => {
          const placed = self.placed[property];
          return (
            placed?.axis === axis &&
            placed.value === value &&
            (value === 'auto'
              ? actual?.autos.includes(property) === true
              : isSameLayoutValue(property, actual?.values[property], value))
          );
        });
      placements.set(
        axis,
        isSaved
          ? []
          : [
              ...lifted
                .filter((property) => !next.has(property))
                .map((property) => ({
                  property,
                  value: autos.includes(property) ? 'auto' : values[property] || '0px',
                  source,
                  axis,
                  isReset: true,
                })),
              ...Array.from(next, ([property, value]) => ({ property, value, source, axis })),
            ],
      );
      if (hasOwnAuto) {
        notes.add(OPPOSITE_AUTO_NOTE);
      } else if (isSaved) {
        notes.add(LAYOUT_SAME_NOTE);
        continue;
      }
      if (to === 'center') {
        notes.add(`${isHorizontal ? '가로' : '세로'} 가운데로 맞춥니다`);
      }
      if (isMain && isEnd && self.after > 0) {
        notes.add(`뒤에 있는 요소 ${self.after}개도 함께 밀립니다`);
      }
      if (isMain && (self.isFilled || declared.has('flex'))) {
        notes.add(NO_ROOM_NOTE);
      }
      if (!isHorizontal) {
        notes.add(VERTICAL_ROOM_NOTE);
      }
    }
  }
  // 한 방향에서 걷은 속성을 다른 방향이 새로 쓰면 새 값이 이긴다.
  const placed = [...placements.values()].flat();
  for (const entry of [
    ...placed.filter(({ isReset }) => isReset === true),
    ...placed.filter(({ isReset }) => isReset !== true),
  ]) {
    declared.set(entry.property, entry);
  }
  return { declarations: [...declared.values()], notes: [...notes], failures };
};
