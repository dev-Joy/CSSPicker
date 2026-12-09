import { parseNumeric } from '../diff/units';
import { NUMBER_CONTROLS, shadowLevelOf } from './catalog';
import type { PlaygroundNumberControlKey } from './catalog';
import { PLAYGROUND_CONTROL_KEYS } from './types';
import type {
  PlaygroundControlKey,
  PlaygroundGroupTargets,
  PlaygroundTargetGroup,
  PlaygroundValues,
  ShadowLevel,
} from './types';

// INT-20261209-152451 — 그룹 지정 시점 computed 스냅샷 → 컨트롤 값 도출(그룹 스코프 매핑).
// 그룹 스냅샷이 있으면(빈 객체 포함) 항상 그 스냅샷을 쓰고, 없을 때만 allowSharedFallback 키를
// 현재 선택 스냅샷으로 채운다 — 입력/버튼 모서리 반경(field.inputRadiusPx·action.buttonRadiusPx)은
// 공유 스냅샷 폴백 금지.

export type ComputedValueKind = 'number' | 'shadow' | 'border';

export type ComputedMapping = {
  readonly property: string;
  readonly kind: ComputedValueKind;
  readonly allowSharedFallback: boolean;
};

/** computed 값 도출 대상이 되는 컨트롤 키(그룹별 매핑표 키). */
export type MappedControlKey =
  | 'card.widthPx'
  | 'card.paddingPx'
  | 'card.radiusPx'
  | 'card.shadow'
  | 'card.border'
  | 'field.gapPx'
  | 'field.inputHeightPx'
  | 'field.inputRadiusPx'
  | 'action.buttonRadiusPx';

export const GROUP_COMPUTED_MAPPINGS = {
  card: {
    'card.widthPx': { property: 'width', kind: 'number', allowSharedFallback: true },
    'card.paddingPx': { property: 'padding-top', kind: 'number', allowSharedFallback: true },
    'card.radiusPx': {
      property: 'border-top-left-radius',
      kind: 'number',
      allowSharedFallback: true,
    },
    'card.shadow': { property: 'box-shadow', kind: 'shadow', allowSharedFallback: true },
    'card.border': { property: 'border-top-width', kind: 'border', allowSharedFallback: true },
  },
  field: {
    'field.gapPx': { property: 'margin-bottom', kind: 'number', allowSharedFallback: true },
    'field.inputHeightPx': { property: 'height', kind: 'number', allowSharedFallback: true },
    'field.inputRadiusPx': {
      property: 'border-top-left-radius',
      kind: 'number',
      allowSharedFallback: false,
    },
  },
  action: {
    'action.buttonRadiusPx': {
      property: 'border-top-left-radius',
      kind: 'number',
      allowSharedFallback: false,
    },
  },
} as const satisfies Readonly<
  Record<PlaygroundTargetGroup, Readonly<Partial<Record<MappedControlKey, ComputedMapping>>>>
>;

export type GroupComputedDerivation<G extends PlaygroundTargetGroup> = {
  readonly values: Partial<PlaygroundValues[G]>;
  readonly fallbackKeys: readonly PlaygroundControlKey[];
};

/** 매핑표에 등록된 키를 선언 순서대로 돌려준다. */
export const mappedControlKeysOf = (group: PlaygroundTargetGroup): readonly MappedControlKey[] =>
  Object.keys(GROUP_COMPUTED_MAPPINGS[group]) as readonly MappedControlKey[];

// 그룹 인덱싱은 유니언 테이블이라 키 교차 검사가 불가능하므로 매핑 조회만 좁혀서 캐스팅한다.
const mappingOf = (
  group: PlaygroundTargetGroup,
  key: MappedControlKey,
): ComputedMapping | undefined =>
  (GROUP_COMPUTED_MAPPINGS[group] as Readonly<Partial<Record<MappedControlKey, ComputedMapping>>>)[
    key
  ];

const rawOf = (
  snapshot: Readonly<Record<string, string>> | null,
  property: string,
): string | undefined => snapshot?.[property];

/**
 * 그룹에 적용할 computed 스냅샷을 고른다.
 * - 그룹 지정 스냅샷이 있으면 빈 객체라도 그대로 쓴다.
 * - 없으면 allowSharedFallback=true 인 매핑 속성만 현재 선택 스냅샷에서 추린다(없으면 null).
 */
export const computedSnapshotForGroup = (
  group: PlaygroundTargetGroup,
  groups: PlaygroundGroupTargets,
  current: Readonly<Record<string, string>> | null,
): Readonly<Record<string, string>> | null => {
  const assigned = groups[group]?.computed;
  if (assigned !== undefined) {
    return assigned;
  }
  if (current === null) {
    return null;
  }
  const shared: Record<string, string> = {};
  for (const key of mappedControlKeysOf(group)) {
    const mapping = mappingOf(group, key);
    if (mapping === undefined || !mapping.allowSharedFallback) {
      continue;
    }
    const raw = rawOf(current, mapping.property);
    if (raw !== undefined) {
      shared[mapping.property] = raw;
    }
  }
  return shared;
};

/** 매핑 키는 `<group>.<값 속성>` 형식이므로 값 속성만 취한다(ex. card.widthPx → widthPx). */
const valuePropertyOf = (key: MappedControlKey): string => key.slice(key.indexOf('.') + 1);

const clampedNumericOf = (raw: string, key: PlaygroundNumberControlKey): number | null => {
  const parsed = parseNumeric(raw);
  if (parsed === null) {
    return null;
  }
  const spec = NUMBER_CONTROLS[key];
  return Math.min(spec.max, Math.max(spec.min, Math.round(parsed)));
};

const valueOf = (
  key: MappedControlKey,
  mapping: ComputedMapping,
  raw: string,
): number | ShadowLevel | boolean | null => {
  switch (mapping.kind) {
    case 'number':
      // number kind 매핑 키는 모두 NUMBER_CONTROLS 키다(카탈로그와 함께 추가·검증).
      return clampedNumericOf(raw, key as PlaygroundNumberControlKey);
    case 'shadow':
      return shadowLevelOf(raw);
    case 'border': {
      const width = parseNumeric(raw);
      return width === null ? null : width > 0;
    }
  }
};

/** 스냅샷에서 그룹 매핑 키를 도출한다. 도출 불가는 fallbackKeys 로 모은다(값은 미포함). */
export const deriveGroupComputed = <G extends PlaygroundTargetGroup>(
  group: G,
  snapshot: Readonly<Record<string, string>> | null,
): GroupComputedDerivation<G> => {
  const entries: Array<readonly [string, unknown]> = [];
  const fallbackKeys: PlaygroundControlKey[] = [];

  for (const key of mappedControlKeysOf(group)) {
    const mapping = mappingOf(group, key);
    if (mapping === undefined) {
      continue;
    }
    const raw = rawOf(snapshot, mapping.property);
    const value = raw === undefined ? null : valueOf(key, mapping, raw);
    if (value === null) {
      fallbackKeys.push(key);
      continue;
    }
    entries.push([valuePropertyOf(key), value]);
  }

  return {
    values: Object.fromEntries(entries) as Partial<PlaygroundValues[G]>,
    fallbackKeys,
  };
};

/**
 * 그룹 매핑 키를 기존 fallbackKeys 에서 모두 제거한 뒤 도출 실패 키를 더한다.
 * PLAYGROUND_CONTROL_KEYS 선언 순서로 정렬해 멱등을 보장한다.
 */
export const applyGroupFallbackKeys = <G extends PlaygroundTargetGroup>(
  current: readonly PlaygroundControlKey[],
  group: G,
  derived: GroupComputedDerivation<G>,
): readonly PlaygroundControlKey[] => {
  const groupKeys = new Set<PlaygroundControlKey>(mappedControlKeysOf(group));
  const next = new Set<PlaygroundControlKey>(current.filter((key) => !groupKeys.has(key)));
  for (const key of derived.fallbackKeys) {
    next.add(key);
  }
  return PLAYGROUND_CONTROL_KEYS.filter((key) => next.has(key));
};

const sameValue = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) {
    return true;
  }
  if (typeof left !== 'object' || typeof right !== 'object' || left === null || right === null) {
    return false;
  }
  const leftRecord = left as unknown as Record<string, unknown>;
  const rightRecord = right as unknown as Record<string, unknown>;
  const keys = Object.keys(leftRecord);
  return (
    keys.length === Object.keys(rightRecord).length &&
    keys.every((key) => Object.is(leftRecord[key], rightRecord[key]))
  );
};

/** 그룹 값과 도출 패치가 하나라도 다르면 true(프리셋 "사용자 지정" 전환 판단용). */
export const groupValuesDiffer = <G extends PlaygroundTargetGroup>(
  current: PlaygroundValues[G],
  patch: Partial<PlaygroundValues[G]>,
): boolean => {
  const source = current as unknown as Readonly<Record<string, unknown>>;
  return Object.entries(patch as Readonly<Record<string, unknown>>).some(
    ([key, value]) => !sameValue(source[key], value),
  );
};
