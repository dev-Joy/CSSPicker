import { isHashedClassToken } from '../fingerprint/collect-fingerprint';

// FR-04 — 컴포넌트 루트 기준 대상 슬롯/요소 CSS 셀렉터(3D 공유). 루트 미상이면 body 하위 경로.

const MAX_SEGMENTS = 6;
const MAX_CLASSES_PER_SEGMENT = 2;

const escapeIdent = (value: string): string =>
  value.replace(/^(\d)/, '\\3$1 ').replace(/[^\w-]/g, (char) => `\\${char}`);

const escapeAttr = (value: string): string => value.replace(/["\\]/g, (char) => `\\${char}`);

const segmentOf = (element: Element): string => {
  const tag = element.tagName.toLowerCase();
  const dataSlot = element.getAttribute('data-slot');
  if (dataSlot !== null && dataSlot.length > 0) {
    return `${tag}[data-slot="${escapeAttr(dataSlot)}"]`;
  }
  const classes = Array.from(element.classList)
    .filter((token) => !isHashedClassToken(token))
    .slice(0, MAX_CLASSES_PER_SEGMENT)
    .map((token) => `.${escapeIdent(token)}`)
    .join('');
  const parent = element.parentElement;
  if (parent === null) {
    return `${tag}${classes}`;
  }
  const sameTag = Array.from(parent.children).filter(
    (sibling) => sibling.tagName === element.tagName,
  );
  if (sameTag.length <= 1) {
    return `${tag}${classes}`;
  }
  return `${tag}${classes}:nth-of-type(${sameTag.indexOf(element) + 1})`;
};

/**
 * hostEl 을 가리키는 셀렉터. root 가 주어지고 hostEl 의 조상(또는 자신)이면 `:scope` 기준 상대 셀렉터,
 * 아니면 body/html 직전까지 최대 6단계 경로.
 */
export const buildSlotSelector = (hostEl: Element, root: Element | null): string => {
  if (root !== null && root === hostEl) {
    return ':scope';
  }
  const scoped = root !== null && root.contains(hostEl);
  const segments: string[] = [];
  let reachedRoot = false;
  for (
    let current: Element | null = hostEl;
    current !== null && segments.length < MAX_SEGMENTS;
    current = current.parentElement
  ) {
    if (scoped && current === root) {
      reachedRoot = true;
      break;
    }
    const tag = current.tagName.toLowerCase();
    if (!scoped && (tag === 'body' || tag === 'html')) {
      break;
    }
    segments.unshift(segmentOf(current));
  }
  const path = segments.join(' > ');
  if (!scoped) {
    return path;
  }
  // 깊이 상한으로 루트에 닿지 못하면 자손 결합자로 연결한다.
  return reachedRoot ? `:scope > ${path}` : `:scope ${path}`;
};
