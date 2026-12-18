import { RUNTIME_MESSAGE_TYPES } from '../constants';
import type { PreviewEmulationService } from '../debugger/preview-emulation';
import type { ForceHoverSession } from '../hover-pin/chrome-debugger';
import { fallbackReasonFromDetach } from '../hover-pin/mode';
import { parseSetHoverPin, parseSetPreviewEmulation } from './schemas';
import { swallow, type TabsSend } from './runtime';
import { FEATURE_MESSAGE_TYPES, type SetHoverPinPayload, type SetHoverPinResult } from './types';
import { isInteger, isRecord } from '../is-record';

// FR-16 — Background Service Worker 라우터(② 소유).
// ① 리스너(handleRuntimeMessage)가 먼저 등록되며, ① 메시지(DAEMON_REQUEST·PAIR·CAPTURE 등)는
// 이 라우터가 건드리지 않고 false 를 반환한다. ② 는 자체 리스너에서 sendResponse 채널을 잡지 않는다
// (전달은 fire-and-forget) — ① 응답 흐름을 방해하지 않기 위해서다.
//
// FR-09 — SET_HOVER_PIN 은 SW 가 직접 분기한다(TO_CONTENT_TYPES 포워딩 예외).
// stylesheet-clone 은 content 로 포워딩하고, chrome-debugger 는 탭당 세션을 attach 한 뒤
// 실패 시 마지막 payload 로 clone 폴백 + 결과 broadcast 를 수행한다.

export type FeatureMessageSender = {
  readonly tab?: { readonly id?: number };
  readonly frameId?: number;
  /** INT-20261206-005147 — 발신 확장 ID·문서 URL(popup 확장 페이지 판정용). */
  readonly id?: string;
  readonly url?: string;
};

/**
 * INT-20261206-005147 FR-08·E-08 — 확장 페이지 발신 판정. SidePanel 은 sender.tab 이 없고,
 * sender.tab 이 있는 확장 페이지는 sender.url 이 확장 origin 이다.
 */
export const isExtensionPageSender = (
  sender: FeatureMessageSender,
  runtimeId: string,
  extensionOrigin: string,
): boolean =>
  sender.id === runtimeId &&
  (sender.tab?.id === undefined ||
    (extensionOrigin.length > 0 && sender.url?.startsWith(extensionOrigin) === true));

export type FeatureRouterDeps = {
  readonly tabs: TabsSend;
  readonly broadcast: (message: unknown) => Promise<void> | void;
  /** 탭 종료·debugger 해제 시 정리 훅(이후 배치의 hover-pin 상태 등). */
  readonly clearTabState?: (tabId: number) => void;
  /** chrome.debugger 세션(미지정 시 chrome-debugger 모드는 clone 폴백). */
  readonly hover?: ForceHoverSession;
  /** INT-20261210-222227 — 미리보기 배경·뷰포트 에뮬레이션 서비스(미지정 시 attach-failed 통지). */
  readonly previewEmulation?: PreviewEmulationService;
  /** INT-20261206-005147 — 지정 시 isExtensionPageSender 로 확장 페이지 발신을 판정한다. */
  readonly runtimeId?: string;
  readonly extensionOrigin?: string;
};

export type FeatureRouter = {
  /** 처리했으면 true, ① 소유·미지원이면 false. */
  handle(message: unknown, sender: FeatureMessageSender): boolean;
  onTabRemoved(tabId: number): void;
  /** NFR-05 — 탭 네비게이션 시 hover(debugger)·탭 상태를 정리한다. */
  onTabNavigated(tabId: number): void;
  onDebuggerDetach(tabId: number | undefined, reason?: string): void;
  dispose(): void;
};

/** ① 소유 — ② 라우터가 절대 가로채지 않는다(① 리스너 우선). */
const CORE_OWNED_TYPES: readonly string[] = [
  RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST,
  RUNTIME_MESSAGE_TYPES.BRIDGE_SESSION,
  RUNTIME_MESSAGE_TYPES.PAIR_TOKEN,
  RUNTIME_MESSAGE_TYPES.PAIRING_UPDATED,
  RUNTIME_MESSAGE_TYPES.TAB_REMOVED,
];

/** SidePanel → content 로 내려보내는 ② 명령. SET_HOVER_PIN 은 SW 가 직접 분기하므로 제외. */
const TO_CONTENT_TYPES: readonly string[] = [
  FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE,
  FEATURE_MESSAGE_TYPES.PREVIEW_SET,
  FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM,
  FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM,
  FEATURE_MESSAGE_TYPES.PREVIEW_RESET_TAB,
  FEATURE_MESSAGE_TYPES.PREVIEW_REKEY,
  FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET,
  FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
  FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET,
  FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_CLEAR,
  FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE,
  FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_SET,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_UNDO,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_REDO,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_REVERT_ITEM,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_CLEAR_HISTORY,
];

/** content → SidePanel 로 중계하는 ② 결과(요청성 메시지는 제외). */
const TO_SIDEPANEL_TYPES: readonly string[] = [
  FEATURE_MESSAGE_TYPES.PICK_STATE,
  FEATURE_MESSAGE_TYPES.TAB_NAVIGATED,
  FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
  FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT,
  FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
  FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_RESULT,
  FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_STATE,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_COMMITTED,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED,
];

/** content 가 tabId 를 모르므로 SW 가 sender.tab.id 를 payload 에 보강하는 결과 타입(§6.4). */
const TAB_ID_ENRICHED_TYPES: readonly string[] = [
  FEATURE_MESSAGE_TYPES.PICK_STATE,
  FEATURE_MESSAGE_TYPES.TAB_NAVIGATED,
  FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT,
  FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
  FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_RESULT,
  FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_STATE,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_COMMITTED,
  FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED,
];

const isListed = (list: readonly string[], type: string): boolean => list.includes(type);

/** content 발신 PICK_STATE 의 reason(SW 전용)을 중계 payload 에서 제거한다. */
const stripPickStateReason = (payload: unknown): unknown => {
  if (!isRecord(payload) || payload['reason'] === undefined) {
    return payload;
  }
  const { reason: _removed, ...rest } = payload;
  return rest;
};

/** payload 내부 tabId(SidePanel→content payload 규약) 또는 최상위 tabId(PICK_REQUEST ① 메시지). */
const tabIdOf = (record: Record<string, unknown>, payload: unknown): number | null => {
  if (isInteger(record['tabId'])) {
    return record['tabId'];
  }
  if (isRecord(payload) && isInteger(payload['tabId'])) {
    return payload['tabId'];
  }
  return null;
};

/**
 * SidePanel → SW → content 포워딩은 top frame(frameId 0)을 기본값으로 한다.
 * Overlay·프리뷰는 top frame 전용이고, content 는 allFrames 로 로드되기 때문이다.
 */
const frameIdOf = (record: Record<string, unknown>): number =>
  isInteger(record['frameId']) ? record['frameId'] : 0;

/** chrome.debugger 의 hover 고정 대상 셀렉터(첫 마운트 토큰). */
const forceHoverSelectorOf = (mountTokens: readonly string[] | undefined): string | null => {
  const token = mountTokens?.find((value) => value.length > 0);
  return token === undefined ? null : `[data-cp-mount~="${token}"]`;
};

export const createFeatureRouter = (deps: FeatureRouterDeps): FeatureRouter => {
  /** 탭별 마지막 SET_HOVER_PIN payload — debugger 실패·detach 폴백 재포워딩용. */
  const hoverRequests = new Map<number, SetHoverPinPayload>();

  const forwardHover = (payload: SetHoverPinPayload): void => {
    swallow(
      deps.tabs.sendMessage(
        payload.tabId,
        { type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, payload },
        { frameId: 0 },
      ),
    );
  };

  const broadcastHoverResult = (tabId: number, result: SetHoverPinResult): void => {
    swallow(
      Promise.resolve(
        deps.broadcast({
          type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
          payload: { ...result, tabId },
          tabId,
          frameId: 0,
        }),
      ),
    );
  };

  /**
   * §6.4 — content 가 없는 탭(확장 재로드 후 기존 탭)에는 Pick 시작 명령이 전달되지 못하므로
   * SidePanel 이 낙관적 활성 상태를 되돌릴 수 있도록 실패를 알린다. 끄기·다른 타입 실패는 무발신.
   */
  const reportPickUnavailable = (tabId: number, type: string, payload: unknown): void => {
    if (!isRecord(payload) || payload['enabled'] !== true) {
      return;
    }
    if (type === FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE) {
      swallow(
        Promise.resolve(
          deps.broadcast({
            type: FEATURE_MESSAGE_TYPES.PICK_STATE,
            payload: { tabId, enabled: false, reason: 'content-unavailable' },
            tabId,
            frameId: 0,
          }),
        ),
      );
      return;
    }
    if (type === FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_SET) {
      swallow(
        Promise.resolve(
          deps.broadcast({
            type: FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_STATE,
            payload: { tabId, enabled: false, reason: 'content-unavailable' },
            tabId,
            frameId: 0,
          }),
        ),
      );
    }
  };

  const fallbackToClone = (tabId: number, reason: SetHoverPinResult['fallbackReason']): void => {
    const stored = hoverRequests.get(tabId);
    const clonePayload: SetHoverPinPayload = {
      tabId,
      enabled: true,
      mode: 'stylesheet-clone',
      ...(stored?.mountTokens === undefined ? {} : { mountTokens: stored.mountTokens }),
    };
    hoverRequests.set(tabId, clonePayload);
    forwardHover(clonePayload);
    if (reason !== undefined) {
      broadcastHoverResult(tabId, { appliedMode: 'stylesheet-clone', fallbackReason: reason });
    }
  };

  const releaseHover = (payload: SetHoverPinPayload): void => {
    const { tabId } = payload;
    const stored = hoverRequests.get(tabId);
    hoverRequests.delete(tabId);
    void deps.hover?.release(tabId);
    // content 측 clone 규칙·강제 속성 정리(disable 포워딩).
    forwardHover({
      ...payload,
      ...(payload.mountTokens === undefined && stored?.mountTokens !== undefined
        ? { mountTokens: stored.mountTokens }
        : {}),
    });
  };

  const handleHoverPin = (payload: SetHoverPinPayload): void => {
    const { tabId, enabled, mode } = payload;
    if (!enabled) {
      releaseHover(payload);
      return;
    }

    hoverRequests.set(tabId, payload);
    if (mode === 'stylesheet-clone') {
      // 이전 chrome-debugger 세션이 남아 있으면 정리하고 clone 규칙만 유지한다.
      void deps.hover?.release(tabId);
      forwardHover(payload);
      return;
    }

    const selector = forceHoverSelectorOf(payload.mountTokens);
    if (deps.hover === undefined) {
      fallbackToClone(tabId, 'unavailable');
      return;
    }
    if (selector === null) {
      fallbackToClone(tabId, 'selector-not-found');
      return;
    }

    void deps.hover.attach(tabId, selector).then(
      (result) => {
        if (result.ok) {
          broadcastHoverResult(tabId, { appliedMode: 'chrome-debugger' });
          return;
        }
        fallbackToClone(tabId, result.reason);
      },
      () => fallbackToClone(tabId, 'attach-failed'),
    );
  };

  const isFromExtensionPage = (sender: FeatureMessageSender): boolean =>
    deps.runtimeId === undefined
      ? sender.tab?.id === undefined
      : isExtensionPageSender(sender, deps.runtimeId, deps.extensionOrigin ?? '');

  /**
   * SidePanel(sender.tab 부재) 발신만 탭 대상 명령을 허용한다.
   * sender.tab 이 있는 확장 페이지 발신은 거부한다.
   */
  const isTabAllowedForSender = (sender: FeatureMessageSender, _tabId: number): boolean => {
    return sender.tab?.id === undefined;
  };

  const router: FeatureRouter = {
    handle(message, sender) {
      if (!isRecord(message) || typeof message['type'] !== 'string') {
        return false;
      }
      const type = message['type'];
      if (isListed(CORE_OWNED_TYPES, type)) {
        return false;
      }

      // SidePanel(확장 페이지) → content.
      if (isFromExtensionPage(sender)) {
        const payload = message['payload'];
        if (type === FEATURE_MESSAGE_TYPES.SET_HOVER_PIN) {
          const parsed = parseSetHoverPin(payload);
          if (!parsed.ok || !isTabAllowedForSender(sender, parsed.value.tabId)) {
            return false;
          }
          handleHoverPin(parsed.value);
          return true;
        }
        if (type === FEATURE_MESSAGE_TYPES.SET_PREVIEW_EMULATION) {
          const parsed = parseSetPreviewEmulation(payload);
          if (!parsed.ok || !isTabAllowedForSender(sender, parsed.value.tabId)) {
            return false;
          }
          const service = deps.previewEmulation;
          if (service === undefined) {
            swallow(
              Promise.resolve(
                deps.broadcast({
                  type: FEATURE_MESSAGE_TYPES.PREVIEW_EMULATION_RESULT,
                  payload: {
                    tabId: parsed.value.tabId,
                    colorScheme: null,
                    viewport: 'desktop',
                    error: 'attach-failed',
                  },
                  tabId: parsed.value.tabId,
                  frameId: 0,
                }),
              ),
            );
            return true;
          }
          void service.apply(parsed.value.tabId, {
            colorScheme: parsed.value.colorScheme,
            viewport: parsed.value.viewport,
          });
          return true;
        }
        if (type !== RUNTIME_MESSAGE_TYPES.PICK_REQUEST && !isListed(TO_CONTENT_TYPES, type)) {
          return false;
        }
        const tabId = tabIdOf(message, payload);
        if (tabId === null || !isTabAllowedForSender(sender, tabId)) {
          return false;
        }
        swallow(
          deps.tabs.sendMessage(tabId, { type, payload }, { frameId: frameIdOf(message) }).then(
            () => undefined,
            () => reportPickUnavailable(tabId, type, payload),
          ),
        );
        return true;
      }

      // content → SidePanel. sender.tab/frameId 를 보존해 정밀 포워딩한다.
      if (sender.tab?.id === undefined) {
        return false;
      }
      if (type !== RUNTIME_MESSAGE_TYPES.PICK_RESULT && !isListed(TO_SIDEPANEL_TYPES, type)) {
        return false;
      }
      // TAB_ID_ENRICHED_TYPES(PICK_STATE·PREVIEW_SET_RESULT 등)는 content 가 tabId 를 모르므로 SW 가 sender.tab.id 를 보강한다(§6.4).
      const forwardedPayload =
        isListed(TAB_ID_ENRICHED_TYPES, type) && isRecord(message['payload'])
          ? { ...message['payload'], tabId: sender.tab.id }
          : message['payload'];
      // PICK_STATE·DOM_MOVE_MODE_STATE 의 reason 은 SW 실패 보고 전용이므로 content 발신 값은 중계 시 제거한다(스푸핑 차단).
      const relayPayload =
        type === FEATURE_MESSAGE_TYPES.PICK_STATE ||
        type === FEATURE_MESSAGE_TYPES.DOM_MOVE_MODE_STATE
          ? stripPickStateReason(forwardedPayload)
          : forwardedPayload;
      swallow(
        Promise.resolve(
          deps.broadcast({
            type,
            payload: relayPayload,
            tabId: sender.tab.id,
            frameId: sender.frameId ?? 0,
          }),
        ),
      );
      return true;
    },
    onTabRemoved(tabId) {
      hoverRequests.delete(tabId);
      void deps.hover?.release(tabId);
      deps.previewEmulation?.onTabRemoved(tabId);
      deps.clearTabState?.(tabId);
    },
    onTabNavigated(tabId) {
      // NFR-05 — 네비게이션 시 이전 라우트 프리뷰·debugger 세션·탭 상태를 예외 없이 정리한다.
      hoverRequests.delete(tabId);
      const payload = { tabId };
      swallow(
        deps.tabs.sendMessage(
          tabId,
          { type: FEATURE_MESSAGE_TYPES.PREVIEW_CLEAR, payload },
          { frameId: 0 },
        ),
      );
      // FR-03-3 — 탭 네비게이션 시 DOM이 교체되므로 에이전트 프리뷰도 함께 정리한다.
      swallow(
        deps.tabs.sendMessage(
          tabId,
          { type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_CLEAR, payload },
          { frameId: 0 },
        ),
      );
      swallow(
        Promise.resolve(
          deps.broadcast({
            type: FEATURE_MESSAGE_TYPES.TAB_NAVIGATED,
            payload,
            tabId,
            frameId: 0,
          }),
        ),
      );
      void deps.hover?.release(tabId);
      void deps.previewEmulation?.onTabNavigated(tabId);
      deps.clearTabState?.(tabId);
    },
    onDebuggerDetach(tabId, reason) {
      if (tabId === undefined) {
        return;
      }
      const stored = hoverRequests.get(tabId);
      if (stored !== undefined && stored.enabled && stored.mode === 'chrome-debugger') {
        fallbackToClone(tabId, fallbackReasonFromDetach(reason ?? 'target_closed'));
      } else {
        hoverRequests.delete(tabId);
      }
      deps.clearTabState?.(tabId);
    },
    dispose() {
      hoverRequests.clear();
    },
  };
  return router;
};

/**
 * chrome.runtime.onMessage 리스너 어댑터. 항상 false 를 반환해 sendResponse 채널을 잡지 않는다
 * (① 리스너가 응답을 소유하는 메시지를 방해하지 않기 위함).
 */
export const createFeatureListener = (
  router: FeatureRouter,
  runtimeId?: string,
): ((message: unknown, sender: FeatureMessageSender) => boolean) => {
  return (message, sender) => {
    // NFR-03·E-09 — 외부 확장 발신은 즉시 거부한다.
    if (runtimeId !== undefined && sender.id !== runtimeId) {
      return false;
    }
    router.handle(message, sender);
    return false;
  };
};

/** chrome.tabs.onRemoved → ② 탭 상태 정리. */
export const onTabRemoved = (tabId: number, router: FeatureRouter): void => {
  router.onTabRemoved(tabId);
};

export type TabUpdatedInfo = {
  readonly status?: string;
  readonly url?: string;
};

/** chrome.tabs.onUpdated — status 'loading' 또는 url 변경(문서 이동) 시 네비게이션 정리를 트리거한다. */
export const onTabUpdated = (
  tabId: number,
  changeInfo: TabUpdatedInfo,
  router: FeatureRouter,
): void => {
  if (changeInfo.status === 'loading' || changeInfo.url !== undefined) {
    router.onTabNavigated(tabId);
  }
};

/** chrome.debugger.onDetach → ② 폴백 정리. */
export const onDebuggerDetach = (
  tabId: number | undefined,
  reason: string | undefined,
  router: FeatureRouter,
): void => {
  router.onDebuggerDetach(tabId, reason);
};
