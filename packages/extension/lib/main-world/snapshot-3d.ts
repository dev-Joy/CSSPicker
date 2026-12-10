import {
  formatSourceLocation,
  parseSourceLocation,
  type Layer3DMode,
  type Layer3DSnapshot,
  type ReactTarget,
} from '@csspicker/shared';
import type { FiberLike } from '../fiber/find-fiber';
import {
  componentNameOf,
  locationOfFiber,
  resolveReactTarget,
} from '../fiber/resolve-react-target';
import { isLibraryPath } from '../fiber/user-code-heuristic';
import {
  FULL_PAGE_MAX_DEPTH,
  FULL_PAGE_MAX_NODES,
  SUBTREE_MAX_DEPTH,
  buildLayer3DSnapshot,
  markOffscreen,
  normalizeDraftRects,
  truncateDrafts,
  type NodeDraft,
} from '../layer-3d/snapshot';
import { groupWrapperClusters } from '../layer-3d/wrapper-grouper';
import { buildSlotSelector } from '../selector/slot-selector';
import { ascendHostRoot, firstHostElementOf, hostRootsOf, nearestComponentOf } from './fiber-tree';
import { HOST_PORTAL_TAG, collectPortalBoundaries } from './portal';
import { hash12 } from './source-key';

// FR-12·FR-15 — MAIN world 3D 스냅샷 수집기.
// Fiber return/child/sibling 만 읽는 DFS. getBoundingClientRect·getComputedStyle 외 DOM 쓰기 0건
// (data-cp-* 등 페이지 DOM 마킹 금지). 0×0·display:contents·Fragment 보정은 layer-3d/snapshot 에 위임한다.

export type SnapshotCollectionWindow = {
  readonly innerWidth: number;
  readonly innerHeight?: number;
  readonly devicePixelRatio?: number;
};

export type CollectLayer3DSnapshotDeps = {
  readonly doc: Document;
  readonly win: SnapshotCollectionWindow;
  /** 마지막 Pick 의 Fiber(또는 사용자 컴포넌트). null 이면 빈 스냅샷(E-15 크래시 금지). */
  readonly fiber: FiberLike | null;
  readonly mode: Layer3DMode;
  readonly maxNodes?: number;
  readonly maxDepth?: number;
  /** 기본 ① isLibraryPath(sourceHint) 휴리스틱. 데몬 realpath 보정 시 교체 지점. */
  readonly isLibrarySourceOf?: (sourceHint: string | undefined, fiber: FiberLike) => boolean;
  /** 선택 노드 reactTarget 산출용 요소(미지정 시 Fiber 의 첫 host 요소). */
  readonly focusElement?: Element | null;
  /** 탐지된 Fiber 키(`__reactFiber$` | `__reactInternalInstance$`). */
  readonly fiberKey?: string;
};

export type CollectLayer3DSnapshotWithElementsResult = {
  readonly snapshot: Layer3DSnapshot;
  readonly snapshotId: string;
  readonly elementsByNodeId: ReadonlyMap<string, Element>;
  /** INT-20261210-003123 — snapshotId 바인딩 내부 전용 Fiber 맵(페이로드·shared 스키마 전송 금지). */
  readonly fibersByNodeId: ReadonlyMap<string, FiberLike>;
  readonly hasFiber: boolean;
  readonly fiberKey?: string;
};

const nodeIds = new WeakMap<FiberLike, string>();
let nodeIdSequence = 0;
let snapshotIdSequence = 0;

const nextSnapshotId = (): string => {
  snapshotIdSequence += 1;
  return `snap-${snapshotIdSequence}`;
};

const nodeIdOf = (fiber: FiberLike): string => {
  const existing = nodeIds.get(fiber);
  if (existing !== undefined) {
    return existing;
  }
  nodeIdSequence += 1;
  const next = `layer-${nodeIdSequence}`;
  nodeIds.set(fiber, next);
  return next;
};

const elementCache = new WeakMap<FiberLike, Element | null>();

const isElementLike = (value: unknown): value is Element =>
  typeof value === 'object' &&
  value !== null &&
  (value as { nodeType?: unknown }).nodeType === 1 &&
  typeof (value as { getBoundingClientRect?: unknown }).getBoundingClientRect === 'function';

const elementOfFiber = (fiber: FiberLike): Element | null => {
  if (elementCache.has(fiber)) {
    return elementCache.get(fiber) ?? null;
  }
  let element: Element | null = null;
  if (typeof fiber.type === 'string' && isElementLike(fiber.stateNode)) {
    element = fiber.stateNode;
  } else if (componentNameOf(fiber) !== null) {
    element = firstHostElementOf(fiber);
  }
  elementCache.set(fiber, element);
  return element;
};

const rectOfElement = (element: Element | null): NodeDraft['rect'] => {
  if (element === null) {
    return null;
  }
  try {
    const rect = element.getBoundingClientRect();
    if (![rect.left, rect.top, rect.width, rect.height].every(Number.isFinite)) {
      return null;
    }
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  } catch {
    return null;
  }
};

const displayContentsOf = (doc: Document, element: Element | null): boolean => {
  if (element === null) {
    return false;
  }
  const view = doc.defaultView;
  if (view === null || typeof view.getComputedStyle !== 'function') {
    return false;
  }
  try {
    return view.getComputedStyle(element).display === 'contents';
  } catch {
    return false;
  }
};

const sourceHintOf = (fiber: FiberLike): string | undefined => {
  const location = locationOfFiber(fiber);
  if (location === null || location.file.length === 0) {
    return undefined;
  }
  return formatSourceLocation(location);
};

type NodeKind = 'composite' | 'host' | 'portal' | null;

const kindOf = (fiber: FiberLike): NodeKind => {
  if (fiber.tag === HOST_PORTAL_TAG) {
    return 'portal';
  }
  if (componentNameOf(fiber) !== null) {
    return 'composite';
  }
  if (typeof fiber.type === 'string' && isElementLike(fiber.stateNode)) {
    return 'host';
  }
  return null;
};

type CollectionState = {
  readonly drafts: NodeDraft[];
  readonly elementsByNodeId: Map<string, Element>;
  readonly fibersByNodeId: Map<string, FiberLike>;
  readonly maxNodes: number;
  readonly maxDepth: number;
  readonly isLibrarySourceOf: (sourceHint: string | undefined, fiber: FiberLike) => boolean;
  readonly focusFiber: FiberLike | null;
  readonly focusTarget: ReactTarget | undefined;
  readonly portalIds: readonly string[];
  portalIndex: number;
  stopped: boolean;
};

const draftOf = (
  state: CollectionState,
  doc: Document,
  fiber: FiberLike,
  depth: number,
  parentId: string | null,
  componentRoot: Element | null,
  portalGroup: string | undefined,
  portalCursor: { index: number },
): NodeDraft | null => {
  const kind = kindOf(fiber);
  if (kind === null) {
    return null;
  }
  const element = elementOfFiber(fiber);
  const hint = sourceHintOf(fiber);
  const isLibrary = kind !== 'portal' && state.isLibrarySourceOf(hint, fiber);
  const name =
    kind === 'portal'
      ? 'Portal'
      : kind === 'host'
        ? String(fiber.type)
        : (componentNameOf(fiber) ?? 'Unknown');

  let portalGroupId = portalGroup;
  let isPortalRoot = false;
  if (kind === 'portal') {
    const nextId =
      state.portalIds[portalCursor.index] ??
      `portal-${hash12(`portal:${portalCursor.index}:${hint ?? ''}`)}`;
    portalCursor.index += 1;
    portalGroupId = nextId;
    isPortalRoot = true;
  }

  const slotSelector =
    kind === 'host' && element !== null
      ? ((): string | undefined => {
          const selector = buildSlotSelector(element, componentRoot);
          return selector.length === 0 || selector === ':scope' ? undefined : selector;
        })()
      : undefined;

  const reactTarget =
    state.focusFiber !== null && fiber === state.focusFiber ? state.focusTarget : undefined;

  const nodeId = nodeIdOf(fiber);
  if (element !== null) {
    state.elementsByNodeId.set(nodeId, element);
  }
  state.fibersByNodeId.set(nodeId, fiber);

  return {
    nodeId,
    componentName: name,
    depth,
    rect: rectOfElement(element),
    isLibrary,
    isLibrarySource: 'heuristic',
    isHost: kind === 'host',
    ...(portalGroupId === undefined ? {} : { portalGroupId }),
    ...(isPortalRoot ? { isPortalRoot: true } : {}),
    ...(slotSelector === undefined ? {} : { slotSelector }),
    ...(hint === undefined ? {} : { sourceHint: hint }),
    parentId,
    displayContents: displayContentsOf(doc, element),
    ...(reactTarget === undefined ? {} : { reactTarget }),
  };
};

const childOf = (fiber: FiberLike): FiberLike | null => fiber.child ?? null;

/**
 * DFS pre-order. componentRoot 는 slotSelector 기준이 되는 가장 가까운 컴포넌트 루트 요소다.
 * maxNodes/maxDepth 상한에 닿으면 state.stopped 로 중단한다.
 */
const walkSubtree = (
  state: CollectionState,
  doc: Document,
  start: FiberLike | null,
  depth: number,
  parentId: string | null,
  componentRoot: Element | null,
  portalGroup: string | undefined,
  portalCursor: { index: number },
): void => {
  let current = start;
  while (current !== null && !state.stopped) {
    if (depth > state.maxDepth) {
      state.stopped = true;
      return;
    }
    if (state.drafts.length >= state.maxNodes) {
      state.stopped = true;
      return;
    }
    const kind = kindOf(current);
    const selfRoot =
      kind === 'composite' || kind === 'portal' ? elementOfFiber(current) : componentRoot;
    const draft =
      kind === null
        ? null
        : draftOf(state, doc, current, depth, parentId, componentRoot, portalGroup, portalCursor);
    if (draft !== null) {
      state.drafts.push(draft);
    }
    const nextParentId = draft?.nodeId ?? parentId;
    const nextPortal = draft?.portalGroupId ?? portalGroup;
    walkSubtree(
      state,
      doc,
      childOf(current),
      depth + 1,
      nextParentId,
      selfRoot ?? componentRoot,
      nextPortal,
      portalCursor,
    );
    current = current.sibling ?? null;
  }
};

const focusAncestors = (focus: FiberLike): FiberLike[] => {
  // leaf → root 순으로 모은 뒤 root → leaf 로 뒤집는다.
  const leafFirst: FiberLike[] = [];
  let current: FiberLike | null = focus;
  let depth = 0;
  while (current !== null && depth <= SUBTREE_MAX_DEPTH) {
    leafFirst.push(current);
    current = current.return ?? null;
    depth += 1;
  }
  // 조상 상한: focus 자신은 제외한 개수가 SUBTREE_MAX_DEPTH 를 넘지 않게 자른다.
  const limited = leafFirst.slice(0, SUBTREE_MAX_DEPTH + 1);
  return limited.reverse();
};

const isUserTarget = (target: ReactTarget | undefined): target is ReactTarget =>
  target !== undefined &&
  (target.location.source !== 'unresolved' || target.location.file.length > 0);

type ResolveFocusResult = {
  readonly fiber: FiberLike | null;
  readonly target: ReactTarget | undefined;
};

const resolveFocus = (deps: CollectLayer3DSnapshotDeps): ResolveFocusResult => {
  if (deps.fiber === null) {
    return { fiber: null, target: undefined };
  }
  const focus = nearestComponentOf(deps.fiber) ?? deps.fiber;
  const focusElement = deps.focusElement ?? elementOfFiber(focus);
  if (focusElement === null) {
    return { fiber: focus, target: undefined };
  }
  const resolved = resolveReactTarget(focusElement);
  const fiberFound = !resolved.warnings.some((warning) => warning.code === 'react-fiber-not-found');
  return {
    fiber: focus,
    target: fiberFound && isUserTarget(resolved.reactTarget) ? resolved.reactTarget : undefined,
  };
};

const viewportOf = (win: SnapshotCollectionWindow) => ({
  width: Number.isFinite(win.innerWidth) ? Math.max(0, win.innerWidth) : 0,
  height:
    typeof win.innerHeight === 'number' && Number.isFinite(win.innerHeight)
      ? Math.max(0, win.innerHeight)
      : 0,
  devicePixelRatio:
    typeof win.devicePixelRatio === 'number' && Number.isFinite(win.devicePixelRatio)
      ? win.devicePixelRatio
      : 1,
});

/**
 * Layer3DSnapshot과 함께 snapshotId·nodeId→Element 매핑·Fiber 메타를 반환한다.
 * DOM 복제 스냅샷 수집 및 snapshot-node 바인딩에 재사용한다.
 */
export const collectLayer3DSnapshotWithElements = (
  deps: CollectLayer3DSnapshotDeps,
): CollectLayer3DSnapshotWithElementsResult => {
  const viewport = viewportOf(deps.win);
  const isLibrarySourceOf =
    deps.isLibrarySourceOf ??
    ((hint: string | undefined): boolean => {
      if (hint === undefined) {
        return false;
      }
      const file = parseSourceLocation(hint)?.file ?? hint;
      return isLibraryPath(file);
    });

  const { fiber: focus, target } = resolveFocus(deps);
  const requestedMaxDepth =
    deps.maxDepth ?? (deps.mode === 'full-page' ? FULL_PAGE_MAX_DEPTH : SUBTREE_MAX_DEPTH);
  const maxDepth = Math.max(
    0,
    Math.min(
      requestedMaxDepth,
      deps.mode === 'full-page' ? FULL_PAGE_MAX_DEPTH : SUBTREE_MAX_DEPTH,
    ),
  );
  const requestedMaxNodes = deps.maxNodes ?? FULL_PAGE_MAX_NODES;
  // FR-12 — full-page 는 요청 상한이 더 커도 FULL_PAGE_MAX_NODES 를 넘지 않는다.
  const maxNodes =
    deps.mode === 'full-page'
      ? Math.max(1, Math.min(requestedMaxNodes, FULL_PAGE_MAX_NODES))
      : Math.max(1, requestedMaxNodes);

  const portalIds =
    focus === null
      ? []
      : collectPortalBoundaries(focus).boundaries.map((item) => item.portalGroupId);

  const state: CollectionState = {
    drafts: [],
    elementsByNodeId: new Map<string, Element>(),
    fibersByNodeId: new Map<string, FiberLike>(),
    maxNodes,
    maxDepth,
    isLibrarySourceOf,
    focusFiber: focus,
    focusTarget: target,
    portalIds,
    portalIndex: 0,
    stopped: false,
  };
  const portalCursor = { index: 0 };
  let hasFiber = deps.fiber !== null;

  if (deps.mode === 'subtree-focus' && focus !== null) {
    const ancestors = focusAncestors(focus);
    let parentId: string | null = null;
    let portalGroup: string | undefined;
    for (let index = 0; index < ancestors.length; index += 1) {
      const fiber = ancestors[index];
      if (fiber === undefined) {
        continue;
      }
      if (state.drafts.length >= maxNodes) {
        state.stopped = true;
        break;
      }
      // 조상은 각자 자기 자식을 이미 경로상 다음 노드로만 갖는다(형제 확장 없음).
      const draft = draftOf(
        state,
        deps.doc,
        fiber,
        index,
        parentId,
        elementOfFiber(fiber),
        portalGroup,
        portalCursor,
      );
      if (draft !== null) {
        state.drafts.push(draft);
        parentId = draft.nodeId;
        portalGroup = draft.portalGroupId ?? portalGroup;
      }
    }
    if (!state.stopped) {
      walkSubtree(
        state,
        deps.doc,
        focus.child ?? null,
        ancestors.length,
        parentId,
        elementOfFiber(focus),
        portalGroup,
        portalCursor,
      );
    }
  } else {
    const primary = deps.fiber === null ? null : ascendHostRoot(deps.fiber);
    const roots = [...hostRootsOf(deps.doc)];
    if (primary !== null && !roots.includes(primary)) {
      roots.unshift(primary);
    }
    if (roots.length > 0) {
      hasFiber = true;
    }
    for (const root of roots) {
      if (state.stopped) {
        break;
      }
      walkSubtree(state, deps.doc, root.child ?? null, 0, null, null, undefined, portalCursor);
    }
  }

  const normalized = normalizeDraftRects(state.drafts);
  const marked = markOffscreen(normalized.drafts, viewport);
  const truncated = truncateDrafts(marked, { maxNodes, maxDepth });
  const wrapperClusters = groupWrapperClusters(truncated.drafts);

  const snapshot = buildLayer3DSnapshot({
    mode: deps.mode,
    drafts: truncated.drafts,
    viewport,
    wrapperClusters,
    portalGroupIds: Array.from(
      new Set(
        truncated.drafts
          .map((draft) => draft.portalGroupId)
          .filter((value): value is string => value !== undefined),
      ),
    ),
    truncated: state.stopped || truncated.truncated,
  });

  const elementsByNodeId = new Map<string, Element>();
  for (const node of snapshot.nodes) {
    const el = state.elementsByNodeId.get(node.nodeId);
    if (el !== undefined) {
      elementsByNodeId.set(node.nodeId, el);
    }
  }

  const fibersByNodeId = new Map<string, FiberLike>();
  for (const node of snapshot.nodes) {
    const fiber = state.fibersByNodeId.get(node.nodeId);
    if (fiber !== undefined) {
      fibersByNodeId.set(node.nodeId, fiber);
    }
  }

  return {
    snapshot,
    snapshotId: nextSnapshotId(),
    elementsByNodeId,
    fibersByNodeId,
    hasFiber,
    ...(deps.fiberKey === undefined ? {} : { fiberKey: deps.fiberKey }),
  };
};

/**
 * Layer3DSnapshot 을 만든다. baseScreenshotDataUrl 은 포함하지 않는다(캡처 시퀀스가 주입).
 * - subtree-focus: 조상 최대 40층 + 선택 노드 자손 DFS(maxDepth 40).
 * - full-page: HostRoot 부터 maxNodes 250·maxDepth 40 절단(truncated true).
 */
export const collectLayer3DSnapshot = (deps: CollectLayer3DSnapshotDeps): Layer3DSnapshot =>
  collectLayer3DSnapshotWithElements(deps).snapshot;
