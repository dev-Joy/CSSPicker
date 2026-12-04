import { findFiber } from '../fiber/find-fiber';
import { resolveReactTarget } from '../fiber/resolve-react-target';
import { postEnvelope } from '../bridge/envelope';
import type { StyleSheetLike } from '../style/detect-style-system';
import { createBridgeChannel, type BridgeWindowWithEvents } from '../messages/bridge';
import { FEATURE_MESSAGE_TYPES } from '../messages/types';
import { parseEditContextBridgeRequest } from '../messages/schemas';
import { collectEditContext, type ColorSchemeWindow } from './edit-context';

// spec §6.4 — MAIN world 수집기 창구.
// 편집 컨텍스트 요청은 ① nonce 브리지로 수신하고, ① resolveReactTarget 을 그대로 재사용해
// Fiber 탐지 결과를 일관되게 유지한다. 결과는 같은 envelope 로 ISOLATED 에만 전달한다(데몬 직접 통신 금지).

export type MainWorldCollectorWindow = BridgeWindowWithEvents & ColorSchemeWindow;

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

  const channel = createBridgeChannel({
    win: deps.win,
    nonce: deps.nonce,
    onMessage(type, payload) {
      if (type !== FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST) {
        return;
      }
      const request = parseEditContextBridgeRequest(payload);
      if (!request.ok) {
        return;
      }
      const nonce = deps.nonce();
      if (nonce === null) {
        return;
      }
      const element = resolveElement(request.value.point.x, request.value.point.y);
      if (element === null) {
        return;
      }
      // ① Fiber 탐지 로직과 동일한 판정을 쓰기 위해 resolveReactTarget 결과의 경고를 확인한다.
      const { warnings } = resolveReactTarget(element);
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
      postEnvelope(deps.win, FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, nonce, context);
    },
  });

  return channel.install();
};
