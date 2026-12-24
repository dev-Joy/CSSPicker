import type { Baseline } from '../diff/baseline';
import type { DraftPatch } from '../edit-store/types';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import { hueToHex } from '../playground/hue-to-hex';
import type { ShadowLevel } from '../playground/types';
import { PLAIN_CONTROLS, PLAIN_CONTROL_FALLBACKS, PLAIN_CONTROL_KEYS } from './catalog';
import type { PlainControlKey } from './catalog';
import { plainPropertyOf } from './derive';

// INT-20261210-222226 — FR-4 쉬운말 컨트롤 변경 → DraftPatch(§6.4).
// 실제 CSS 속성명과 값만 만들고, 원복 제외·changes 재계산은 기존 reducer/collectChanges 경로에 맡긴다.

const numericOf = (key: PlainControlKey, next: number | ShadowLevel | boolean): number =>
  typeof next === 'number' && Number.isFinite(next) ? next : Number(PLAIN_CONTROL_FALLBACKS[key]);

const shadowOf = (next: number | ShadowLevel | boolean): ShadowLevel =>
  typeof next === 'string' && Object.hasOwn(SHADOW_VALUE_OF, next) ? (next as ShadowLevel) : 'none';

/** 기준선 원문(authored 우선, 없으면 computed) — 없으면 null. */
const baselineRawOf = (property: string, baseline: Baseline): string | null => {
  const entry = baseline.get(property);
  if (entry === undefined) return null;
  return entry.before ?? entry.beforeComputed;
};

/**
 * 잔존 단위 중화 — reducer 는 `units` 를 병합만 하므로(`reducer.ts:27`) 삭제 대신 병합 결과를
 * `undefined` 로 덮어쓴다. `afterOf`·`collectChanges` 는 `units[property] === undefined` 를
 * "단위 없음"으로 보고 값 원문을 그대로 쓴다(`reducer.ts:14-19`·`baseline.ts:74-80`).
 * `DraftPatch['units']` 가 삭제 표기를 모델링하지 않아 좁은 캐스트 1회로 표현한다(§6.4).
 */
export const clearedUnitsOf = (property: string): DraftPatch['units'] =>
  ({ [property]: undefined }) as unknown as DraftPatch['units'];

/** 다른 px 수치 컨트롤과 같은 CSS 속성을 쓰는지 — 이전 px 단위가 잔존할 수 있는 유일한 경우다. */
const sharesPxNumericProperty = (key: PlainControlKey, property: string): boolean =>
  PLAIN_CONTROL_KEYS.some(
    (other) =>
      other !== key &&
      PLAIN_CONTROLS[other].kind === 'number' &&
      PLAIN_CONTROLS[other].unit === 'px' &&
      PLAIN_CONTROLS[other].properties.some((candidate) => candidate === property),
  );

/**
 * 단위가 무의미한 값(100%·auto·none·그림자)의 patch — 같은 속성에 이전 px 수치 컨트롤의
 * `units` 가 남아 있으면 그 단위를 중화해 `after` 문자열을 그대로 유지한다(§6.4).
 * 잔존 가능성이 없는 속성은 표대로 `units` 를 생략한다.
 */
const plainValuePatchOf = (key: PlainControlKey, property: string, value: string): DraftPatch =>
  sharesPxNumericProperty(key, property)
    ? { edits: { [property]: value }, units: clearedUnitsOf(property) }
    : { edits: { [property]: value } };

/**
 * 테두리 표시 값 — 쓰기 대상이 `border-width` longhand 면 유효한 숫자(1px/0)를 쓴다
 * (`border-width: none` 은 무효 선언이라 프리뷰·데몬에 반영되지 않는다).
 */
export const borderEditValueOf = (property: string, visible: boolean): string => {
  if (property === 'border-width') {
    return visible ? '1px' : '0';
  }
  return visible ? '1px solid' : 'none';
};

/** 버튼 전체 폭 값. */
export const fullWidthEditValueOf = (visible: boolean): string => (visible ? '100%' : 'auto');

export const patchOfPlainChange = (
  key: PlainControlKey,
  next: number | ShadowLevel | boolean,
  baseline: Baseline,
): DraftPatch => {
  const property = plainPropertyOf(key, baseline);
  const kind = PLAIN_CONTROLS[key].kind;

  if (kind === 'shadow') {
    return plainValuePatchOf(key, property, SHADOW_VALUE_OF[shadowOf(next)]);
  }
  if (key === 'card.border') {
    return plainValuePatchOf(key, property, borderEditValueOf(property, next === true));
  }
  if (key === 'action.buttonFullWidth') {
    return plainValuePatchOf(key, property, fullWidthEditValueOf(next === true));
  }
  if (key === 'action.accentHue') {
    const hex = hueToHex(numericOf(key, next));
    const before = baselineRawOf(property, baseline)?.trim() ?? '';
    // authored 원문과 대소문자만 다른 hex 는 원복으로 본다(collectChanges 문자열 비교 — D-2).
    return plainValuePatchOf(key, property, before.toLowerCase() === hex ? before : hex);
  }
  return {
    edits: { [property]: String(numericOf(key, next)) },
    units: { [property]: 'px' },
  };
};
