import type { Layer3DNode, Layer3DSnapshot, ReactTarget, StyleContext } from '@csspicker/shared';
import { createBaseline, type Baseline } from '../diff/baseline';
import type { EditItem } from './types';

// FR-15·D-12 — 3D 선택 → 2D 와 동일한 EditItem/큐 적재.
// 별도 3D 큐를 만들지 않는다. 노드에 reactTarget 이 없으면 상위 노드로 폴백하고, 없으면 null.

export type Draft3DNodeInput = {
  readonly node: Layer3DNode;
  readonly snapshot: Layer3DSnapshot;
  readonly tabId: number;
  readonly frameId: number;
  readonly origin: string;
  readonly pageUrl: string;
  readonly baseline?: Baseline;
  /** 4B 편집 패널이 실제 컨텍스트를 넘길 때 사용. 미지정 시 plain-css 기본값. */
  readonly styleContext?: StyleContext;
  /** MAIN 이 스탬프한 타깃 토큰(없으면 content 가 마지막 EDIT_CONTEXT_RESULT 사용). */
  readonly mountTokens?: readonly string[];
  readonly instanceCount?: number | null;
  readonly instanceCountTruncated?: boolean;
  /** E-12 — Pick 시점 root font-size(px). */
  readonly rootFontSizePx?: number;
};

const DEFAULT_STYLE_CONTEXT: StyleContext = {
  detectedSystem: 'plain-css',
  cssLayers: [],
  hasUnlayeredConflict: false,
  recommendedEdit: 'plain-css-file',
  pseudoState: 'default',
};

const newChangeId = (): string => {
  const source = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  return `draft-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
};

const findNode = (snapshot: Layer3DSnapshot, nodeId: string): Layer3DNode | null => {
  for (const node of snapshot.nodes) {
    if (node.nodeId === nodeId) {
      return node;
    }
  }
  return null;
};

/** 선택 노드 → 상위 순으로 첫 reactTarget 보유 노드. */
export const resolve3DReactTarget = (
  node: Layer3DNode,
  snapshot: Layer3DSnapshot,
): ReactTarget | null => {
  if (node.reactTarget !== undefined) {
    return node.reactTarget;
  }
  let parentId = node.parentId;
  let guard = 0;
  while (parentId !== null && guard < snapshot.nodes.length + 1) {
    const parent = findNode(snapshot, parentId);
    if (parent === null) {
      return null;
    }
    if (parent.reactTarget !== undefined) {
      return parent.reactTarget;
    }
    parentId = parent.parentId;
    guard += 1;
  }
  return null;
};

export const draftFrom3DNode = (input: Draft3DNodeInput): EditItem | null => {
  const { node, snapshot } = input;
  const target = resolve3DReactTarget(node, snapshot);
  if (target === null) {
    return null;
  }
  const scope = node.slotSelector === undefined ? 'instance' : 'slot';
  const slotSelector = (node.slotSelector ?? target.slotSelector).trim();
  const mountTokens = input.mountTokens?.filter((token) => token.length > 0) ?? [];

  return {
    changeId: newChangeId(),
    tabId: input.tabId,
    frameId: input.frameId,
    origin: input.origin,
    pageUrl: input.pageUrl,
    status: 'draft',
    reactTarget: { ...target, scope },
    styleContext: input.styleContext ?? { ...DEFAULT_STYLE_CONTEXT },
    baseline: input.baseline ?? createBaseline([], []),
    edits: {},
    units: {},
    changes: [],
    instanceCount: input.instanceCount ?? null,
    ...(input.instanceCountTruncated === undefined
      ? {}
      : { instanceCountTruncated: input.instanceCountTruncated }),
    ...(input.rootFontSizePx === undefined ? {} : { rootFontSizePx: input.rootFontSizePx }),
    instanceConfirmed: false,
    previewEnabled: true,
    previewTargets: {
      scope,
      ...(slotSelector.length === 0 ? {} : { slotSelector }),
      ...(mountTokens.length === 0 ? {} : { mountTokens }),
    },
  };
};
