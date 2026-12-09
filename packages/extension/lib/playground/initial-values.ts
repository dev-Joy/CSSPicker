import { parseNumeric } from '../diff/units';
import { DEFAULT_VALUES, NUMBER_CONTROLS, shadowLevelOf } from './catalog';
import type { PlaygroundNumberControlKey } from './catalog';
import { PLAYGROUND_CONTROL_KEYS } from './types';
import type {
  PlaygroundControlKey,
  PlaygroundSelection,
  PlaygroundTarget,
  PlaygroundValues,
} from './types';

// INT-20261209-152451 — FR-4 초기값·대상 명칭 도출.
// 선택 요소 정보(componentChain·location·cssVariables)와 MAIN 계산값(catalogComputed)에서 채우고,
// 미수집 컨트롤은 카탈로그 기본값으로 폴백해 fallbackKeys 로 표시한다.

export type InitialPlaygroundValues = {
  readonly values: PlaygroundValues;
  readonly fallbackKeys: readonly PlaygroundControlKey[];
};

export type InitialPlaygroundState = {
  readonly target: PlaygroundTarget;
  readonly values: PlaygroundValues;
  readonly fallbackKeys: readonly PlaygroundControlKey[];
};

const targetFileOf = (
  selection: PlaygroundSelection,
  activeChainIndex: number | null,
): string | null => {
  const chain = selection.reactTarget.componentChain;
  const active = activeChainIndex === null ? undefined : chain[activeChainIndex];
  return (
    active?.definitionLocation?.file ??
    active?.location?.file ??
    selection.reactTarget.location.file ??
    null
  );
};

/** FR-4 — 대상 화면 명칭(활성 층 → leaf → 미지정)·파일·CSS 변수. */
export const derivePlaygroundTarget = (
  selection: PlaygroundSelection | null,
  activeChainIndex: number | null,
): PlaygroundTarget => {
  if (selection === null) {
    return { screenLabel: null, file: null, cssVariables: [], groups: {}, fallbackKeys: [] };
  }
  const chain = selection.reactTarget.componentChain;
  const active = activeChainIndex === null ? undefined : chain[activeChainIndex];
  return {
    screenLabel: active?.name ?? chain[0]?.name ?? null,
    file: targetFileOf(selection, activeChainIndex),
    cssVariables: (selection.styleContext.cssVariables ?? []).map((variable) => ({
      name: variable.name,
      value: variable.value,
    })),
    groups: {},
    fallbackKeys: [],
  };
};

const numericOf = (
  catalogComputed: Readonly<Record<string, string>>,
  property: string,
  controlKey: PlaygroundNumberControlKey,
): number | null => {
  const raw = catalogComputed[property];
  if (raw === undefined) {
    return null;
  }
  const parsed = parseNumeric(raw);
  if (parsed === null) {
    return null;
  }
  const spec = NUMBER_CONTROLS[controlKey];
  return Math.min(spec.max, Math.max(spec.min, Math.round(parsed)));
};

/** FR-4 — 수집된 computed 값으로 초기값을 채우고, 미수집 컨트롤은 기본값 + fallbackKeys. */
export const deriveInitialValues = (
  catalogComputed: Readonly<Record<string, string>> | null,
): InitialPlaygroundValues => {
  const computed = catalogComputed ?? {};
  const fallback = new Set<PlaygroundControlKey>(PLAYGROUND_CONTROL_KEYS);

  const cardWidth = numericOf(computed, 'width', 'card.widthPx');
  if (cardWidth !== null) {
    fallback.delete('card.widthPx');
  }
  const cardPadding = numericOf(computed, 'padding-top', 'card.paddingPx');
  if (cardPadding !== null) {
    fallback.delete('card.paddingPx');
  }
  const cardRadius = numericOf(computed, 'border-top-left-radius', 'card.radiusPx');
  if (cardRadius !== null) {
    fallback.delete('card.radiusPx');
  }
  const rawShadow = computed['box-shadow'];
  const cardShadow = rawShadow === undefined ? null : shadowLevelOf(rawShadow);
  if (cardShadow !== null) {
    fallback.delete('card.shadow');
  }
  const rawBorder = computed['border-top-width'];
  const borderValue = rawBorder === undefined ? null : parseNumeric(rawBorder);
  const cardBorder = borderValue === null ? null : borderValue > 0;
  if (cardBorder !== null) {
    fallback.delete('card.border');
  }
  const fieldGap = numericOf(computed, 'margin-bottom', 'field.gapPx');
  if (fieldGap !== null) {
    fallback.delete('field.gapPx');
  }
  const inputHeight = numericOf(computed, 'height', 'field.inputHeightPx');
  if (inputHeight !== null) {
    fallback.delete('field.inputHeightPx');
  }

  return {
    values: {
      card: {
        widthPx: cardWidth ?? DEFAULT_VALUES.card.widthPx,
        paddingPx: cardPadding ?? DEFAULT_VALUES.card.paddingPx,
        radiusPx: cardRadius ?? DEFAULT_VALUES.card.radiusPx,
        shadow: cardShadow ?? DEFAULT_VALUES.card.shadow,
        border: cardBorder ?? DEFAULT_VALUES.card.border,
        brandHeader: { ...DEFAULT_VALUES.card.brandHeader },
      },
      field: {
        labelMode: DEFAULT_VALUES.field.labelMode,
        gapPx: fieldGap ?? DEFAULT_VALUES.field.gapPx,
        inputHeightPx: inputHeight ?? DEFAULT_VALUES.field.inputHeightPx,
        inputRadiusPx: DEFAULT_VALUES.field.inputRadiusPx,
      },
      action: { ...DEFAULT_VALUES.action },
      previewState: { ...DEFAULT_VALUES.previewState },
    },
    fallbackKeys: [...fallback],
  };
};

/** Playground 패널 초기 상태(대상·값·폴백 키). */
export const createInitialPlaygroundState = (
  selection: PlaygroundSelection | null,
  activeChainIndex: number | null,
  catalogComputed: Readonly<Record<string, string>> | null,
): InitialPlaygroundState => {
  const target = derivePlaygroundTarget(selection, activeChainIndex);
  const { values, fallbackKeys } = deriveInitialValues(catalogComputed);
  return { target: { ...target, fallbackKeys }, values, fallbackKeys };
};
