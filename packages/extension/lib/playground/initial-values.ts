import { DEFAULT_VALUES } from './catalog';
import {
  applyGroupFallbackKeys,
  computedSnapshotForGroup,
  deriveGroupComputed,
} from './computed-mapping';
import { PLAYGROUND_CONTROL_KEYS, PLAYGROUND_TARGET_GROUPS } from './types';
import type {
  PlaygroundControlKey,
  PlaygroundGroupTargets,
  PlaygroundSelection,
  PlaygroundTarget,
  PlaygroundValues,
} from './types';

// INT-20261209-152451 — FR-4 초기값·대상 명칭 도출.
// 선택 요소 정보(componentChain·location·cssVariables)와 MAIN 계산값(catalogComputed)에서 채우고,
// 미수집 컨트롤은 카탈로그 기본값으로 폴백해 fallbackKeys 로 표시한다.
// 그룹 지정 스냅샷이 있으면 해당 그룹은 그 시점 값을 우선 사용한다(computed-mapping.ts).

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

/** FR-4 — 수집된 computed 값으로 초기값을 채우고, 미수집 컨트롤은 기본값 + fallbackKeys. */
export const deriveInitialValues = (
  catalogComputed: Readonly<Record<string, string>> | null,
  groups: PlaygroundGroupTargets = {},
): InitialPlaygroundValues => {
  const values: PlaygroundValues = {
    card: { ...DEFAULT_VALUES.card, brandHeader: { ...DEFAULT_VALUES.card.brandHeader } },
    field: { ...DEFAULT_VALUES.field },
    action: { ...DEFAULT_VALUES.action },
    previewState: { ...DEFAULT_VALUES.previewState },
  };
  let fallbackKeys: readonly PlaygroundControlKey[] = PLAYGROUND_CONTROL_KEYS;

  for (const group of PLAYGROUND_TARGET_GROUPS) {
    const snapshot = computedSnapshotForGroup(group, groups, catalogComputed);
    const derivation = deriveGroupComputed(group, snapshot);
    Object.assign(values[group], derivation.values);
    fallbackKeys = applyGroupFallbackKeys(fallbackKeys, group, derivation);
  }

  return { values, fallbackKeys };
};

/** Playground 패널 초기 상태(대상·값·폴백 키). */
export const createInitialPlaygroundState = (
  selection: PlaygroundSelection | null,
  activeChainIndex: number | null,
  catalogComputed: Readonly<Record<string, string>> | null,
  groups: PlaygroundGroupTargets = {},
): InitialPlaygroundState => {
  const target = derivePlaygroundTarget(selection, activeChainIndex);
  const { values, fallbackKeys } = deriveInitialValues(catalogComputed, groups);
  return { target: { ...target, fallbackKeys }, values, fallbackKeys };
};
