import { findFiber } from '../fiber/find-fiber';
import { componentNameOf, resolveReactTarget } from '../fiber/resolve-react-target';
import { postEnvelope } from '../bridge/envelope';
import type { StyleSheetLike } from '../style/detect-style-system';
import type { FiberLike } from '../fiber/find-fiber';
import {
  MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH,
  PREVIEW_STYLE_ID,
  type LayerRect,
  type ReactTarget,
  type SourceLocation,
} from '@csspicker/shared';
import { createBridgeChannel, type BridgeWindowWithEvents } from '../messages/bridge';
import {
  FEATURE_MESSAGE_TYPES,
  type DomMoveResolveResultPayload,
  type EditContextResult,
  type LayerStackItem,
} from '../messages/types';
import {
  MAX_LAYER_STACK_ITEMS,
  parseDomMoveResolveRequest,
  parseEditContextBridgeRequest,
  parseLayerStackRequest,
} from '../messages/schemas';
import { OVERLAY_HOST_ID } from '../overlay/host';
import { collectDocumentTarget } from '../document-target/collect-document-target';
import { layoutEntriesOf } from '../layout/resolve-layout';
import { withoutPreview } from '../preview/inline-style';
import { revertTextPreview } from '../preview/text-preview';
import { DEFAULT_PICK_LRU_LIMIT, createLruMap, type LruMap } from '../pick/lru-map';
import { rememberPickedElement } from '../pick/picked-element';
import {
  collectAuthoredDeclarations,
  collectEditContext,
  type ColorSchemeWindow,
} from './edit-context';
import { layerElementOf } from './layer-target';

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
const MAX_LIST_KEY_WALK_DEPTH = 4;
const SAFE_MOVE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const extractListKeyHint = (element: Element | null): string | undefined => {
  if (element === null) {
    return undefined;
  }
  const found = findFiber(element);
  if (found === null) {
    return undefined;
  }
  let current: FiberLike | null = found.fiber;
  for (let depth = 0; current !== null && depth <= MAX_LIST_KEY_WALK_DEPTH; depth += 1) {
    const key = current.key;
    if (key !== null && key !== undefined) {
      const normalized = String(key).slice(0, MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH);
      if (normalized.length > 0) {
        return normalized;
      }
    }
    current = current.return ?? null;
  }
  return undefined;
};

const resolveDomMoveElement = (
  element: Element | null,
): { readonly source: SourceLocation | null; readonly reactTarget?: ReactTarget } => {
  if (element === null) {
    return { source: null };
  }
  const { reactTarget, warnings } = resolveReactTarget(element);
  const fiberFound = !warnings.some((warning) => warning.code === 'react-fiber-not-found');
  if (!fiberFound) {
    return { source: null };
  }
  return { source: reactTarget.location, reactTarget };
};

const queryByMoveAttr = (doc: Document, attr: string, moveId: string): Element | null => {
  if (!SAFE_MOVE_ID_PATTERN.test(moveId)) {
    return null;
  }
  try {
    return doc.querySelector(`[${attr}="${moveId}"]`);
  } catch {
    return null;
  }
};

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
  /** FR-2·FR-4 — pickId 별 확정 요소·Fiber LRU 20 저장소. */
  const pickBindings =
    deps.pickBindings ?? createLruMap<string, PickBinding>(DEFAULT_PICK_LRU_LIMIT);

  /** 부모를 고칠 위치를 만들 수 없으면 undefined. */
  const parentContextOf = (
    element: Element,
    variables: EditContextResult['cssVariables'],
  ): EditContextResult['parent'] => {
    const parent = element.parentElement;
    if (parent === null || parent === deps.doc.body || parent === deps.doc.documentElement) {
      return undefined;
    }
    const { reactTarget } = resolveReactTarget(parent);
    const documentTarget =
      reactTarget.fiberKey === 'unknown' ? collectDocumentTarget(parent, deps.doc) : undefined;
    if (reactTarget.fiberKey === 'unknown' && documentTarget === undefined) {
      return undefined;
    }
    return {
      reactTarget,
      ...(documentTarget === undefined ? {} : { documentTarget }),
      authored: collectAuthoredDeclarations({
        doc: deps.doc,
        element: parent,
        ...(deps.sheets === undefined ? {} : { sheets: deps.sheets }),
        variables,
      }),
      computed: layoutEntriesOf(parent),
    };
  };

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

      if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_RESOLVE_REQUEST) {
        const request = parseDomMoveResolveRequest(payload);
        if (!request.ok) {
          return;
        }
        const { moveId } = request.value;
        const movedEl = queryByMoveAttr(deps.doc, 'data-cp-move-src', moveId);
        const refEl = queryByMoveAttr(deps.doc, 'data-cp-move-ref', moveId);
        const moved = resolveDomMoveElement(movedEl);
        const ref = resolveDomMoveElement(refEl);
        const listKeyHint = extractListKeyHint(movedEl) ?? extractListKeyHint(refEl);
        const result: DomMoveResolveResultPayload = {
          moveId,
          movedElementSource: moved.source,
          referenceElementSource: ref.source,
          ...(moved.reactTarget === undefined ? {} : { movedReactTarget: moved.reactTarget }),
          ...(ref.reactTarget === undefined ? {} : { referenceReactTarget: ref.reactTarget }),
          ...(listKeyHint === undefined ? {} : { listKeyHint }),
        };
        postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.DOM_MOVE_RESOLVE_RESULT, nonce, result);
        return;
      }

      if (type !== FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST) {
        return;
      }
      const request = parseEditContextBridgeRequest(payload);
      if (!request.ok) {
        return;
      }
      const { layerIndex, point } = request.value;
      const fromLayerSelection = request.value.fromLayerSelection === true;

      let element: Element;
      if (layerIndex !== undefined || fromLayerSelection) {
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
          element = bound.element;
        }
      } else {
        if (point === undefined) {
          return;
        }
        // 하위 호환 경로 — 바인딩이 있으면 좌표 재 hit-test 0회로 보존, 없으면 기존 좌표 해석 후 바인딩.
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
      revertTextPreview(deps.doc, 'original');
      const { reactTarget, warnings } = resolveReactTarget(element);
      rememberPickedElement(deps.doc, {
        pickId: request.value.pickId,
        element,
        ...(layerIndex === undefined ? {} : { location: reactTarget.location }),
      });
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
      // 다른 형제가 부모에 걸어 둔 미리보기는 그 항목을 지우면 사라지므로 처음 값이 아니다.
      const parent = withoutPreview(element.parentElement ?? element, () =>
        parentContextOf(element, context.cssVariables),
      );
      const result: EditContextResult = {
        ...context,
        // `authored` 는 화면에 보이는 값 그대로 두고, 처음 배치는 다른 항목의 미리보기를 걷고 따로 읽는다.
        computed: withoutPreview(element, () => layoutEntriesOf(element)),
        ...(viewportHeight === undefined ? {} : { viewportHeight }),
        ...(rect === undefined ? {} : { rect }),
        ...(layerIndex === undefined ? {} : { reactTarget }),
        ...(parent === undefined ? {} : { parent }),
      };
      postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, nonce, result);
    },
  });

  return channel.install();
};
