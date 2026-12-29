import type { StructuredRequest } from '@csspicker/shared';
import type { LayoutIntent } from '../layout/layout-intent';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import type { RequestState } from './state-phrases';

// INT-20261225-011032 §6.2·§6.4 — 추측하지 않고 버튼으로 고르게 하는 값.

export type SpaceSide = 'top' | 'right' | 'bottom' | 'left';

/** INT-20261225-011034 — 미리보지 않고 뜻만 전달하는 요청. 배치는 화면을 보고 선언으로 바꾼다. */
export type ParsedStructuredRequest = Pick<
  StructuredRequest,
  'kind' | 'viewport' | 'declarations' | 'text'
> & { readonly intents?: readonly LayoutIntent[] };

export type ChoiceOption = {
  readonly label: string;
  /** INT-20261225-011039 — 버튼에 보일 색. 선택한 요소에서 계산한 뒤에만 있다. */
  readonly swatch?: string;
  readonly effect:
    | {
        readonly type: 'declare';
        readonly declarations: readonly { readonly property: string; readonly value: string }[];
      }
    | { readonly type: 'request'; readonly request: ParsedStructuredRequest }
    /** 입력란 전체를 이 문장으로 바꾼다. */
    | { readonly type: 'replace-text'; readonly text: string }
    /** INT-20261225-011040 — 이어받을 대상. */
    | { readonly type: 'adjust'; readonly key: string };
};

export type StyleRequestChoice = {
  readonly source: string;
  /** 문장에서 이 말보다 앞에 있는 선언 수. 고른 값을 말한 자리에 넣는 데 쓴다. */
  readonly at?: number;
  /** 고른 값을 쓸 상태. 없으면 기본 상태다. */
  readonly state?: RequestState;
} & (
  | {
      readonly kind: 'level';
      readonly target: 'shadow' | 'space' | 'radius';
      /** 여백에만 쓴다. 비어 있으면 네 방향이다. */
      readonly sides?: readonly SpaceSide[];
      /** 안쪽·바깥쪽을 말했을 때만 있다. */
      readonly property?: 'padding' | 'margin';
    }
  | { readonly kind: 'space-side'; readonly sides: readonly SpaceSide[]; readonly value: string }
  | { readonly kind: 'object-fit' }
  /** INT-20261225-011033 — `줄바꿈 안 되게` 가 요소 배치인지 글자인지. */
  | { readonly kind: 'nowrap' }
  /** `닫기` 를 누르면 입력란을 dismissText 로 바꾼다. 없으면 버튼만 숨긴다. */
  | {
      readonly kind: 'options';
      readonly label: string;
      readonly options: readonly ChoiceOption[];
      readonly dismissText?: string;
      /** 한 말에 고르기가 둘일 때 구분하는 바꿀 속성. */
      readonly property?: string;
    }
  /** 색은 항상 2개이고, 말하지 않았거나 모르는 색은 빈 문자열이다. */
  | { readonly kind: 'gradient'; readonly direction?: string; readonly colors: readonly string[] }
);

type Unsourced<T> = T extends unknown ? Omit<T, 'source' | 'at'> : never;

export type UnsourcedChoice = Unsourced<StyleRequestChoice>;

/** 고르기 하나에 사용자가 고른 답. level 은 약하게부터 0~2 다. */
export type StyleChoicePick = {
  readonly side?: string;
  readonly level?: string;
  readonly fit?: string;
  readonly wrap?: string;
  readonly direction?: string;
  readonly from?: string;
  readonly to?: string;
  /** 고른 options 의 순번. */
  readonly option?: string;
};

/** 고르지 않고 닫는다. */
export const DISMISS_OPTION = 'dismiss';

export type OpenStyleChoice = {
  readonly choice: StyleRequestChoice;
  readonly pick: StyleChoicePick;
};

export const LEVEL_VALUES: Readonly<Record<string, readonly string[]>> = {
  shadow: [SHADOW_VALUE_OF.soft, SHADOW_VALUE_OF.medium, SHADOW_VALUE_OF.strong],
  space: ['8px', '16px', '24px'],
  radius: ['4px', '8px', '16px'],
};

export const styleChoiceKey = (choice: UnsourcedChoice): string => {
  const { kind, target, property, sides, state, source } = choice as Record<string, unknown>;
  const parts = [kind, target, property, sides];
  return `choice:${[...parts, ...(state ? [state] : []), ...(kind === 'options' ? [source] : [])].join(':')}`;
};

/** 고른 답이 배치 요청이면 그 의도. */
export const intentOfPick = (
  { kind, source }: StyleRequestChoice,
  pick: StyleChoicePick,
): readonly LayoutIntent[] =>
  kind === 'nowrap' && pick.wrap === 'items' ? [{ kind: 'wrap', value: 'nowrap', source }] : [];

const optionOf = (choice: StyleRequestChoice, pick: StyleChoicePick): ChoiceOption | undefined =>
  choice.kind === 'options' && pick.option !== undefined
    ? choice.options[Number(pick.option)]
    : undefined;

/** 고른 답이 구조화 요청이면 그 요청. */
export const requestOfPick = (
  choice: StyleRequestChoice,
  pick: StyleChoicePick,
): readonly ParsedStructuredRequest[] => {
  const effect = optionOf(choice, pick)?.effect;
  return effect?.type === 'request' ? [effect.request] : [];
};

/** 답이 모두 모이면 선언을 만들고, 모자라면 빈 배열을 돌려준다. */
export const resolveChoice = (
  choice: StyleRequestChoice,
  pick: StyleChoicePick,
): readonly {
  readonly property: string;
  readonly value: string;
  readonly source: string;
  readonly state?: RequestState;
}[] => {
  const place = {
    source: choice.source,
    ...(choice.state === undefined ? {} : { state: choice.state }),
  };
  if (choice.kind === 'options') {
    const effect = optionOf(choice, pick)?.effect;
    return effect?.type === 'declare'
      ? effect.declarations.map((entry) => ({ ...entry, ...place }))
      : [];
  }
  let properties: readonly string[];
  let value: string | undefined;
  if (choice.kind === 'nowrap') {
    // 요소 배치는 선언이 아니라 의도다(`intentOfPick`).
    properties = ['white-space'];
    value = pick.wrap === 'text' ? 'nowrap' : undefined;
  } else if (choice.kind === 'object-fit') {
    properties = ['object-fit'];
    value = pick.fit;
  } else if (choice.kind === 'gradient') {
    const parts = [
      choice.direction ?? pick.direction,
      choice.colors[0] || pick.from,
      choice.colors[1] || pick.to,
    ];
    properties = ['background-image'];
    value = parts.every(Boolean) ? `linear-gradient(${parts.join(', ')})` : undefined;
  } else {
    value =
      choice.kind === 'level' ? LEVEL_VALUES[choice.target]?.[Number(pick.level)] : choice.value;
    if (choice.kind === 'level' && choice.target !== 'space') {
      properties = [choice.target === 'shadow' ? 'box-shadow' : 'border-radius'];
    } else {
      const side = (choice.kind === 'level' ? choice.property : undefined) ?? pick.side;
      const { sides = [] } = choice;
      properties =
        side === undefined
          ? []
          : sides.length === 0
            ? [side]
            : sides.map((name) => `${side}-${name}`);
    }
  }
  return value === undefined ? [] : properties.map((property) => ({ property, value, ...place }));
};
