import type {
  LabelMode,
  LinkLayout,
  PlaygroundControlKey,
  PlaygroundValues,
  ShadowLevel,
} from './types';

// INT-20261209-152451 — Playground 범용 고정 카탈로그(기본값·수치 범위·한글 라벨).
// FR-2 예시 컨트롤 원문 값(카드 430/38/20/강함/테두리/브랜드 헤더, 필드 상단 라벨/25/40/15,
// 버튼·링크 전체 폭/14/Hue 266/세로/22)을 그대로 기본값으로 쓴다.

/** FR-5 — 그림자 단계별 실제 box-shadow 값(강함 = intent 예시값). */
export const SHADOW_VALUE_OF = {
  none: 'none',
  soft: '0 4px 12px -2px rgba(15,23,42,0.08)',
  medium: '0 10px 28px -6px rgba(15,23,42,0.14)',
  strong: '0 20px 48px -8px rgba(15,23,42,0.22)',
} as const satisfies Record<ShadowLevel, string>;

export const DEFAULT_VALUES: PlaygroundValues = {
  card: {
    widthPx: 430,
    paddingPx: 38,
    radiusPx: 20,
    shadow: 'strong',
    border: true,
    brandHeader: { enabled: true, title: '', subtitle: '' },
  },
  field: { labelMode: 'top', gapPx: 25, inputHeightPx: 40, inputRadiusPx: 15 },
  action: {
    buttonFullWidth: true,
    buttonRadiusPx: 14,
    accentHue: 266,
    linkLayout: 'vertical',
    linkTopMarginPx: 22,
  },
  previewState: { pwChanged: false, loginError: false, submitting: false },
};

export type PlaygroundNumberControlKey =
  | 'card.widthPx'
  | 'card.paddingPx'
  | 'card.radiusPx'
  | 'field.gapPx'
  | 'field.inputHeightPx'
  | 'field.inputRadiusPx'
  | 'action.buttonRadiusPx'
  | 'action.accentHue'
  | 'action.linkTopMarginPx';

export type NumberControlSpec = {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit: string;
};

/** 수치형 컨트롤 9종의 입력 범위·단위. */
export const NUMBER_CONTROLS = {
  'card.widthPx': { min: 240, max: 960, step: 10, unit: 'px' },
  'card.paddingPx': { min: 0, max: 80, step: 1, unit: 'px' },
  'card.radiusPx': { min: 0, max: 60, step: 1, unit: 'px' },
  'field.gapPx': { min: 0, max: 60, step: 1, unit: 'px' },
  'field.inputHeightPx': { min: 24, max: 80, step: 1, unit: 'px' },
  'field.inputRadiusPx': { min: 0, max: 40, step: 1, unit: 'px' },
  'action.buttonRadiusPx': { min: 0, max: 60, step: 1, unit: 'px' },
  'action.accentHue': { min: 0, max: 360, step: 1, unit: '°' },
  'action.linkTopMarginPx': { min: 0, max: 80, step: 1, unit: 'px' },
} as const satisfies Record<PlaygroundNumberControlKey, NumberControlSpec>;

/** 컨트롤 한글 라벨 맵(누락 시 typecheck 실패). */
export const CONTROL_LABELS = {
  'card.widthPx': '카드 최대 폭',
  'card.paddingPx': '카드 패딩',
  'card.radiusPx': '카드 모서리 반경',
  'card.shadow': '그림자',
  'card.border': '카드 테두리',
  'card.brandHeader.enabled': '브랜드 헤더 표시',
  'field.labelMode': '라벨 방식',
  'field.gapPx': '필드 간격',
  'field.inputHeightPx': '입력 높이',
  'field.inputRadiusPx': '입력 모서리 반경',
  'action.buttonFullWidth': '버튼 전체 폭',
  'action.buttonRadiusPx': '버튼 모서리 반경',
  'action.accentHue': '강조색 Hue',
  'action.linkLayout': '링크 배치',
  'action.linkTopMarginPx': '링크 상단 여백',
} as const satisfies Record<PlaygroundControlKey, string>;

// 열거형 3종 — KeywordSegment(선택지 버튼 그룹)용 한글 라벨과 역매핑 표.
export const SHADOW_LABELS = {
  none: '없음',
  soft: '약함',
  medium: '보통',
  strong: '강함',
} as const satisfies Record<ShadowLevel, string>;
export type ShadowLabel = (typeof SHADOW_LABELS)[ShadowLevel];
export const SHADOW_BY_LABEL = {
  없음: 'none',
  약함: 'soft',
  보통: 'medium',
  강함: 'strong',
} as const satisfies Record<ShadowLabel, ShadowLevel>;

export const LABEL_MODE_LABELS = {
  top: '상단 라벨(세로)',
  inline: '인라인 라벨(가로)',
  placeholder: '라벨 없이 placeholder만',
} as const satisfies Record<LabelMode, string>;
export type LabelModeLabel = (typeof LABEL_MODE_LABELS)[LabelMode];
export const LABEL_MODE_BY_LABEL = {
  '상단 라벨(세로)': 'top',
  '인라인 라벨(가로)': 'inline',
  '라벨 없이 placeholder만': 'placeholder',
} as const satisfies Record<LabelModeLabel, LabelMode>;

export const LINK_LAYOUT_LABELS = {
  vertical: '세로 나열',
  horizontal: '가로 나열',
} as const satisfies Record<LinkLayout, string>;
export type LinkLayoutLabel = (typeof LINK_LAYOUT_LABELS)[LinkLayout];
export const LINK_LAYOUT_BY_LABEL = {
  '세로 나열': 'vertical',
  '가로 나열': 'horizontal',
} as const satisfies Record<LinkLayoutLabel, LinkLayout>;

export const SHADOW_OPTIONS: readonly string[] = Object.values(SHADOW_LABELS);
export const LABEL_MODE_OPTIONS: readonly string[] = Object.values(LABEL_MODE_LABELS);
export const LINK_LAYOUT_OPTIONS: readonly string[] = Object.values(LINK_LAYOUT_LABELS);

export const isShadowLabel = (label: string): label is ShadowLabel => label in SHADOW_BY_LABEL;
export const isLabelModeLabel = (label: string): label is LabelModeLabel =>
  label in LABEL_MODE_BY_LABEL;
export const isLinkLayoutLabel = (label: string): label is LinkLayoutLabel =>
  label in LINK_LAYOUT_BY_LABEL;

export const shadowLevelOfLabel = (label: string): ShadowLevel | null =>
  isShadowLabel(label) ? SHADOW_BY_LABEL[label] : null;
export const labelModeOfLabel = (label: string): LabelMode | null =>
  isLabelModeLabel(label) ? LABEL_MODE_BY_LABEL[label] : null;
export const linkLayoutOfLabel = (label: string): LinkLayout | null =>
  isLinkLayoutLabel(label) ? LINK_LAYOUT_BY_LABEL[label] : null;

const numericTokens = (value: string): readonly number[] =>
  (value.match(/-?\d*\.?\d+/g) ?? []).map(Number).sort((left, right) => left - right);

/**
 * computed box-shadow 문자열을 그림자 단계로 역산한다(값 순서·색상 표기 차이 허용).
 * 알려진 단계와 일치하지 않으면 null(호출부에서 기본값 폴백 + "기본값" 표시).
 */
export const shadowLevelOf = (computed: string): ShadowLevel | null => {
  const normalized = computed.trim().toLowerCase();
  if (normalized.length === 0) {
    return null;
  }
  if (normalized === SHADOW_VALUE_OF.none) {
    return 'none';
  }
  const tokens = numericTokens(normalized);
  if (tokens.length === 0) {
    return null;
  }
  for (const level of ['soft', 'medium', 'strong'] as const) {
    const candidate = numericTokens(SHADOW_VALUE_OF[level]);
    if (
      candidate.length === tokens.length &&
      candidate.every((token, index) => token === tokens[index])
    ) {
      return level;
    }
  }
  return null;
};
