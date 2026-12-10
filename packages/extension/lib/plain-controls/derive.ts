import type { Baseline } from '../diff/baseline';
import { parseNumeric, parseNumericWithUnit } from '../diff/units';
import { hexToHue, normalizeHue } from '../playground/hue-to-hex';
import { shadowLevelOf } from '../playground/catalog';
import { PLAYGROUND_TARGET_GROUPS } from '../playground/types';
import type { PlaygroundTargetGroup, ShadowLevel } from '../playground/types';
import type { DraftPatch } from '../edit-store/types';
import { PLAIN_CONTROLS, PLAIN_CONTROL_KEYS } from './catalog';
import type { PlainControlKey } from './catalog';

// INT-20261210-222226 — FR-2·FR-3 baseline(authored) 파생.
// 컨트롤 가시성은 baseline 기준(SD-1·D-02)이고, 값 해석은 authored 원문 → 편집값(edits) 순으로 한다.

export type PlainControlValue = {
  readonly key: PlainControlKey;
  /** 실제 쓰기 대상 속성(SD-3 — baseline 존재 속성 우선). */
  readonly property: string;
  /** null = 도출 불가(단위 불일치·파싱 불가·그림자 단계 불일치). */
  readonly value: number | ShadowLevel | boolean | null;
  /** 카탈로그 기본값 표시 여부(그림자 단계 불일치). */
  readonly fallback: boolean;
  readonly unsupportedReason: string | null;
};

const UNPARSABLE_REASON = '값을 숫자로 해석할 수 없어 직접 조정할 수 없습니다';

const baselineValueOf = (baseline: Baseline, property: string): string | null => {
  const entry = baseline.get(property);
  if (entry === undefined) return null;
  return entry.before ?? entry.beforeComputed;
};

/** 쓰기 대상 속성 — baseline 에 있는 첫 후보, 없으면 1순위(신규 추가). */
export const plainPropertyOf = (key: PlainControlKey, baseline: Baseline): string => {
  const spec = PLAIN_CONTROLS[key];
  return spec.properties.find((property) => baseline.has(property)) ?? spec.properties[0];
};

/** authored 선언이 하나라도 있는 컨트롤만 노출한다(D-02). */
export const isPlainControlMatched = (key: PlainControlKey, baseline: Baseline): boolean =>
  PLAIN_CONTROLS[key].properties.some((property) => baseline.has(property));

/** 대상 속성의 원문 값(편집값 우선, 빈 편집값은 미편집으로 본다). */
export const plainRawValueOf = (
  key: PlainControlKey,
  baseline: Baseline,
  edits?: DraftPatch['edits'],
): string | null => {
  const property = plainPropertyOf(key, baseline);
  const edited = edits?.[property];
  if (edited !== undefined && edited.trim().length > 0) {
    return edited;
  }
  return baselineValueOf(baseline, property);
};

type DerivedValue = Pick<PlainControlValue, 'value' | 'fallback' | 'unsupportedReason'>;

const pxStateOf = (raw: string): DerivedValue => {
  const parsed = parseNumericWithUnit(raw);
  if (parsed === null) {
    return { value: null, fallback: false, unsupportedReason: UNPARSABLE_REASON };
  }
  if (parsed.unit === '%' || parsed.unit === 'rem') {
    return {
      value: null,
      fallback: false,
      unsupportedReason: `${parsed.unit} 단위로 지정되어 직접 조정할 수 없습니다`,
    };
  }
  return { value: parseNumeric(raw), fallback: false, unsupportedReason: null };
};

/** 강조색 — authored hex 는 hue 로 역산하고, 숫자로 적힌 경우만 hue 로 직접 읽는다. */
const hueStateOf = (raw: string): DerivedValue => {
  const hue = hexToHue(raw);
  if (hue !== null) {
    return { value: hue, fallback: false, unsupportedReason: null };
  }
  const numeric = parseNumeric(raw);
  if (numeric === null) {
    return { value: null, fallback: false, unsupportedReason: UNPARSABLE_REASON };
  }
  return { value: normalizeHue(numeric), fallback: false, unsupportedReason: null };
};

/** `none`·`0`·`0px` 만 꺼짐으로 본다(그 외 authored 테두리는 표시 상태). */
const borderStateOf = (raw: string): DerivedValue => {
  const normalized = raw.trim().toLowerCase();
  const off = normalized === 'none' || normalized === '0' || normalized === '0px';
  return { value: !off, fallback: false, unsupportedReason: null };
};

const derivedValueOf = (key: PlainControlKey, raw: string): DerivedValue => {
  if (key === 'card.shadow') {
    const level = shadowLevelOf(raw);
    return level === null
      ? { value: null, fallback: true, unsupportedReason: null }
      : { value: level, fallback: false, unsupportedReason: null };
  }
  if (key === 'card.border') {
    return borderStateOf(raw);
  }
  if (key === 'action.buttonFullWidth') {
    return { value: raw.trim() === '100%', fallback: false, unsupportedReason: null };
  }
  if (key === 'action.accentHue') {
    return hueStateOf(raw);
  }
  return pxStateOf(raw);
};

/** 그룹별로 baseline 에 매칭된 컨트롤 수. */
export const groupMatchCountsOf = (
  baseline: Baseline,
): Readonly<Record<PlaygroundTargetGroup, number>> => {
  const counts: Record<PlaygroundTargetGroup, number> = { card: 0, field: 0, action: 0 };
  for (const key of PLAIN_CONTROL_KEYS) {
    if (isPlainControlMatched(key, baseline)) {
      counts[PLAIN_CONTROLS[key].group] += 1;
    }
  }
  return counts;
};

/** 매칭 최다 그룹(동률은 PLAYGROUND_TARGET_GROUPS 순서), 전부 0이면 null. */
export const activeGroupOf = (baseline: Baseline): PlaygroundTargetGroup | null => {
  const counts = groupMatchCountsOf(baseline);
  let active: PlaygroundTargetGroup | null = null;
  for (const group of PLAYGROUND_TARGET_GROUPS) {
    if (counts[group] === 0) continue;
    if (active === null || counts[group] > counts[active]) {
      active = group;
    }
  }
  return active;
};

/** 매칭 ≥1 그룹만 고정 순서(card → field → action)로 돌려준다. */
export const matchedGroupsOf = (baseline: Baseline): readonly PlaygroundTargetGroup[] => {
  const counts = groupMatchCountsOf(baseline);
  return PLAYGROUND_TARGET_GROUPS.filter((group) => counts[group] > 0);
};

/** 그룹에 노출할 컨트롤의 유효값(미매칭 컨트롤은 제외 — D-02). */
export const plainValuesOf = (
  baseline: Baseline,
  group: PlaygroundTargetGroup,
  edits?: DraftPatch['edits'],
): readonly PlainControlValue[] =>
  PLAIN_CONTROL_KEYS.filter(
    (key) => PLAIN_CONTROLS[key].group === group && isPlainControlMatched(key, baseline),
  ).map((key) => {
    const raw = plainRawValueOf(key, baseline, edits) ?? '';
    return {
      key,
      property: plainPropertyOf(key, baseline),
      ...derivedValueOf(key, raw),
    };
  });
