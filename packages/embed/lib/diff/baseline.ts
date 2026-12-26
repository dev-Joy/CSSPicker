import type { CssDeclarationDiff, CssValueUnit } from '@csspicker/shared';
import type { AuthoredDeclaration } from '../messages/types';

// FR-04 — 편집 시작 시점 기준선 고정. 기준선 값은 authored ?? computed 우선순위를 따른다.
// 전송 Diff 는 사용자가 실제로 바꾼 속성만 담고, 미수정 computed(342.5px)·원복 값은 제외한다.

export type ComputedDeclaration = {
  readonly property: string;
  readonly beforeComputed: string;
};

export type BaselineEntry = {
  readonly before: string | null;
  readonly beforeComputed: string;
  readonly matchedToken?: string;
  readonly resolvedTokenValue?: string;
};

export type Baseline = ReadonlyMap<string, BaselineEntry>;

/** authored(before)가 있으면 그것을, 없으면 computed 값을 기준선으로 쓴다. */
export const createBaseline = (
  authored: readonly AuthoredDeclaration[],
  computed: readonly ComputedDeclaration[],
): Baseline => {
  const baseline = new Map<string, BaselineEntry>();
  for (const declaration of computed) {
    baseline.set(declaration.property, {
      before: null,
      beforeComputed: declaration.beforeComputed,
    });
  }
  for (const declaration of authored) {
    const beforeComputed =
      baseline.get(declaration.property)?.beforeComputed ?? declaration.beforeComputed;
    baseline.set(declaration.property, {
      before: declaration.before,
      beforeComputed,
      ...(declaration.matchedToken === undefined ? {} : { matchedToken: declaration.matchedToken }),
      ...(declaration.resolvedTokenValue === undefined
        ? {}
        : { resolvedTokenValue: declaration.resolvedTokenValue }),
    });
  }
  return baseline;
};

/** key 가 property 자신이거나 property(다른 요소에서 가져오는 속성)를 덮는 shorthand 인지. */
export const covers = (key: string, property: string): boolean => {
  const [, side, part] = /^border-(?:(\w+)-)?(width|style|color)$/.exec(property) ?? [];
  return (
    key === property ||
    (part !== undefined &&
      (key === 'border' ||
        (side !== undefined && [`border-${side}`, `border-${part}`].includes(key)))) ||
    /^(padding>padding-(top|right|bottom|left)|background>background-color|font>(font-(size|weight|family)|line-height)|border-radius>border-\w+-\w+-radius)$/.test(
      `${key}>${property}`,
    )
  );
};

const sameValue = (left: string, right: string): boolean => left.trim() === right.trim();

/**
 * edited(속성 → 사용자 입력값)에서 기준선과 다른 값만 CssDeclarationDiff 로 만든다.
 * - 값이 비어 있으면 변경으로 보지 않는다.
 * - 원래 값(또는 computed)과 같으면 원복으로 보고 제외한다.
 * - beforeComputed 는 항상 채운다(기준선에 없으면 빈 문자열).
 * - overlapping(스타일을 가져온 항목)이면 뒤 shorthand 에 덮인 값은 빼고, 앞 shorthand 를 덮어야 하는 원복은 남긴다.
 */
export const collectChanges = (
  baseline: Baseline,
  edited: ReadonlyMap<string, string>,
  unitOf: (property: string) => CssValueUnit | undefined,
  overlapping = false,
): CssDeclarationDiff[] => {
  const changes: CssDeclarationDiff[] = [];
  const entries = [...edited];
  for (const [index, [property, rawAfter]] of entries.entries()) {
    const after = rawAfter.trim();
    const isCovered = (): boolean =>
      entries.slice(index + 1).some(([key, value]) => value.trim() !== '' && covers(key, property));
    if (after.length === 0 || (overlapping && isCovered())) {
      continue;
    }
    const base = baseline.get(property);
    const before = base?.before ?? null;
    const beforeComputed = base?.beforeComputed ?? '';
    const effectiveBefore = before ?? beforeComputed;
    const overrides = overlapping && changes.some((change) => covers(change.property, property));
    if (effectiveBefore.length > 0 && sameValue(after, effectiveBefore) && !overrides) {
      continue;
    }
    const unit = unitOf(property);
    changes.push({
      property,
      before,
      beforeComputed,
      after,
      ...(unit === undefined ? {} : { unit }),
      ...(base?.matchedToken === undefined ? {} : { matchedToken: base.matchedToken }),
      ...(base?.resolvedTokenValue === undefined
        ? {}
        : { resolvedTokenValue: base.resolvedTokenValue }),
    });
  }
  return changes;
};
