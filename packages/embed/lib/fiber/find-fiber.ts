import type { FiberKey } from '@csspicker/shared';

// FR-04 — DOM → React Fiber 탐색(React 16.x `__reactInternalInstance$`, 17~19 `__reactFiber$`)

export type DebugSourceLike = {
  readonly fileName?: unknown;
  readonly lineNumber?: unknown;
  readonly columnNumber?: unknown;
};

/** React 내부 Fiber 의 duck type(버전 간 공통 필드만). */
export type FiberLike = {
  readonly tag?: number;
  readonly type?: unknown;
  readonly elementType?: unknown;
  readonly stateNode?: unknown;
  readonly return?: FiberLike | null;
  readonly child?: FiberLike | null;
  readonly sibling?: FiberLike | null;
  readonly _debugOwner?: FiberLike | null;
  readonly _debugSource?: DebugSourceLike | null;
  readonly _debugStack?: unknown;
  readonly _debugInfo?: unknown;
  /** React 19 서버 컴포넌트 owner(ReactComponentInfo)는 Fiber 가 아니라 name 만 가진다. */
  readonly name?: unknown;
  /** INT-20261211-140650 — 스타일 결정 props(allowlist) 수집 소스(collectStyleProps). */
  readonly memoizedProps?: unknown;
  /** INT-20261215-140844 — .map() 반복 목록 힌트(listKeyHint) 수집용 React key. */
  readonly key?: string | number | null;
};

export type FoundFiber = {
  readonly fiber: FiberLike;
  readonly fiberKey: Exclude<FiberKey, 'unknown'>;
  /** 키가 실제로 붙어 있던 DOM 요소(클릭 요소 또는 상위 요소). */
  readonly hostElement: Element;
};

const FIBER_KEY_PREFIXES = ['__reactFiber$', '__reactInternalInstance$'] as const;

const fiberKeyOf = (element: Element): FoundFiber | null => {
  for (const key of Object.keys(element)) {
    for (const prefix of FIBER_KEY_PREFIXES) {
      if (key.startsWith(prefix)) {
        const fiber = (element as unknown as Record<string, unknown>)[key];
        if (typeof fiber === 'object' && fiber !== null) {
          return { fiber: fiber as FiberLike, fiberKey: prefix, hostElement: element };
        }
      }
    }
  }
  return null;
};

/** 클릭 요소에서 parentElement 로 상승하며 첫 Fiber 키를 찾는다. 없으면 null(E-01). */
export const findFiber = (element: Element | null): FoundFiber | null => {
  for (let current = element; current !== null; current = current.parentElement) {
    const found = fiberKeyOf(current);
    if (found !== null) {
      return found;
    }
  }
  return null;
};
