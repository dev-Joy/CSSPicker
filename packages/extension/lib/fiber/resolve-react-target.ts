import type {
  ChangeScope,
  ChangeWarning,
  ComponentNode,
  ReactTarget,
  SourceLocation,
} from '@csspicker/shared';
import { collectFingerprint } from '../fingerprint/collect-fingerprint';
import { buildSlotSelector } from '../selector/slot-selector';
import {
  pickUserFrame,
  parseStack,
  stackTextOf,
  stripServerFrameWrapper,
} from './debug-stack-parser';
import { findFiber, type FiberLike } from './find-fiber';
import { isLibraryPath } from './user-code-heuristic';

// FR-04 — 소스 위치 우선순위: _debugSource(16~18) > _debugStack(19+, 데몬 역매핑 대상 'unresolved') > _debugInfo(RSC).
// _debugOwner(없으면 return) 상향 순회로 라이브러리가 아닌 첫 사용자 컴포넌트에 스냅한다.

export type ResolveReactTargetOptions = {
  readonly scope?: ChangeScope;
  /** `__REACT_DEVTOOLS_GLOBAL_HOOK__` 주입(기본: globalThis). */
  readonly devtoolsHook?: unknown;
};

export type ResolveReactTargetResult = {
  readonly reactTarget: ReactTarget;
  readonly warnings: ChangeWarning[];
};

const MAX_OWNER_DEPTH = 64;
const MAX_CHAIN_LENGTH = 10;

const UNRESOLVED_LOCATION: SourceLocation = Object.freeze({
  file: '',
  line: 1,
  column: 1,
  source: 'unresolved',
});

const FIBER_NOT_FOUND_WARNING: ChangeWarning = Object.freeze({
  code: 'react-fiber-not-found',
  message: 'React fiber was not found on the picked element or its ancestors',
});

const positiveInt = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : fallback;

const fromDebugSource = (fiber: FiberLike): SourceLocation | null => {
  const source = fiber._debugSource;
  if (source === null || source === undefined || typeof source.fileName !== 'string') {
    return null;
  }
  if (source.fileName.length === 0) {
    return null;
  }
  return {
    file: source.fileName,
    line: positiveInt(source.lineNumber, 1),
    column: positiveInt(source.columnNumber, 1), // columnNumber 미제공(구버전 Babel) 시 1
    source: 'debugSource',
  };
};

const fromStack = (value: unknown, source: 'unresolved' | 'debugInfo'): SourceLocation | null => {
  const text = stackTextOf(value);
  if (text === null) {
    return null;
  }
  const frame = pickUserFrame(parseStack(text));
  if (frame === null) {
    return null;
  }
  // 'unresolved' + rawFile=번들 URL → 데몬이 Source Map 역매핑 후 'debugStack+sourcemap' 으로 교체(E-02 실패 시 유지).
  return { file: frame.url, line: frame.line, column: frame.column, source, rawFile: frame.url };
};

const fromDebugInfo = (fiber: FiberLike): SourceLocation | null => {
  const info = fiber._debugInfo;
  if (!Array.isArray(info)) {
    return null;
  }
  for (const entry of info as unknown[]) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const record = entry as Record<string, unknown>;
    for (const candidate of [record.debugStack, record.debugLocation, record.stack]) {
      const location = fromStack(candidate, 'debugInfo');
      if (location !== null) {
        return location;
      }
    }
  }
  return null;
};

/** 한 Fiber(=JSX 요소 생성 지점)의 소스 위치. */
export const locationOfFiber = (fiber: FiberLike): SourceLocation | null =>
  fromDebugSource(fiber) ?? fromStack(fiber._debugStack, 'unresolved') ?? fromDebugInfo(fiber);

const isUserLocation = (location: SourceLocation | null): location is SourceLocation =>
  location !== null && !isLibraryPath(stripServerFrameWrapper(location.rawFile ?? location.file));

const nameOfType = (type: unknown): string | null => {
  if (typeof type === 'function') {
    const { displayName, name } = type as { displayName?: unknown; name?: unknown };
    if (typeof displayName === 'string' && displayName.length > 0) {
      return displayName;
    }
    return typeof name === 'string' && name.length > 0 ? name : null;
  }
  if (typeof type === 'object' && type !== null) {
    const record = type as { displayName?: unknown; render?: unknown; type?: unknown };
    if (typeof record.displayName === 'string' && record.displayName.length > 0) {
      return record.displayName;
    }
    return nameOfType(record.render) ?? nameOfType(record.type); // forwardRef / memo
  }
  return null;
};

/** 컴포넌트(composite) 이름. 호스트 요소(type 이 문자열)는 null. */
export const componentNameOf = (fiber: FiberLike): string | null => {
  if (typeof fiber.type === 'string') {
    return null;
  }
  const typeName = nameOfType(fiber.type) ?? nameOfType(fiber.elementType);
  if (typeName !== null) {
    return typeName;
  }
  // React 19 서버 컴포넌트 owner(ReactComponentInfo)
  return fiber.type === undefined && typeof fiber.name === 'string' && fiber.name.length > 0
    ? fiber.name
    : null;
};

/** 렌더링한 owner. _debugOwner 가 없으면 return 경로의 가장 가까운 composite 로 근사한다. */
export const ownerOf = (fiber: FiberLike): FiberLike | null => {
  if (fiber._debugOwner !== undefined) {
    return fiber._debugOwner;
  }
  for (let current = fiber.return ?? null; current !== null; current = current.return ?? null) {
    if (componentNameOf(current) !== null) {
      return current;
    }
  }
  return null;
};

/** composite Fiber 아래 첫 호스트 DOM 요소(컴포넌트 루트). */
const firstHostElementOf = (fiber: FiberLike): Element | null => {
  const stack: FiberLike[] = [];
  if (fiber.child) {
    stack.push(fiber.child);
  }
  let visited = 0;
  while (stack.length > 0 && visited < 2_000) {
    const current = stack.pop();
    visited += 1;
    if (current === undefined) {
      break;
    }
    if (typeof current.type === 'string' && isElementLike(current.stateNode)) {
      return current.stateNode;
    }
    if (current.sibling) {
      stack.push(current.sibling);
    }
    if (current.child) {
      stack.push(current.child);
    }
  }
  return null;
};

export const isElementLike = (value: unknown): value is Element =>
  typeof value === 'object' &&
  value !== null &&
  (value as { nodeType?: unknown }).nodeType === 1 &&
  typeof (value as { contains?: unknown }).contains === 'function';

type DevtoolsHookLike = { renderers?: { values?: () => Iterable<unknown> } };

/** `__REACT_DEVTOOLS_GLOBAL_HOOK__.renderers` 가 있을 때만 버전을 얻는다. */
export const reactVersionOf = (hook: unknown): string | undefined => {
  const renderers = (hook as DevtoolsHookLike | null | undefined)?.renderers;
  if (renderers === undefined || typeof renderers.values !== 'function') {
    return undefined;
  }
  for (const renderer of renderers.values()) {
    const version = (renderer as { version?: unknown } | null)?.version;
    if (typeof version === 'string' && version.length > 0) {
      return version;
    }
  }
  return undefined;
};

export const defaultDevtoolsHook = (): unknown =>
  (globalThis as { __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown }).__REACT_DEVTOOLS_GLOBAL_HOOK__;

export const resolveReactTarget = (
  element: Element,
  options: ResolveReactTargetOptions = {},
): ResolveReactTargetResult => {
  const scope = options.scope ?? 'instance';
  const reactVersion = reactVersionOf(
    'devtoolsHook' in options ? options.devtoolsHook : defaultDevtoolsHook(),
  );
  const found = findFiber(element);

  if (found === null) {
    const reactTarget: ReactTarget = {
      fiberKey: 'unknown',
      location: { ...UNRESOLVED_LOCATION },
      componentChain: [],
      slotSelector: buildSlotSelector(element, null),
      scope,
      fingerprint: collectFingerprint(element),
    };
    if (reactVersion !== undefined) {
      reactTarget.reactVersion = reactVersion;
    }
    return { reactTarget, warnings: [{ ...FIBER_NOT_FOUND_WARNING }] };
  }

  // owner 체인: 각 owner 의 "정의 파일 내 위치" = 그 owner 가 생성한 직전 요소(prev)의 생성 위치.
  const componentChain: ComponentNode[] = [];
  let snapped: { location: SourceLocation; owner: FiberLike | null } | null = null;
  let prev: FiberLike = found.fiber;
  let owner = ownerOf(prev);
  for (let depth = 0; owner !== null && depth < MAX_OWNER_DEPTH; depth += 1) {
    const name = componentNameOf(owner);
    const location = locationOfFiber(prev);
    if (snapped === null && isUserLocation(location)) {
      snapped = { location, owner };
    }
    if (name !== null && componentChain.length < MAX_CHAIN_LENGTH) {
      const node: ComponentNode = { name, isUserCode: isUserLocation(location) };
      if (location !== null) {
        node.location = location;
      }
      componentChain.push(node);
    }
    prev = owner;
    owner = ownerOf(prev);
  }
  if (snapped === null) {
    // 체인 최상단(owner 없음)의 자기 생성 위치까지 확인한다.
    const topLocation = locationOfFiber(prev);
    if (isUserLocation(topLocation)) {
      snapped = { location: topLocation, owner: null };
    }
  }

  const userOwnerName = snapped?.owner ? componentNameOf(snapped.owner) : null;
  const root = snapped?.owner ? firstHostElementOf(snapped.owner) : null;
  const reactTarget: ReactTarget = {
    fiberKey: found.fiberKey,
    location: snapped?.location ?? { ...UNRESOLVED_LOCATION },
    componentChain,
    slotSelector: buildSlotSelector(element, root),
    scope,
    fingerprint: collectFingerprint(element, userOwnerName ?? undefined),
  };
  if (reactVersion !== undefined) {
    reactTarget.reactVersion = reactVersion;
  }
  return { reactTarget, warnings: [] };
};
