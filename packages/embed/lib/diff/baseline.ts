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

const sameValue = (left: string, right: string): boolean => left.trim() === right.trim();

/**
 * edited(속성 → 사용자 입력값)에서 기준선과 다른 값만 CssDeclarationDiff 로 만든다.
 * - 값이 비어 있으면 변경으로 보지 않는다.
 * - 원래 값(또는 computed)과 같으면 원복으로 보고 제외한다.
 * - beforeComputed 는 항상 채운다(기준선에 없으면 빈 문자열).
 */
export const collectChanges = (
  baseline: Baseline,
  edited: ReadonlyMap<string, string>,
  unitOf: (property: string) => CssValueUnit | undefined,
): CssDeclarationDiff[] => {
  const changes: CssDeclarationDiff[] = [];
  for (const [property, rawAfter] of edited) {
    const after = rawAfter.trim();
    if (after.length === 0) {
      continue;
    }
    const base = baseline.get(property);
    const before = base?.before ?? null;
    const beforeComputed = base?.beforeComputed ?? '';
    const effectiveBefore = before ?? beforeComputed;
    if (effectiveBefore.length > 0 && sameValue(after, effectiveBefore)) {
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
