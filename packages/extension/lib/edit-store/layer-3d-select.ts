import type { Layer3DNode, Layer3DSnapshot, ReactTarget, StyleContext } from '@csspicker/shared';
import { createBaseline, type Baseline } from '../diff/baseline';
import { newChangeId } from '../ids/uuid';
import type { EditContextResult } from '../messages/types';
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
  /** FR-15 — rect 중심 point 로 재수집한 컨텍스트(baseline·mountTokens·root font-size 파생). */
  readonly context?: EditContextResult;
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
  const { node, snapshot, context } = input;
  const target = context?.reactTarget ?? resolve3DReactTarget(node, snapshot);
  if (target === null) {
    return null;
  }
  const scope = node.slotSelector === undefined ? 'instance' : 'slot';
  const slotSelector = (node.slotSelector ?? target.slotSelector).trim();
  const mountTokens =
    input.mountTokens?.filter((token) => token.length > 0) ??
    context?.targetKeySet.filter((token) => token.length > 0) ??
    [];
  const baseline =
    input.baseline ??
    (context === undefined ? createBaseline([], []) : createBaseline(context.authored, []));
  const rootFontSizePx = input.rootFontSizePx ?? context?.rootFontSizePx;
  const instanceCount = input.instanceCount ?? context?.instanceCount ?? null;
  const instanceCountTruncated = input.instanceCountTruncated ?? context?.instanceCountTruncated;
  const styleContext: StyleContext =
    context === undefined
      ? (input.styleContext ?? { ...DEFAULT_STYLE_CONTEXT })
      : {
          ...(input.styleContext ?? DEFAULT_STYLE_CONTEXT),
          viewportWidth: context.viewportWidth,
          colorScheme: context.colorScheme,
          cssVariables: context.cssVariables,
          pseudoState: 'default',
        };

  return {
    changeId: newChangeId(),
    tabId: input.tabId,
    frameId: input.frameId,
    origin: input.origin,
    pageUrl: input.pageUrl,
    status: 'draft',
    reactTarget: { ...target, scope },
    styleContext,
    baseline,
    edits: {},
    units: {},
    changes: [],
    instanceCount,
    ...(instanceCountTruncated === undefined ? {} : { instanceCountTruncated }),
    ...(rootFontSizePx === undefined ? {} : { rootFontSizePx }),
    instanceConfirmed: false,
    previewEnabled: true,
    previewTargets: {
      scope,
      ...(slotSelector.length === 0 ? {} : { slotSelector }),
      ...(mountTokens.length === 0 ? {} : { mountTokens }),
    },
  };
};
