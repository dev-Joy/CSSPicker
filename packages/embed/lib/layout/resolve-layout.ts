import { validateStylePreviewDeclaration } from '@csspicker/shared';
import type { Baseline } from '../diff/baseline';
import type { BoxIntent } from './layout-intent';

// INT-20261225-011031 §6.4 — 현재 배치의 계산값과 의도로 CSS 선언을 만든다(순수 함수).

export const LAYOUT_BOX_PROPERTIES = [
  'display',
  'flex-direction',
  'flex-wrap',
  'justify-content',
  'align-items',
  'justify-items',
  'grid-template-columns',
  'row-gap',
  'column-gap',
  'direction',
  'writing-mode',
] as const;

/** 확정한 배치를 화면 값과 비교해야 하는 선택 요소의 속성(INT-20261225-011033). */
export const SELF_LAYOUT_PROPERTIES = [
  'align-self',
  'justify-self',
  'flex',
  'grid-column',
] as const;

export type LayoutBox = Readonly<Record<(typeof LAYOUT_BOX_PROPERTIES)[number], string>>;

/** Chromium 159 부터 `flex-end` 의 계산값이 `flow-end` 로 온다. 작성·비교에 쓰는 이름으로 되돌린다. */
export const flexSideOf = (value: string): string =>
  value.replace(/^((?:un)?safe )?flow-(start|end)$/, '$1flex-$2');

export const readLayoutBox = (element: Element): LayoutBox => {
  const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
  return Object.fromEntries(
    LAYOUT_BOX_PROPERTIES.map((property) => [
      property,
      flexSideOf(computed?.getPropertyValue(property) ?? ''),
    ]),
  ) as LayoutBox;
};

/** 처음 배치로 보관할 계산값. */
export const layoutEntriesOf = (
  element: Element,
): readonly { readonly property: string; readonly beforeComputed: string }[] => {
  const box = readLayoutBox(element);
  const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
  return Object.entries({
    ...box,
    ...Object.fromEntries(
      SELF_LAYOUT_PROPERTIES.map((name) => [
        name,
        flexSideOf(computed?.getPropertyValue(name) ?? ''),
      ]),
    ),
    ...(box['row-gap'] === box['column-gap'] ? { gap: box['row-gap'] } : {}),
  }).map(([property, beforeComputed]) => ({ property, beforeComputed }));
};

export type LayoutAxis = 'horizontal' | 'vertical';

export type LayoutDeclaration = {
  readonly property: string;
  readonly value: string;
  readonly source: string;
  /** 확정한 편집을 지워 보이는 값이다. 확정할 때 이 값 대신 그 편집을 지운다. */
  readonly isReset?: boolean;
  /** 이미 저장돼 있지만 화면에 없어 미리보기에만 함께 거는 값이다. 다시 저장하지 않는다. */
  readonly isSaved?: boolean;
  /** 선택 요소를 이 방향으로 민 선언이다. 같은 방향으로 다시 밀면 새 결과가 대신한다. */
  readonly axis?: LayoutAxis;
};

export type LayoutFailure = {
  readonly source: string;
  /** `reason` 의 공통 안내 대신 보여 줄 안내. */
  readonly hint?: string;
  readonly reason?: 'invalid-value';
};

export type LayoutResolution = {
  readonly declarations: readonly LayoutDeclaration[];
  readonly notes: readonly string[];
  readonly failures: readonly LayoutFailure[];
};

export const LAYOUT_FIRST_HINT = '먼저 가로 또는 세로를 고르세요';
export const LAYOUT_BLOCKED_HINT = '배치는 기본 상태에서 바꿔 주세요';
export const LAYOUT_SAME_NOTE = '이미 그렇게 되어 있습니다';
export const VERTICAL_WRITING_HINT = '세로쓰기에서는 바꿀 수 없어요';
const COLUMN_SPREAD_NOTE = '세로로 벌어집니다';
export const VERTICAL_ROOM_NOTE = '높이에 여유가 없으면 차이가 안 보일 수 있습니다';
const WRAP_GRID_HINT = '격자(grid) 배치는 한 줄 개수로 줄을 나눕니다';
const COLUMN_WRAP_NOTE = '세로 배치라 넘치면 옆 줄로 넘어갑니다';

/** 새 속성이 대신하는 이전 속성. 확정한 편집을 합칠 때도 같은 규칙을 쓴다. */
export const SUPERSEDED_BY: Readonly<Record<string, readonly string[]>> = {
  gap: ['row-gap', 'column-gap'],
  'flex-direction': ['grid-template-columns', 'justify-items'],
  'grid-template-columns': ['flex-direction', 'flex-wrap'],
};

/** `한 줄에 N개` 가 만드는 값의 칸 수. */
const columnsOf = (value: string): number =>
  Number(/^repeat\((\d+), minmax\(0(?:px)?, 1fr\)\)$/.exec(value)?.[1] ?? 0);

/** 선 이름을 뺀 칸들. 괄호 안은 나누지 않는다. */
const tracksOf = (value: string): readonly string[] =>
  value.replace(/\[[^\]]*\]/g, ' ').match(/(?:\([^()]*\)|[^\s(])+/g) ?? [];

/** 한 줄의 칸 수. 셀 수 없으면 0. */
export const trackCountOf = (value: string): number =>
  columnsOf(value) || (/^(?:none|subgrid)|repeat/.test(value) ? 0 : tracksOf(value).length);

/** 계산값에서 너비가 같은 칸의 수. 칸마다 1px 까지는 나누면서 생긴 차이로 본다. */
const equalTracksOf = (value: string): number => {
  const tracks = tracksOf(value);
  const widths = tracks.map((track) => (/^[\d.]+px$/.test(track) ? parseFloat(track) : NaN));
  return Math.max(...widths) - Math.min(...widths) <= 1 ? widths.length : 0;
};

/** 요청한 값이 지금 배치와 같은지. */
export const isSameLayoutValue = (property: string, current = '', next = ''): boolean => {
  if (property === 'grid-template-columns') {
    // 칸 수만 보는 것은 `한 줄에 N개` 뿐이다. 다른 값은 칸 너비까지 정한 것이라 그대로 비교한다.
    const count = columnsOf(next);
    return (
      current === next || (count > 0 && count === (columnsOf(current) || equalTracksOf(current)))
    );
  }
  const normalize = (value: string): string =>
    value === 'normal' || value === '0'
      ? '0px'
      : // `flex: 1` 과 `span 2` 를 브라우저가 풀어 쓴 값.
        value.replace(/^1 1 0(?:%|px)$/, '1').replace(/ \/ auto$/, '');
  return normalize(current.trim()) === normalize(next.trim());
};

/** 칸 너비를 남는 공간에 맞춰 똑같이 나누는 작성 값. */
const FLUID_COLUMNS_RE = /^(?:(?:minmax\([^(),]+,\s*1fr\)|1fr)(?:\s+|$))+$/;

/** 확정하려는 값이 처음 화면과 같아 저장할 필요가 없는지. `display` 는 확정한 뒤의 값이다. */
export const isFirstLayoutValue = (
  property: string,
  after: string,
  baseline: Baseline,
  display: string,
): boolean => {
  const { before = null, beforeComputed = '' } = baseline.get(property) ?? {};
  if (beforeComputed === '') {
    return false;
  }
  if (property === 'grid-template-columns' && after !== beforeComputed) {
    // 고정 폭 칸은 개수가 같아도 `한 줄에 N개` 와 모양이 다르다.
    const authored = (before ?? '').trim().replace(/^repeat\(\d+,\s*(.+)\)$/, '$1');
    return FLUID_COLUMNS_RE.test(authored) && isSameLayoutValue(property, beforeComputed, after);
  }
  return (
    isSameLayoutValue(property, beforeComputed, after) ||
    // flex 에서 주축의 normal 은 시작 정렬과 같다.
    (`${property} ${after} ${beforeComputed}` === 'justify-content flex-start normal' &&
      display.endsWith('flex'))
  );
};

const columnsValueOf = (count: number): string => `repeat(${count}, minmax(0, 1fr))`;

/** 문장·컨트롤이 만든 의도를 선언으로 바꾸기 전에 한곳에서 검사한다. */
const isValidIntent = (intent: BoxIntent): boolean => {
  switch (intent.kind) {
    case 'direction':
      return ['row', 'column', 'flex'].includes(intent.value);
    case 'columns':
      return validateStylePreviewDeclaration('grid-template-columns', columnsValueOf(intent.count))
        .ok;
    case 'gap':
      return (
        ['both', 'horizontal', 'vertical'].includes(intent.axis) &&
        validateStylePreviewDeclaration('row-gap', intent.value).ok
      );
    case 'align':
      return (
        ['horizontal', 'vertical'].includes(intent.axis) &&
        ['start', 'center', 'end'].includes(intent.value)
      );
    case 'wrap':
      return ['wrap', 'nowrap'].includes(intent.value);
    case 'distribute':
      return true;
    default:
      intent satisfies never;
      return false;
  }
};

export const layoutTypeOf = (display = ''): string | undefined =>
  /(?:flex|grid)$/.exec(display)?.[0];

/** 화면의 왼쪽·위가 시작이 아니라 끝인 방향인지. */
export const isFlippedSide = (box: Readonly<Record<string, string>>, isHorizontal: boolean) => {
  const { 'flex-direction': direction = '' } = box;
  const isMain = isHorizontal !== direction.startsWith('column');
  const isReversed = isMain ? direction.endsWith('reverse') : box['flex-wrap'] === 'wrap-reverse';
  return (
    (isHorizontal && box['direction'] === 'rtl') !==
    (layoutTypeOf(box['display']) === 'flex' && isReversed)
  );
};

export const resolveLayout = (
  box: LayoutBox,
  intents: readonly BoxIntent[],
  /** 다른 화면 크기에 쓸 값이면 지금 화면과 같아도 빼지 않는다. */
  isElsewhere = false,
): LayoutResolution & { readonly box: LayoutBox } => {
  const current: Record<string, string> = { ...box };
  const declared = new Map<string, LayoutDeclaration>();
  const notes = new Set<string>();
  const failures: LayoutFailure[] = [];
  const isVerticalWriting = !/^(?:horizontal-tb)?$/.test(box['writing-mode']);

  for (const intent of intents) {
    const { source } = intent;
    if (!isValidIntent(intent)) {
      failures.push({ source, reason: 'invalid-value' });
      continue;
    }
    let changed = false;
    const set = (property: string, value: string, isForced = isElsewhere): void => {
      if (!isForced && isSameLayoutValue(property, current[property], value)) {
        return;
      }
      changed = true;
      for (const old of [property, ...(SUPERSEDED_BY[property] ?? [])]) {
        declared.delete(old);
      }
      declared.set(property, { property, value, source });
      current[property] = value;
    };
    const layout = layoutTypeOf(current['display']);

    if (intent.kind === 'direction') {
      if (layout !== 'flex' || isElsewhere) {
        set('display', 'flex', true);
      }
      if (intent.value !== 'flex') {
        set('flex-direction', intent.value, layout !== 'flex' || isElsewhere);
      }
    } else if (intent.kind === 'columns') {
      if (layout !== 'grid' || isElsewhere) {
        set('display', 'grid', true);
      }
      set('grid-template-columns', columnsValueOf(intent.count), layout !== 'grid' || isElsewhere);
    } else if (layout === undefined) {
      failures.push({ source, hint: LAYOUT_FIRST_HINT });
      continue;
    } else if (isVerticalWriting && !(intent.kind === 'gap' && intent.axis === 'both')) {
      failures.push({ source, hint: VERTICAL_WRITING_HINT });
      continue;
    } else if (intent.kind === 'gap') {
      if (intent.axis === 'both') {
        const isSame = ['row-gap', 'column-gap'].every((property) =>
          isSameLayoutValue(property, current[property], intent.value),
        );
        if (!isSame || isElsewhere) {
          set('gap', intent.value, true);
          current['row-gap'] = current['column-gap'] = intent.value;
        }
      } else {
        set(intent.axis === 'horizontal' ? 'column-gap' : 'row-gap', intent.value);
      }
    } else {
      const isColumn = layout === 'flex' && (current['flex-direction'] ?? '').startsWith('column');
      if (intent.kind === 'wrap') {
        if (layout === 'grid') {
          failures.push({ source, hint: WRAP_GRID_HINT });
          continue;
        }
        // `wrap-reverse` 도 이미 다음 줄로 넘어간다.
        if (isElsewhere || !(intent.value === 'wrap' && current['flex-wrap'] === 'wrap-reverse')) {
          set('flex-wrap', intent.value);
        }
        if (isColumn && intent.value === 'wrap') {
          notes.add(COLUMN_WRAP_NOTE);
        }
      } else if (intent.kind === 'distribute') {
        set('justify-content', 'space-between');
        if (isColumn) {
          notes.add(COLUMN_SPREAD_NOTE);
        }
      } else {
        const isHorizontal = intent.axis === 'horizontal';
        const isMain = layout === 'flex' && isHorizontal !== isColumn;
        const side =
          intent.value === 'center' || !isFlippedSide(current, isHorizontal)
            ? intent.value
            : intent.value === 'start'
              ? 'end'
              : 'start';
        const value = layout === 'flex' && side !== 'center' ? `flex-${side}` : side;
        const property = isMain
          ? 'justify-content'
          : isHorizontal && layout === 'grid'
            ? 'justify-items'
            : 'align-items';
        // 주축의 normal 은 시작 정렬과 같다.
        if (
          isElsewhere ||
          !(value === 'flex-start' && isMain && /^(?:normal)?$/.test(current[property] ?? ''))
        ) {
          set(property, value);
        }
        if (changed && !isHorizontal) {
          notes.add(VERTICAL_ROOM_NOTE);
        }
      }
    }
    if (!changed) {
      notes.add(LAYOUT_SAME_NOTE);
    }
  }
  return {
    declarations: [...declared.values()],
    notes: [...notes],
    failures,
    box: current as LayoutBox,
  };
};
