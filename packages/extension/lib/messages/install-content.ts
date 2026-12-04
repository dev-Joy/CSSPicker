import type { ReactTarget } from '@csspicker/shared';
import type { PickRequestPayload, PickResultPayload } from '../pick/run-pick';
import { applyForceHover, clearForceHovers, cloneHoverRules } from '../hover-pin/stylesheet-clone';
import { createOverlayHost } from '../overlay/host';
import { createHighlight } from '../overlay/highlight';
import { createPickController, type PickController } from '../overlay/controller';
import {
  createPreviewController,
  type PreviewContext,
  type PreviewController,
} from '../preview/controller';
import { createPreviewEngine, type PreviewEngine } from '../preview/engine';
import { resolveTargetElements } from '../preview/targets';
import { createBridgeChannel, type BridgeWindowWithEvents } from './bridge';
import { createContentRouter } from './content-router';
import {
  parseEditContextRequest,
  parseEditContextResult,
  parseOverlayPickMode,
  parsePreviewRemoveItem,
  parsePreviewRekey,
  parsePreviewResetTab,
  parsePreviewSet,
  parsePreviewToggleItem,
  parseSetHoverPin,
} from './schemas';
import { FEATURE_MESSAGE_TYPES } from './types';

// FR-02 — ISOLATED(content) 기능 묶음: Overlay Pick + MAIN 편집 컨텍스트 중계.
// top frame 에만 Overlay 를 만들고(Overlay·프리뷰 top frame 전용), 모든 프레임이 수신한
// EDIT_CONTEXT_RESULT 는 frameId 와 함께 SW 로 올려 SidePanel 이 정밀 포워딩할 수 있게 한다.

export type InstallContentDeps = {
  readonly win: BridgeWindowWithEvents;
  readonly doc: Document;
  readonly nonce: string;
  readonly requestPick: (payload: PickRequestPayload) => void;
  readonly sendRuntime: (message: unknown) => unknown;
  readonly isTopFrame: boolean;
};

export type ContentFeatures = {
  /** chrome.runtime.onMessage 로 받은 메시지를 ② 핸들러로 전달. 처리 여부 반환. */
  handleMessage(message: unknown): boolean;
  /** ① 브리지가 받은 PICK_RESULT 를 requestId→좌표 캐시에 연결. */
  onPickResult(payload: PickResultPayload): void;
  destroy(): void;
};

type PickCacheEntry = {
  readonly point: { readonly x: number; readonly y: number };
  reactTarget?: ReactTarget;
};

const newRequestId = (): string => {
  const source = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  return `pick-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
};

export const installContentFeatures = (deps: InstallContentDeps): ContentFeatures => {
  const router = createContentRouter();
  const unregister: Array<() => void> = [];
  const picks = new Map<string, PickCacheEntry>();

  let controller: PickController | null = null;
  let preview: PreviewController | null = null;
  let previewEngine: PreviewEngine | null = null;
  const lastContext: PreviewContext = {};
  if (deps.isTopFrame) {
    const host = createOverlayHost(deps.doc);
    const highlight = createHighlight(deps.doc, host.shadow);
    controller = createPickController({
      doc: deps.doc,
      overlay: host,
      highlight,
      onPick(point) {
        const requestId = newRequestId();
        picks.set(requestId, { point });
        deps.requestPick({ requestId, x: point.x, y: point.y });
      },
    });
    previewEngine = createPreviewEngine({ doc: deps.doc });
    preview = createPreviewController({
      doc: deps.doc,
      engine: previewEngine,
      lastContext,
    });
  }

  const channel = createBridgeChannel({
    win: deps.win,
    nonce: () => deps.nonce,
    onMessage(type, payload) {
      if (type !== FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT) {
        return;
      }
      const parsed = parseEditContextResult(payload);
      if (!parsed.ok) {
        return;
      }
      lastContext.mountTokens = parsed.value.targetKeySet;
      try {
        void Promise.resolve(
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
            payload: parsed.value,
          }),
        ).catch(() => undefined);
      } catch {
        // 확장 컨텍스트 종료 등 — 무시한다.
      }
    },
  });
  unregister.push(channel.install());

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, (payload) => {
      const parsed = parseOverlayPickMode(payload);
      if (!parsed.ok || controller === null) {
        return;
      }
      if (parsed.value.enabled) {
        controller.enable();
      } else {
        controller.disable();
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST, (payload) => {
      const parsed = parseEditContextRequest(payload);
      if (!parsed.ok) {
        return;
      }
      const cached = picks.get(parsed.value.pickId);
      if (cached === undefined) {
        return;
      }
      channel.post(FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST, {
        pickId: parsed.value.pickId,
        point: cached.point,
        ...(cached.reactTarget === undefined ? {} : { reactTarget: cached.reactTarget }),
      });
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_SET, (payload) => {
      const parsed = parsePreviewSet(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.set({
        changeId: parsed.value.changeId,
        cssRule: parsed.value.cssRule,
        targets: parsed.value.targets,
      });
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM, (payload) => {
      const parsed = parsePreviewToggleItem(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.toggle(parsed.value.changeId, parsed.value.enabled);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM, (payload) => {
      const parsed = parsePreviewRemoveItem(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.remove(parsed.value.changeId);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_RESET_TAB, (payload) => {
      const parsed = parsePreviewResetTab(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.resetTab(parsed.value.changeIds);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_REKEY, (payload) => {
      const parsed = parsePreviewRekey(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.rekey(parsed.value.fromId, parsed.value.toId);
    }),
  );

  /** FR-09 — content 는 결과를 올리기만 한다(SW 라우터가 SidePanel 로 중계). top frame 전용. */
  const reportHoverPinResult = (appliedMode: 'stylesheet-clone' | 'chrome-debugger'): void => {
    try {
      void Promise.resolve(
        deps.sendRuntime({
          type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
          payload: { appliedMode },
        }),
      ).catch(() => undefined);
    } catch {
      // 확장 컨텍스트 종료 등 — 무시한다.
    }
  };

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, (payload) => {
      const parsed = parseSetHoverPin(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      const { enabled, mode, mountTokens } = parsed.value;

      if (!enabled) {
        clearForceHovers(deps.doc);
        preview.setHoverPinRule(null);
        reportHoverPinResult(mode);
        return;
      }

      const tokens = mountTokens ?? lastContext.mountTokens ?? [];
      const elements = resolveTargetElements(deps.doc, { scope: 'instance', mountTokens: tokens });
      const target = elements[0] ?? null;
      clearForceHovers(deps.doc);
      if (target !== null) {
        applyForceHover(target, true);
      }
      const clone = cloneHoverRules(target, deps.doc);
      preview.setHoverPinRule(clone.css.length === 0 ? null : clone.css);
      reportHoverPinResult(mode);
    }),
  );

  return {
    handleMessage(message) {
      return router.dispatch(message);
    },
    onPickResult(payload) {
      if (!payload.ok) {
        return;
      }
      const cached = picks.get(payload.requestId);
      if (cached !== undefined) {
        cached.reactTarget = payload.reactTarget;
      }
    },
    destroy() {
      for (const dispose of unregister) {
        dispose();
      }
      controller?.destroy();
      previewEngine?.destroy();
      picks.clear();
    },
  };
};
