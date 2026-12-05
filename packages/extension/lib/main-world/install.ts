import { findFiber } from '../fiber/find-fiber';
import { resolveReactTarget } from '../fiber/resolve-react-target';
import { postEnvelope } from '../bridge/envelope';
import type { StyleSheetLike } from '../style/detect-style-system';
import type { FiberLike } from '../fiber/find-fiber';
import { createBridgeChannel, type BridgeWindowWithEvents } from '../messages/bridge';
import { FEATURE_MESSAGE_TYPES } from '../messages/types';
import { parseCapture3DSnapshot, parseEditContextBridgeRequest } from '../messages/schemas';
import { collectEditContext, type ColorSchemeWindow } from './edit-context';
import { layerElementOf } from './layer-target';
import { collectLayer3DSnapshot } from './snapshot-3d';

// spec §6.4 — MAIN world 수집기 창구.
// 편집 컨텍스트 요청은 ① nonce 브리지로 수신하고, ① resolveReactTarget 을 그대로 재사용해
// Fiber 탐지 결과를 일관되게 유지한다. 결과는 같은 envelope 로 ISOLATED 에만 전달한다(데몬 직접 통신 금지).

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
  readonly sheets?: Iterable<StyleSheetLike>;
};

const elementAtPoint = (doc: Document, x: number, y: number): Element | null => {
  try {
    return doc.elementFromPoint(x, y);
  } catch {
    return null;
  }
};

export const installMainWorldCollector = (deps: MainWorldCollectorDeps): (() => void) => {
  const resolveElement = deps.elementAt ?? ((x, y) => elementAtPoint(deps.doc, x, y));
  /** FR-12 — 3D 스냅샷은 마지막 Pick 좌표의 요소를 기준으로 삼는다. */
  let lastPickPoint: { readonly x: number; readonly y: number } | null = null;
  /** FR-03 — Breadcrumb 층 재선택은 최초 Pick Fiber 의 owner 체인을 기준으로 한다. */
  let pickFiber: FiberLike | null = null;

  const channel = createBridgeChannel({
    win: deps.win,
    nonce: deps.nonce,
    onMessage(type, payload) {
      const nonce = deps.nonce();
      if (nonce === null) {
        return;
      }

      if (type === FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT) {
        const request = parseCapture3DSnapshot(payload);
        if (!request.ok) {
          return;
        }
        const point = request.value.targetPoint ?? lastPickPoint;
        const element = point === null ? null : resolveElement(point.x, point.y);
        const fiber = element === null ? null : (findFiber(element)?.fiber ?? null);
        const snapshot = collectLayer3DSnapshot({
          doc: deps.doc,
          win: deps.win,
          fiber,
          mode: request.value.mode,
          ...(request.value.maxNodes === undefined ? {} : { maxNodes: request.value.maxNodes }),
          ...(request.value.maxDepth === undefined ? {} : { maxDepth: request.value.maxDepth }),
          focusElement: element,
        });
        postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT, nonce, { snapshot });
        return;
      }

      if (type !== FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST) {
        return;
      }
      const request = parseEditContextBridgeRequest(payload);
      if (!request.ok) {
        return;
      }
      const { layerIndex } = request.value;
      const includeTarget = request.value.includeTarget === true;
      const pickElement = resolveElement(request.value.point.x, request.value.point.y);
      if (pickElement === null) {
        return;
      }
      if (layerIndex === undefined) {
        lastPickPoint = { x: request.value.point.x, y: request.value.point.y };
        pickFiber = findFiber(pickElement)?.fiber ?? null;
      }
      // FR-03 — layerIndex 가 있으면 최초 Pick Fiber 의 owner 체인에서 그 층의 호스트 요소를 재선택한다.
      const layerElement =
        layerIndex === undefined || pickFiber === null
          ? null
          : layerElementOf(pickFiber, layerIndex);
      const element = layerElement ?? pickElement;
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
      const result =
        layerIndex === undefined && !includeTarget ? context : { ...context, reactTarget: reactTarget };
      postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, nonce, result);
    },
  });

  return channel.install();
};
