// FR-15 — slotSelector 내부 대상 해석. `:scope` 상대 셀렉터를 정규화하고
// happy-dom 등 `:scope` 미지원 구현에서는 children/matches 폴백으로 해석한다.

const DIRECT_CHILD_RE = /^:scope\s*>\s*/;
const DESCENDANT_RE = /^:scope\s+/;

/** `:scope` 접두를 제거한 상대 셀렉터(스코프 없으면 null). */
export const normalizeScopeSelector = (selector: string): string | null => {
  const trimmed = selector.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (trimmed === ':scope') {
    return '';
  }
  const direct = trimmed.replace(DIRECT_CHILD_RE, '');
  if (direct !== trimmed) {
    return direct;
  }
  const descendant = trimmed.replace(DESCENDANT_RE, '');
  return descendant === trimmed ? null : descendant;
};

const matches = (element: Element, selector: string): boolean => {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
};

/**
 * root 기준 slotSelector 해석.
 * - `:scope` → root, `:scope > x` → 직계 자식, `:scope x` → 자손
 * - 그 외 셀렉터는 root 하위에서 조회(정의 파일 내 대상).
 */
export const resolveSlotElement = (root: Element | null, selector: string): Element | null => {
  const trimmed = selector.trim();
  if (root === null || trimmed.length === 0) {
    return null;
  }
  if (trimmed === ':scope') {
    return root;
  }
  try {
    const native = root.querySelector(trimmed);
    if (native !== null) {
      return native;
    }
  } catch {
    // `:scope` 미지원(happy-dom) → 폴백
  }
  if (DIRECT_CHILD_RE.test(trimmed)) {
    const inner = trimmed.replace(DIRECT_CHILD_RE, '');
    if (inner.length === 0) {
      return null;
    }
    for (const child of Array.from(root.children)) {
      if (matches(child, inner)) {
        return child;
      }
    }
    return null;
  }
  if (DESCENDANT_RE.test(trimmed)) {
    const inner = trimmed.replace(DESCENDANT_RE, '');
    if (inner.length === 0) {
      return null;
    }
    try {
      return root.querySelector(inner);
    } catch {
      return null;
    }
  }
  return null;
};
