import type { FiberLike } from './find-fiber';

// composite Fiber → 첫 호스트 DOM 요소 탐색 공용 리프 모듈.
// resolve-react-target 과 main-world/fiber-tree 가 함께 쓰며, 순환 import 를 피하려고 분리했다.

const MAX_HOST_SEARCH = 2_000;

export const isElementLike = (value: unknown): value is Element =>
  typeof value === 'object' &&
  value !== null &&
  (value as { nodeType?: unknown }).nodeType === 1 &&
  typeof (value as { contains?: unknown }).contains === 'function';

/** composite Fiber 아래 첫 호스트 DOM 요소(컴포넌트 루트). 읽기 전용 DFS. */
export const firstHostElementOf = (fiber: FiberLike): Element | null => {
  const stack: FiberLike[] = [];
  const firstChild = fiber.child;
  if (firstChild !== null && firstChild !== undefined) {
    stack.push(firstChild);
  }
  let visited = 0;
  while (stack.length > 0 && visited < MAX_HOST_SEARCH) {
    const current = stack.pop();
    if (current === undefined) {
      break;
    }
    visited += 1;
    if (typeof current.type === 'string' && isElementLike(current.stateNode)) {
      return current.stateNode;
    }
    const sibling = current.sibling;
    if (sibling !== null && sibling !== undefined) {
      stack.push(sibling);
    }
    const child = current.child;
    if (child !== null && child !== undefined) {
      stack.push(child);
    }
  }
  return null;
};
