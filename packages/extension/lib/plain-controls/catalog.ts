import { DEFAULT_VALUES, NUMBER_CONTROLS } from '../playground/catalog';
import type { NumberControlSpec } from '../playground/catalog';
import type { PlaygroundTargetGroup, ShadowLevel } from '../playground/types';

// INT-20261210-222226 — FR-1 Edit 모드 쉬운말 컨트롤 카탈로그(12종, spec §6.1 SSOT).
// 수치 범위·그림자 값·기본값은 Playground 카탈로그(NUMBER_CONTROLS·DEFAULT_VALUES)를 그대로
// 참조하고 중복 정의하지 않는다. 라벨만 Edit 모드 어휘를 쓴다(Playground CONTROL_LABELS 는
// "카드 최대 폭"처럼 Playground 화면 전용 어휘).

export const PLAIN_CONTROL_KEYS = [
  'card.widthPx',
  'card.paddingPx',
  'card.radiusPx',
  'card.shadow',
  'card.border',
  'field.gapPx',
  'field.inputHeightPx',
  'field.inputRadiusPx',
  'action.buttonRadiusPx',
  'action.accentHue',
  'action.linkTopMarginPx',
  'action.buttonFullWidth',
] as const;

export type PlainControlKey = (typeof PLAIN_CONTROL_KEYS)[number];

export type PlainControlKind = 'number' | 'shadow' | 'boolean';

export type PlainControlSpec = {
  readonly group: PlaygroundTargetGroup;
  readonly label: string;
  readonly kind: PlainControlKind;
  /** 쓰기 대상 후보(우선순위). baseline 에 있는 첫 속성을 쓰고, 없으면 1순위를 신규 추가한다(SD-3). */
  readonly properties: readonly string[];
  readonly unit: 'px' | '°' | null;
  readonly range: NumberControlSpec | null;
};

export const PLAIN_CONTROLS = {
  'card.widthPx': {
    group: 'card',
    label: '폭',
    kind: 'number',
    properties: ['width', 'max-width'],
    unit: 'px',
    range: NUMBER_CONTROLS['card.widthPx'],
  },
  'card.paddingPx': {
    group: 'card',
    label: '패딩',
    kind: 'number',
    properties: ['padding', 'padding-top'],
    unit: 'px',
    range: NUMBER_CONTROLS['card.paddingPx'],
  },
  'card.radiusPx': {
    group: 'card',
    label: '모서리',
    kind: 'number',
    properties: ['border-radius', 'border-top-left-radius'],
    unit: 'px',
    range: NUMBER_CONTROLS['card.radiusPx'],
  },
  'card.shadow': {
    group: 'card',
    label: '그림자',
    kind: 'shadow',
    properties: ['box-shadow'],
    unit: null,
    range: null,
  },
  'card.border': {
    group: 'card',
    label: '테두리 표시',
    kind: 'boolean',
    properties: ['border', 'border-width'],
    unit: null,
    range: null,
  },
  'field.gapPx': {
    group: 'field',
    label: '필드 간격',
    kind: 'number',
    properties: ['margin-bottom'],
    unit: 'px',
    range: NUMBER_CONTROLS['field.gapPx'],
  },
  'field.inputHeightPx': {
    group: 'field',
    label: '입력 높이',
    kind: 'number',
    properties: ['height', 'min-height'],
    unit: 'px',
    range: NUMBER_CONTROLS['field.inputHeightPx'],
  },
  'field.inputRadiusPx': {
    group: 'field',
    label: '입력 모서리',
    kind: 'number',
    properties: ['border-radius', 'border-top-left-radius'],
    unit: 'px',
    range: NUMBER_CONTROLS['field.inputRadiusPx'],
  },
  'action.buttonRadiusPx': {
    group: 'action',
    label: '버튼 모서리',
    kind: 'number',
    properties: ['border-radius', 'border-top-left-radius'],
    unit: 'px',
    range: NUMBER_CONTROLS['action.buttonRadiusPx'],
  },
  'action.accentHue': {
    group: 'action',
    label: '강조색',
    kind: 'number',
    properties: ['background-color', 'color'],
    unit: '°',
    range: NUMBER_CONTROLS['action.accentHue'],
  },
  'action.linkTopMarginPx': {
    group: 'action',
    label: '링크 상단 여백',
    kind: 'number',
    properties: ['margin-top'],
    unit: 'px',
    range: NUMBER_CONTROLS['action.linkTopMarginPx'],
  },
  'action.buttonFullWidth': {
    group: 'action',
    label: '버튼 전체 폭',
    kind: 'boolean',
    properties: ['width'],
    unit: null,
    range: null,
  },
} as const satisfies Readonly<Record<PlainControlKey, PlainControlSpec>>;

/** 값 도출 불가(미매칭·단위 불일치) 시 슬라이더 위치·프롬프트에 쓰는 카탈로그 기본값. */
export const PLAIN_CONTROL_FALLBACKS = {
  'card.widthPx': DEFAULT_VALUES.card.widthPx,
  'card.paddingPx': DEFAULT_VALUES.card.paddingPx,
  'card.radiusPx': DEFAULT_VALUES.card.radiusPx,
  'card.shadow': DEFAULT_VALUES.card.shadow,
  'card.border': DEFAULT_VALUES.card.border,
  'field.gapPx': DEFAULT_VALUES.field.gapPx,
  'field.inputHeightPx': DEFAULT_VALUES.field.inputHeightPx,
  'field.inputRadiusPx': DEFAULT_VALUES.field.inputRadiusPx,
  'action.buttonRadiusPx': DEFAULT_VALUES.action.buttonRadiusPx,
  'action.accentHue': DEFAULT_VALUES.action.accentHue,
  'action.linkTopMarginPx': DEFAULT_VALUES.action.linkTopMarginPx,
  'action.buttonFullWidth': DEFAULT_VALUES.action.buttonFullWidth,
} as const satisfies Readonly<Record<PlainControlKey, number | ShadowLevel | boolean>>;

/** 수치 컨트롤의 입력 범위·단위(그림자·토글은 null). */
export const numberRangeOf = (key: PlainControlKey): NumberControlSpec | null =>
  PLAIN_CONTROLS[key].range;
