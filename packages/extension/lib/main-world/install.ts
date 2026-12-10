import { findFiber } from '../fiber/find-fiber';
import { componentNameOf, resolveReactTarget } from '../fiber/resolve-react-target';
import { postEnvelope } from '../bridge/envelope';
import type { StyleSheetLike } from '../style/detect-style-system';
import type { FiberLike } from '../fiber/find-fiber';
import { PREVIEW_STYLE_ID, type LayerRect } from '@csspicker/shared';
import { createBridgeChannel, type BridgeWindowWithEvents } from '../messages/bridge';
import {
  FEATURE_MESSAGE_TYPES,
  type EditContextResult,
  type LayerStackItem,
} from '../messages/types';
import {
  MAX_LAYER_STACK_ITEMS,
  parseCapture3DSnapshot,
  parseEditContextBridgeRequest,
  parseLayerStackRequest,
  parseNodePropsRequest,
} from '../messages/schemas';
import { OVERLAY_HOST_ID } from '../overlay/host';
import { DEFAULT_PICK_LRU_LIMIT, createLruMap, type LruMap } from '../pick/lru-map';
import { isNonEmptyString, isRecord } from '../is-record';
import {
  VISUAL_STYLE_PROPS,
  collectDomCloneBundle,
  type DomClonePlaneTarget,
} from './dom-clone-snapshot';
import { collectEditContext, type ColorSchemeWindow } from './edit-context';
import { layerElementOf } from './layer-target';
import { collectNodeProps } from './node-props';
import { collectLayer3DSnapshotWithElements } from './snapshot-3d';

// spec §6.4 — MAIN world 수집기 창구.
// 편집 컨텍스트 요청은 ① nonce 브리지로 수신하고, ① resolveReactTarget 을 그대로 재사용해
// Fiber 탐지 결과를 일관되게 유지한다. 결과는 같은 envelope 로 ISOLATED 에만 전달한다(데몬 직접 통신 금지).

export type PickBinding = {
  readonly fiber: FiberLike | null;
  readonly element: Element;
};

export type MainWorldCollectorWindow = BridgeWindowWithEvents &
  ColorSchemeWindow & {
    readonly innerHeight?: number;
    readonly devicePixelRatio?: number;
  };

export type MainWorldCollectorDeps = {
  readonly win: MainWorldCollectorWindow;
  readonly doc: Document;
  readonly nonce: () => string | null;
  readonly elementAt?: (x: number, y: number) => Element | null;
  /** FR-15 테스트 주입용. 미지정 시 doc.elementsFromPoint 를 쓴다. */
  readonly elementsAt?: (x: number, y: number) => readonly Element[];
  readonly sheets?: Iterable<StyleSheetLike>;
  /** FR-2·FR-4 — pickId 별 확정 요소·Fiber LRU 20 바인딩 저장소. */
  readonly pickBindings?: LruMap<string, PickBinding>;
  /** INT-20261206-005146 — snapshotId 별 (nodeId → Element) LRU 20 바인딩 저장소. */
  readonly snapshotBindings?: LruMap<string, ReadonlyMap<string, Element>>;
  /** INT-20261210-003123 — snapshotId 별 (nodeId → Fiber) LRU 20 저장소(props 온디맨드 조회용). */
  readonly snapshotFibers?: LruMap<string, ReadonlyMap<string, FiberLike>>;
};

const elementAtPoint = (doc: Document, x: number, y: number): Element | null => {
  try {
    return doc.elementFromPoint(x, y);
  } catch {
    return null;
  }
};

const elementsAtPoint = (doc: Document, x: number, y: number): readonly Element[] => {
  try {
    return typeof doc.elementsFromPoint === 'function' ? doc.elementsFromPoint(x, y) : [];
  } catch {
    return [];
  }
};

const finiteRectOf = (element: Element): LayerRect | undefined => {
  try {
    const rect = element.getBoundingClientRect();
    if (
      Number.isFinite(rect.left) &&
      Number.isFinite(rect.top) &&
      Number.isFinite(rect.width) &&
      Number.isFinite(rect.height)
    ) {
      return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
    }
    return undefined;
  } catch {
    return undefined;
  }
};

const finiteViewportHeightOf = (win: MainWorldCollectorWindow): number | undefined => {
  if (typeof win.innerHeight !== 'number' || !Number.isFinite(win.innerHeight)) {
    return undefined;
  }
  const truncated = Math.trunc(win.innerHeight);
  return truncated >= 1 ? truncated : undefined;
};

/** Overlay host·프리뷰 style 등 자기 요소인지 판정한다(FR-15 — Overlay 열림 중 자기 적중 방지). */
export const isOwnCollectorElement = (element: Element): boolean =>
  element.id === OVERLAY_HOST_ID ||
  element.hasAttribute('data-cp-overlay') ||
  element.id === PREVIEW_STYLE_ID;

/** hit-test 후보 중 자기 요소를 제외한 첫 페이지 요소. */
export const firstPageElementOf = (candidates: readonly Element[]): Element | null =>
  candidates.find((element) => !isOwnCollectorElement(element)) ?? null;

const MAX_OWNER_LOOKUP_DEPTH = 32;

const nearestComponentNameOf = (element: Element): string | undefined => {
  const found = findFiber(element);
  if (found === null) {
    return undefined;
  }
  let current: FiberLike | null = found.fiber;
  for (let depth = 0; current !== null && depth < MAX_OWNER_LOOKUP_DEPTH; depth += 1) {
    const name = componentNameOf(current);
    if (name !== null) {
      return name;
    }
    current = current._debugOwner ?? current.return ?? null;
  }
  return undefined;
};

export const installMainWorldCollector = (deps: MainWorldCollectorDeps): (() => void) => {
  const resolveElement =
    deps.elementsAt !== undefined
      ? (x: number, y: number): Element | null =>
          firstPageElementOf(deps.elementsAt?.(x, y) ?? []) ??
          deps.elementAt?.(x, y) ??
          elementAtPoint(deps.doc, x, y)
      : deps.elementAt !== undefined
        ? deps.elementAt
        : (x: number, y: number): Element | null =>
            firstPageElementOf(elementsAtPoint(deps.doc, x, y)) ?? elementAtPoint(deps.doc, x, y);
  /** FR-12 — 3D 스냅샷은 마지막 Pick 좌표의 요소를 기준으로 삼는다. */
  let lastPickPoint: { readonly x: number; readonly y: number } | null = null;
  /** FR-2·FR-4 — pickId 별 확정 요소·Fiber LRU 20 저장소. */
  const pickBindings =
    deps.pickBindings ?? createLruMap<string, PickBinding>(DEFAULT_PICK_LRU_LIMIT);
  /** INT-20261206-005146 — snapshotId 별 (nodeId → Element) LRU 20 저장소. */
  const snapshotBindings =
    deps.snapshotBindings ??
    createLruMap<string, ReadonlyMap<string, Element>>(DEFAULT_PICK_LRU_LIMIT);
  /** INT-20261210-003123 — snapshotId 별 (nodeId → Fiber) LRU 20 저장소(동일 한도). */
  const snapshotFibers =
    deps.snapshotFibers ??
    createLruMap<string, ReadonlyMap<string, FiberLike>>(DEFAULT_PICK_LRU_LIMIT);

  const channel = createBridgeChannel({
    win: deps.win,
    nonce: deps.nonce,
    onMessage(type, payload) {
      const nonce = deps.nonce();
      if (nonce === null) {
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.LAYER_STACK_REQUEST) {
        const request = parseLayerStackRequest(payload);
        if (!request.ok) {
          return;
        }
        const raw =
          deps.elementsAt !== undefined
            ? deps.elementsAt(request.value.x, request.value.y)
            : elementsAtPoint(deps.doc, request.value.x, request.value.y);
        const items: LayerStackItem[] = [];
        let index = 0;
        for (const candidate of raw) {
          if (isOwnCollectorElement(candidate)) {
            continue;
          }
          if (index >= MAX_LAYER_STACK_ITEMS) {
            break;
          }
          const componentName = nearestComponentNameOf(candidate);
          items.push(componentName === undefined ? { index } : { index, componentName });
          index += 1;
        }
        postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.LAYER_STACK_RESULT, nonce, {
          requestId: request.value.requestId,
          items,
        });
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT) {
        const request = parseCapture3DSnapshot(payload);
        if (!request.ok) {
          return;
        }
        const point = request.value.targetPoint ?? lastPickPoint;
        const element = point === null ? null : resolveElement(point.x, point.y);
        const found = element === null ? null : findFiber(element);
        const fiber = found?.fiber ?? null;
        const collected = collectLayer3DSnapshotWithElements({
          doc: deps.doc,
          win: deps.win,
          fiber,
          ...(found?.fiberKey === undefined ? {} : { fiberKey: found.fiberKey }),
          mode: request.value.mode,
          ...(request.value.maxNodes === undefined ? {} : { maxNodes: request.value.maxNodes }),
          ...(request.value.maxDepth === undefined ? {} : { maxDepth: request.value.maxDepth }),
          focusElement: element,
        });

        snapshotBindings.set(collected.snapshotId, collected.elementsByNodeId);
        snapshotFibers.set(collected.snapshotId, collected.fibersByNodeId);

        const collapsedNodeIds = new Set<string>();
        for (const cluster of collected.snapshot.wrapperClusters) {
          if (cluster.expanded) {
            continue;
          }
          for (let i = 1; i < cluster.nodeIds.length; i += 1) {
            const id = cluster.nodeIds[i];
            if (id !== undefined) {
              collapsedNodeIds.add(id);
            }
          }
        }

        const targets: DomClonePlaneTarget[] = collected.snapshot.nodes.map((node) => ({
          nodeId: node.nodeId,
          element: collected.elementsByNodeId.get(node.nodeId) ?? null,
          rect: { width: node.rect.width, height: node.rect.height },
          isOffscreen: node.isOffscreen,
          collapsed: collapsedNodeIds.has(node.nodeId),
        }));

        let cloneBundle: ReturnType<typeof collectDomCloneBundle> | undefined;
        const targetOrigin = deps.win.location?.origin ?? deps.doc.location?.origin ?? '';
        if (targetOrigin.length > 0) {
          try {
            cloneBundle = collectDomCloneBundle({
              targetOrigin,
              targets,
              hasFiber: collected.hasFiber,
              ...(collected.fiberKey === undefined ? {} : { fiberKey: collected.fiberKey }),
            });
          } catch {
            // 복제 수집 오류 시 기존 스냅샷 폴백으로 무크래시 회신한다.
          }
        }

        postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT, nonce, {
          snapshot: collected.snapshot,
          snapshotId: collected.snapshotId,
          ...(cloneBundle === undefined ? {} : { cloneBundle }),
        });
        return;
      }

      // INT-20261210-003123 — 선택 노드 1건 props/computed style 온디맨드 조회.
      if (type === FEATURE_MESSAGE_TYPES.NODE_PROPS_REQUEST) {
        const request = parseNodePropsRequest(payload);
        const requestId =
          isRecord(payload) && isNonEmptyString(payload['requestId']) ? payload['requestId'] : null;
        if (request === null || requestId === null) {
          return;
        }
        const elements = snapshotBindings.get(request.snapshotId);
        const fibers = snapshotFibers.get(request.snapshotId);
        if (elements === undefined || fibers === undefined) {
          postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.NODE_PROPS_RESULT, nonce, {
            requestId,
            error: 'stale-snapshot',
          });
          return;
        }
        const element = elements.get(request.nodeId) ?? null;
        if (element === null || !element.isConnected) {
          postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.NODE_PROPS_RESULT, nonce, {
            requestId,
            error: 'node-unmounted',
          });
          return;
        }
        const result = collectNodeProps({
          nodeId: request.nodeId,
          snapshotId: request.snapshotId,
          include: request.include,
          memoizedProps: fibers.get(request.nodeId)?.memoizedProps,
          element,
          doc: deps.doc,
          visualStyleProps: VISUAL_STYLE_PROPS,
        });
        postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.NODE_PROPS_RESULT, nonce, {
          requestId,
          result,
        });
        return;
      }

      if (type !== FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST) {
        return;
      }
      const request = parseEditContextBridgeRequest(payload);
      if (!request.ok) {
        return;
      }
      const { layerIndex, snapshotNode, point } = request.value;
      const includeTarget = request.value.includeTarget === true;
      const fromLayerSelection = request.value.fromLayerSelection === true;

      let element: Element;
      if (snapshotNode !== undefined) {
        // INT-20261206-005146 — 3D snapshot-node 비좌표 바인딩 해결(좌표 재 hit-test 금지).
        const nodes = snapshotBindings.get(snapshotNode.snapshotId);
        if (nodes === undefined) {
          postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, nonce, {
            pickId: request.value.pickId,
            ok: false,
            error: 'SNAPSHOT_NODE_EVICTED',
          });
          return;
        }
        const boundElement = nodes.get(snapshotNode.nodeId);
        if (boundElement === undefined || !boundElement.isConnected) {
          postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, nonce, {
            pickId: request.value.pickId,
            ok: false,
            error: 'SNAPSHOT_NODE_UNMOUNTED',
          });
          return;
        }
        element = boundElement;
      } else if (includeTarget) {
        if (point === undefined) {
          return;
        }
        // FR-15 — 3D point 재수집은 요청 좌표로 직접 재탐색한다.
        const pickElement = resolveElement(point.x, point.y);
        if (pickElement === null) {
          return;
        }
        lastPickPoint = { x: point.x, y: point.y };
        pickBindings.set(request.value.pickId, {
          element: pickElement,
          fiber: findFiber(pickElement)?.fiber ?? null,
        });
        element = pickElement;
      } else if (layerIndex !== undefined || fromLayerSelection) {
        // FR-2·FR-3 — 바인딩 미보유(축출·이전 pickId) 시 좌표 폴백 금지, PICK_EXPIRED 반환.
        const bound = pickBindings.get(request.value.pickId);
        if (bound === undefined) {
          postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, nonce, {
            pickId: request.value.pickId,
            ok: false,
            error: 'PICK_EXPIRED',
          });
          return;
        }
        if (layerIndex !== undefined) {
          const layerElement =
            bound.fiber === null ? null : layerElementOf(bound.fiber, layerIndex);
          element = layerElement ?? bound.element;
        } else {
          if (point !== undefined) {
            lastPickPoint = { x: point.x, y: point.y };
          }
          element = bound.element;
        }
      } else {
        if (point === undefined) {
          return;
        }
        // 하위 호환 경로 — 바인딩이 있으면 좌표 재 hit-test 0회로 보존, 없으면 기존 좌표 해석 후 바인딩.
        lastPickPoint = { x: point.x, y: point.y };
        const bound = pickBindings.get(request.value.pickId);
        if (bound !== undefined) {
          element = bound.element;
        } else {
          const pickElement = resolveElement(point.x, point.y);
          if (pickElement === null) {
            return;
          }
          pickBindings.set(request.value.pickId, {
            element: pickElement,
            fiber: findFiber(pickElement)?.fiber ?? null,
          });
          element = pickElement;
        }
      }

      // ① Fiber 탐지 로직과 동일한 판정을 쓰기 위해 resolveReactTarget 결과의 경고를 확인한다.
      const { reactTarget, warnings } = resolveReactTarget(element);
      const fiberFound = !warnings.some((warning) => warning.code === 'react-fiber-not-found');
      const fiber = fiberFound ? (findFiber(element)?.fiber ?? null) : null;
      const context = collectEditContext({
        doc: deps.doc,
        win: deps.win,
        element,
        fiber,
        pickId: request.value.pickId,
        ...(deps.sheets === undefined ? {} : { sheets: deps.sheets }),
      });
      const rect = finiteRectOf(element);
      const viewportHeight = finiteViewportHeightOf(deps.win);
      const result: EditContextResult = {
        ...context,
        ...(viewportHeight === undefined ? {} : { viewportHeight }),
        ...(rect === undefined ? {} : { rect }),
        ...(layerIndex === undefined && !includeTarget && snapshotNode === undefined
          ? {}
          : { reactTarget }),
      };
      postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, nonce, result);
    },
  });

  return channel.install();
};
