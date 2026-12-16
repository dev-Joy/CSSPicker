import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import { createNonce } from '../lib/bridge/envelope';
import { findFiber } from '../lib/fiber/find-fiber';
import { isRecord } from '../lib/is-record';
import {
  installMainWorldCollector,
  isOwnCollectorElement,
  type MainWorldCollectorWindow,
  type PickBinding,
} from '../lib/main-world/install';
import { installContentFeatures, type ContentFeatures } from '../lib/messages/install-content';
import { DEFAULT_PICK_LRU_LIMIT, createLruMap } from '../lib/pick/lru-map';
import { runPick, type PickRequestPayload } from '../lib/pick/run-pick';
import type { EmbedDaemonClient } from './auth-client';
import { EMBED_FRAME_ID, EMBED_TAB_ID } from './constants';
import { createEmbedRuntime, type EmbedRuntime } from './direct-runtime';

// INT-20261215-140847 FR-2 — 같은 페이지 안에서 content 기능(Overlay Pick·미리보기)과 MAIN 수집기를 연결한다.
// 별도 MAIN world 스크립트 없이 runPick·collectEditContext 를 그대로 재사용한다.

export type EmbedSessionOptions = {
  readonly win: MainWorldCollectorWindow;
  readonly doc: Document;
  readonly client: EmbedDaemonClient;
  readonly nonce?: string;
};

export type EmbedSession = {
  readonly runtime: EmbedRuntime;
  readonly features: ContentFeatures;
  readonly client: EmbedDaemonClient;
  destroy(): void;
};

const withPanelEnvelope = (message: unknown): unknown => {
  if (!isRecord(message)) {
    return message;
  }
  return { ...message, tabId: EMBED_TAB_ID, frameId: EMBED_FRAME_ID };
};

export const createEmbedSession = (options: EmbedSessionOptions): EmbedSession => {
  const { win, doc, client } = options;
  const nonce = options.nonce ?? createNonce();
  const pickBindings = createLruMap<string, PickBinding>(DEFAULT_PICK_LRU_LIMIT);
  let features: ContentFeatures | null = null;
  const runtime = createEmbedRuntime({ client, getFeatures: () => features });

  const requestPick = (payload: PickRequestPayload): void => {
    const result = runPick(payload, {
      doc,
      isExcluded: isOwnCollectorElement,
      collectDocumentTarget: true,
      onResolved(pickId, element) {
        pickBindings.set(pickId, {
          element,
          fiber: findFiber(element)?.fiber ?? null,
        });
      },
    });
    features?.onPickResult(result);
    runtime.emitToPanel({
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: result,
      tabId: EMBED_TAB_ID,
      frameId: EMBED_FRAME_ID,
    });
  };

  features = installContentFeatures({
    win,
    doc,
    nonce,
    isTopFrame: true,
    sendRuntime: (message) => {
      runtime.emitToPanel(withPanelEnvelope(message));
      return undefined;
    },
    requestPick,
  });

  const uninstallCollector = installMainWorldCollector({
    win,
    doc,
    nonce: () => nonce,
    pickBindings,
  });

  let destroyed = false;
  return {
    runtime,
    features,
    client,
    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      features?.destroy();
      uninstallCollector();
    },
  };
};
