import type { FiberLike } from '../fiber/find-fiber';
import { componentNameOf, isElementLike } from '../fiber/resolve-react-target';
import { sourceKeyOfFiber, typeKeyOf } from './source-key';

// NFR-02 — 마운트된 Fiber 트리 읽기 전용 순회.
// Fiber·DOM 쓰기 0건, Pick 1회당 1번, 상한 초과 시 집계를 멈추고 truncated 로 알린다.

export const HOST_ROOT_TAG = 3 as const;
export const MAX_TRAVERSAL = 20_000 as const;
const MAX_ROOT_ELEMENTS = 5_000;
const MAX_HOST_SEARCH = 2_000;
const MAX_COMPONENT_ASCENT = 64;

export type MountedInstance = {
  readonly fiber: FiberLike;
  readonly name: string;
  readonly sourceKey: string;
  readonly typeKey: string;
  readonly hostRoot: FiberLike;
  readonly depth: number;
};

export type MountedInstanceScan = {
  readonly instances: MountedInstance[];
  readonly truncated: boolean;
};

/** Fiber 에서 HostRoot(tag 3)까지 상승. */
export const ascendHostRoot = (fiber: FiberLike | null): FiberLike | null => {
  let current = fiber;
  let depth = 0;
  while (current !== null && depth < MAX_TRAVERSAL) {
    if (current.tag === HOST_ROOT_TAG) {
      return current;
    }
    current = current.return ?? null;
    depth += 1;
  }
  return null;
};

/**
 * NFR-02 — 여러 React 루트(HostRoot)를 하나의 방문 예산(기본 20000)으로 합산 순회한다.
 * 루트별 상한을 따로 주면 전체 비용이 루트 수만큼 늘어나므로 방문 수를 공유한다.
 */
export const collectMountedInstancesFromRoots = (
  hostRoots: readonly FiberLike[],
  limit: number = MAX_TRAVERSAL,
): MountedInstanceScan => {
  const instances: MountedInstance[] = [];
  let visited = 0;
  let truncated = false;
  const stack: Array<{
    readonly fiber: FiberLike;
    readonly depth: number;
    readonly root: FiberLike;
  }> = [];
  for (const hostRoot of hostRoots) {
    const firstChild = hostRoot.child;
    if (firstChild !== null && firstChild !== undefined) {
      stack.push({ fiber: firstChild, depth: 0, root: hostRoot });
    }
  }

  while (stack.length > 0) {
    const next = stack.pop();
    if (next === undefined) {
      break;
    }
    visited += 1;
    if (visited > limit) {
      truncated = true;
      break;
    }
    const fiber = next.fiber;
    const name = componentNameOf(fiber);
    if (name !== null) {
      const sourceKey = sourceKeyOfFiber(fiber);
      const typeKey = typeKeyOf(fiber.type);
      if (sourceKey !== null && typeKey !== null) {
        instances.push({
          fiber,
          name,
          sourceKey,
          typeKey,
          hostRoot: next.root,
          depth: next.depth,
        });
      }
    }
    const sibling = fiber.sibling;
    if (sibling !== null && sibling !== undefined) {
      stack.push({ fiber: sibling, depth: next.depth, root: next.root });
    }
    const child = fiber.child;
    if (child !== null && child !== undefined) {
      stack.push({ fiber: child, depth: next.depth + 1, root: next.root });
    }
  }

  return { instances, truncated };
};

/** HostRoot 하위 전체를 순회해 (sourceKey, typeKey) 를 함께 가진 컴포넌트 Fiber 를 수집한다. */
export const collectMountedInstances = (
  hostRoot: FiberLike,
  limit: number = MAX_TRAVERSAL,
): MountedInstanceScan => collectMountedInstancesFromRoots([hostRoot], limit);

export const countInstancesBySourceKey = (
  instances: readonly MountedInstance[],
  sourceKey: string,
): number =>
  instances.reduce((count, instance) => (instance.sourceKey === sourceKey ? count + 1 : count), 0);

export const instancesOfType = (
  instances: readonly MountedInstance[],
  typeKey: string,
): MountedInstance[] => instances.filter((instance) => instance.typeKey === typeKey);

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

const FIBER_KEY_PREFIXES = ['__reactFiber$', '__reactInternalInstance$'] as const;

const fiberOnElement = (element: Element): FiberLike | null => {
  for (const key of Object.keys(element)) {
    for (const prefix of FIBER_KEY_PREFIXES) {
      if (key.startsWith(prefix)) {
        const value = (element as unknown as Record<string, unknown>)[key];
        if (typeof value === 'object' && value !== null) {
          return value as FiberLike;
        }
      }
    }
  }
  return null;
};

/** 상승 결과 메모: fiber → (HostRoot, 거리). root 가 null 이면 return 체인이 루트 없이 끝난다. */
type Ascent = { readonly root: FiberLike | null; readonly distance: number };

/**
 * `ascendHostRoot` 와 같은 결과(거리 < MAX_TRAVERSAL 인 HostRoot 또는 null)를 내되,
 * 이미 해석된 fiber 에서 상승을 멈춘다. 예산 초과로 끊긴 상승은 메모하지 않는다.
 */
const ascendHostRootMemo = (fiber: FiberLike, memo: Map<FiberLike, Ascent>): FiberLike | null => {
  const path: FiberLike[] = [];
  let current: FiberLike | null = fiber;
  let found: Ascent | null = null;
  while (current !== null && path.length < MAX_TRAVERSAL) {
    const known = memo.get(current);
    if (known !== undefined) {
      found = known;
      break;
    }
    if (current.tag === HOST_ROOT_TAG) {
      found = { root: current, distance: 0 };
      memo.set(current, found);
      break;
    }
    path.push(current);
    current = current.return ?? null;
  }
  if (found === null) {
    if (current !== null) {
      return null;
    }
    found = { root: null, distance: 0 };
  }
  const base = found;
  for (let index = path.length - 1; index >= 0; index -= 1) {
    const entry = path[index];
    if (entry !== undefined) {
      memo.set(
        entry,
        base.root === null
          ? base
          : { root: base.root, distance: base.distance + path.length - index },
      );
    }
  }
  return base.root !== null && path.length + base.distance < MAX_TRAVERSAL ? base.root : null;
};

/** 문서 내 활성 React 루트(다중 루트 포함). DOM 스캔은 요소 수 상한으로 제한한다. */
export const hostRootsOf = (
  doc: Document,
  maxElements: number = MAX_ROOT_ELEMENTS,
): FiberLike[] => {
  const roots: FiberLike[] = [];
  const seen = new Set<FiberLike>();
  const ascents = new Map<FiberLike, Ascent>();
  const elements = doc.querySelectorAll('*');
  const limit = Math.min(elements.length, maxElements);
  for (let index = 0; index < limit; index += 1) {
    const element = elements[index];
    if (element === undefined) {
      continue;
    }
    const fiber = fiberOnElement(element);
    if (fiber === null) {
      continue;
    }
    const root = ascendHostRootMemo(fiber, ascents);
    if (root !== null && !seen.has(root)) {
      seen.add(root);
      roots.push(root);
    }
  }
  return roots;
};

/** 클릭 요소에서 가장 가까운 composite 컴포넌트(사용자 코드 스냅 대상). */
export const nearestComponentOf = (fiber: FiberLike | null): FiberLike | null => {
  let current = fiber;
  let depth = 0;
  while (current !== null && depth < MAX_COMPONENT_ASCENT) {
    if (componentNameOf(current) !== null) {
      return current;
    }
    current = current._debugOwner ?? current.return ?? null;
    depth += 1;
  }
  return null;
};
