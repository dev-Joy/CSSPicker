import {
  Layer3DSnapshotSchema,
  type Layer3DMode,
  type Layer3DNode,
  type Layer3DSnapshot,
  type LayerRect,
  type ReactTarget,
  type WrapperCluster,
} from '@csspicker/shared';

// FR-12·FR-14·E-17 — 3D 스냅샷 조립(순수 로직).
// 수집기는 getBoundingClientRect 결과를 draft 로 넘기고, 여기서 0×0·display:contents·
// Fragment(rect 없는 합성 노드)를 자식 union rect 로 보정한 뒤 절단·노드 정합성·스키마 검증을 수행한다.
// 원본 페이지 DOM 은 읽기만 한다(쓰기 0건).

export const SUBTREE_MIN_DEPTH = 10 as const;
export const SUBTREE_MAX_DEPTH = 40 as const;
export const FULL_PAGE_MAX_NODES = 250 as const;
export const FULL_PAGE_MAX_DEPTH = 40 as const;

export type LibrarySourceKind = 'heuristic' | 'realpath-verified';

export type NodeDraft = {
  readonly nodeId: string;
  readonly componentName: string;
  readonly depth: number;
  readonly rect: LayerRect | null;
  readonly isLibrary: boolean;
  readonly isLibrarySource: LibrarySourceKind;
  readonly isHost: boolean;
  readonly portalGroupId?: string;
  readonly isPortalRoot?: boolean;
  readonly slotSelector?: string;
  readonly sourceHint?: string;
  readonly parentId: string | null;
  /** getComputedStyle(element).display === 'contents' — rect 보정 대상(E-17). */
  readonly displayContents?: boolean;
  readonly isOffscreen?: boolean;
  readonly reactTarget?: ReactTarget;
};

export type NormalizedDrafts = {
  readonly drafts: readonly NodeDraft[];
  readonly excludedIds: readonly string[];
};

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

export const hasUsableRect = (rect: LayerRect | null): rect is LayerRect =>
  rect !== null &&
  isFiniteNumber(rect.x) &&
  isFiniteNumber(rect.y) &&
  isFiniteNumber(rect.width) &&
  isFiniteNumber(rect.height) &&
  rect.width > 0 &&
  rect.height > 0;

const unionRects = (rects: readonly LayerRect[]): LayerRect | null => {
  if (rects.length === 0) {
    return null;
  }
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const rect of rects) {
    left = Math.min(left, rect.x);
    top = Math.min(top, rect.y);
    right = Math.max(right, rect.x + rect.width);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  if (![left, top, right, bottom].every(Number.isFinite) || right <= left || bottom <= top) {
    return null;
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
};

const childrenByParent = (drafts: readonly NodeDraft[]): Map<string, NodeDraft[]> => {
  const children = new Map<string, NodeDraft[]>();
  for (const draft of drafts) {
    if (draft.parentId === null) {
      continue;
    }
    const list = children.get(draft.parentId);
    if (list === undefined) {
      children.set(draft.parentId, [draft]);
    } else {
      list.push(draft);
    }
  }
  return children;
};

/**
 * rect null·0×0·display:contents·Fragment 노드를 자식 union rect 로 보정한다.
 * 자식도 유효 rect 가 없으면 스냅샷에서 제외하고 excludedIds 로 알린다(E-17).
 */
export const normalizeDraftRects = (drafts: readonly NodeDraft[]): NormalizedDrafts => {
  const byId = new Map<string, NodeDraft>();
  for (const draft of drafts) {
    byId.set(draft.nodeId, draft);
  }
  const children = childrenByParent(drafts);
  const resolved = new Map<string, LayerRect | null>();
  const visiting = new Set<string>();

  const resolveRect = (draft: NodeDraft): LayerRect | null => {
    const cached = resolved.get(draft.nodeId);
    if (cached !== undefined || resolved.has(draft.nodeId)) {
      return cached ?? null;
    }
    if (visiting.has(draft.nodeId)) {
      return null;
    }
    visiting.add(draft.nodeId);
    let rect: LayerRect | null;
    if (!draft.displayContents && hasUsableRect(draft.rect)) {
      rect = draft.rect;
    } else {
      const childRects: LayerRect[] = [];
      for (const child of children.get(draft.nodeId) ?? []) {
        const childRect = resolveRect(child);
        if (childRect !== null) {
          childRects.push(childRect);
        }
      }
      rect = unionRects(childRects);
    }
    visiting.delete(draft.nodeId);
    resolved.set(draft.nodeId, rect);
    return rect;
  };

  const included: NodeDraft[] = [];
  const excludedIds: string[] = [];
  for (const draft of drafts) {
    const rect = resolveRect(draft);
    if (rect === null) {
      excludedIds.push(draft.nodeId);
      continue;
    }
    included.push(rect === draft.rect ? draft : { ...draft, rect });
  }
  return { drafts: included, excludedIds };
};

export type OffscreenViewport = {
  readonly width: number;
  readonly height: number;
};

const isOffscreenRect = (rect: LayerRect, viewport: OffscreenViewport): boolean =>
  rect.x + rect.width <= 0 ||
  rect.y + rect.height <= 0 ||
  rect.x >= viewport.width ||
  rect.y >= viewport.height;

/** viewport 밖 노드를 isOffscreen 으로 표시한다(FR-14). */
export const markOffscreen = (
  drafts: readonly NodeDraft[],
  viewport: OffscreenViewport,
): NodeDraft[] =>
  drafts.map((draft) => {
    const isOffscreen =
      draft.rect !== null && hasUsableRect(draft.rect) && isOffscreenRect(draft.rect, viewport);
    return draft.isOffscreen === isOffscreen ? draft : { ...draft, isOffscreen };
  });

export type TruncateOptions = {
  readonly maxNodes: number;
  readonly maxDepth: number;
};

export type TruncateResult = {
  readonly drafts: readonly NodeDraft[];
  readonly truncated: boolean;
};

/** 깊이·개수 절단. 입력 순서(DFS pre-order)를 보존한다(FR-12 truncated). */
export const truncateDrafts = (
  drafts: readonly NodeDraft[],
  options: TruncateOptions,
): TruncateResult => {
  const maxNodes = Math.max(1, Math.trunc(options.maxNodes));
  const maxDepth = Math.max(0, Math.trunc(options.maxDepth));
  const kept: NodeDraft[] = [];
  let truncated = false;
  for (const draft of drafts) {
    if (draft.depth > maxDepth) {
      truncated = true;
      continue;
    }
    if (kept.length >= maxNodes) {
      truncated = true;
      break;
    }
    kept.push(draft);
  }
  return { drafts: kept, truncated };
};

export type Layer3DSnapshotInput = {
  readonly mode: Layer3DMode;
  /** normalizeDraftRects 를 거친(rect 보유) draft. */
  readonly drafts: readonly NodeDraft[];
  readonly viewport: {
    readonly width: number;
    readonly height: number;
    readonly devicePixelRatio: number;
  };
  readonly wrapperClusters?: readonly WrapperCluster[];
  readonly portalGroupIds?: readonly string[];
  readonly truncated?: boolean;
  readonly snapshotDirty?: boolean;
  readonly dirtyReason?: Layer3DSnapshot['dirtyReason'];
};

const clampDepth = (depth: number): number =>
  Number.isFinite(depth) ? Math.max(0, Math.trunc(depth)) : 0;

const includedAncestorId = (
  draft: NodeDraft,
  byId: ReadonlyMap<string, NodeDraft>,
  included: ReadonlySet<string>,
): string | null => {
  let current = draft.parentId;
  let guard = 0;
  while (current !== null && guard < 10_000) {
    if (included.has(current)) {
      return current;
    }
    current = byId.get(current)?.parentId ?? null;
    guard += 1;
  }
  return null;
};

const toNodes = (drafts: readonly NodeDraft[]): Layer3DNode[] => {
  const byId = new Map<string, NodeDraft>();
  for (const draft of drafts) {
    byId.set(draft.nodeId, draft);
  }
  const included = new Set(byId.keys());
  const childIds = new Map<string, string[]>();
  const parentOf = new Map<string, string | null>();
  for (const draft of drafts) {
    const parentId = includedAncestorId(draft, byId, included);
    parentOf.set(draft.nodeId, parentId);
    if (parentId !== null) {
      const list = childIds.get(parentId);
      if (list === undefined) {
        childIds.set(parentId, [draft.nodeId]);
      } else {
        list.push(draft.nodeId);
      }
    }
  }

  const nodes: Layer3DNode[] = [];
  for (const draft of drafts) {
    if (!hasUsableRect(draft.rect)) {
      continue;
    }
    nodes.push({
      nodeId: draft.nodeId,
      componentName: draft.componentName,
      depth: clampDepth(draft.depth),
      rect: draft.rect,
      isOffscreen: draft.isOffscreen === true,
      isLibrary: draft.isLibrary,
      isLibrarySource: draft.isLibrarySource,
      isHost: draft.isHost,
      ...(draft.portalGroupId === undefined ? {} : { portalGroupId: draft.portalGroupId }),
      ...(draft.isPortalRoot === true ? { isPortalRoot: true } : {}),
      ...(draft.slotSelector === undefined || draft.slotSelector.length === 0
        ? {}
        : { slotSelector: draft.slotSelector }),
      ...(draft.sourceHint === undefined || draft.sourceHint.length === 0
        ? {}
        : { sourceHint: draft.sourceHint }),
      ...(draft.reactTarget === undefined ? {} : { reactTarget: draft.reactTarget }),
      parentId: parentOf.get(draft.nodeId) ?? null,
      childIds: childIds.get(draft.nodeId) ?? [],
    });
  }
  return nodes;
};

const sanitizeClusters = (
  clusters: readonly WrapperCluster[],
  nodes: readonly Layer3DNode[],
): WrapperCluster[] => {
  const ids = new Set(nodes.map((node) => node.nodeId));
  const sanitized: WrapperCluster[] = [];
  for (const cluster of clusters) {
    const nodeIds = cluster.nodeIds.filter((id) => ids.has(id));
    if (nodeIds.length < 2) {
      continue;
    }
    sanitized.push({ ...cluster, nodeIds, expanded: false });
  }
  return sanitized;
};

const fallbackRect: LayerRect = { x: 0, y: 0, width: 0, height: 0 };

const sanitizeNode = (node: Layer3DNode): Layer3DNode => {
  const rect = hasUsableRect(node.rect) ? node.rect : fallbackRect;
  return {
    ...node,
    componentName: node.componentName.length > 0 ? node.componentName : 'Unknown',
    depth: clampDepth(node.depth),
    rect: {
      x: isFiniteNumber(rect.x) ? rect.x : 0,
      y: isFiniteNumber(rect.y) ? rect.y : 0,
      width: isFiniteNumber(rect.width) ? Math.max(0, rect.width) : 0,
      height: isFiniteNumber(rect.height) ? Math.max(0, rect.height) : 0,
    },
  };
};

/**
 * Layer3DSnapshotSchema 를 만족하는 스냅샷을 조립한다.
 * baseScreenshotDataUrl 은 포함하지 않는다(캡처 시퀀스가 주입).
 * safeParse 실패 시 참조 정합성·rect 를 조정하고, 그래도 실패하면 클러스터를 비운 최소 스냅샷으로 수렴한다.
 */
export const buildLayer3DSnapshot = (input: Layer3DSnapshotInput): Layer3DSnapshot => {
  const nodes = toNodes(input.drafts);
  const nodeIds = new Set(nodes.map((node) => node.nodeId));
  const portalGroupIds = Array.from(
    new Set(
      (input.portalGroupIds ?? input.drafts.map((draft) => draft.portalGroupId)).filter(
        (value): value is string => typeof value === 'string' && value.length > 0,
      ),
    ),
  );
  const snapshot = {
    mode: input.mode,
    nodes,
    wrapperClusters: sanitizeClusters(input.wrapperClusters ?? [], nodes),
    portalGroupIds,
    viewport: {
      width: Math.max(0, input.viewport.width),
      height: Math.max(0, input.viewport.height),
      devicePixelRatio:
        Number.isFinite(input.viewport.devicePixelRatio) && input.viewport.devicePixelRatio > 0
          ? input.viewport.devicePixelRatio
          : 1,
    },
    viewportOnlyBase: true as const,
    truncated: input.truncated === true,
    snapshotDirty: input.snapshotDirty === true,
    ...(input.dirtyReason === undefined ? {} : { dirtyReason: input.dirtyReason }),
  };

  const parsed = Layer3DSnapshotSchema.safeParse(snapshot);
  if (parsed.success) {
    return parsed.data;
  }

  const adjusted = {
    ...snapshot,
    nodes: nodes.filter((node) => nodeIds.has(node.nodeId)).map(sanitizeNode),
    wrapperClusters: sanitizeClusters(snapshot.wrapperClusters, nodes),
  };
  const retried = Layer3DSnapshotSchema.safeParse(adjusted);
  if (retried.success) {
    return retried.data;
  }

  const minimal = {
    ...adjusted,
    wrapperClusters: [],
    portalGroupIds: [],
  };
  const final = Layer3DSnapshotSchema.safeParse(minimal);
  return final.success ? final.data : (minimal as Layer3DSnapshot);
};
