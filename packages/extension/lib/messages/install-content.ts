import { type Layer3DSnapshot, type LayerRect, type ReactTarget } from '@csspicker/shared';
import type { LayerSelection, PickRequestPayload, PickResultPayload } from '../pick/run-pick';
import { DEFAULT_PICK_LRU_LIMIT, createLruMap } from '../pick/lru-map';
import { RUNTIME_MESSAGE_TYPES } from '../constants';
import { applyForceHover, clearForceHovers, cloneHoverRules } from '../hover-pin/stylesheet-clone';
import {
  createRecaptureScheduler,
  isDirtyByRect,
  runCaptureSequence,
  type CaptureSequenceResult,
} from '../layer-3d/capture-sequence';
import {
  DIRECT_CLONE_CHUNK_SIZE,
  DIRECT_CLONE_MESSAGE_TYPE,
  DIRECT_CLONE_PORT_NAME,
  DIRECT_CLONE_PORT_THRESHOLD_BYTES,
  PORT_TARGET_INVALIDATED,
  hasUsableCloneBundle,
  parseLayer3DWindowPortName,
  type DirectCaptureResponse,
  type PortLike,
} from '../layer-3d/direct-transport';
import { createOverlayHost, type OverlayHost } from '../overlay/host';
import { createHighlight, type Highlight } from '../overlay/highlight';
import { createPickController, type PickController } from '../overlay/controller';
import {
  DIRECT_NODE_PROPS_MESSAGE_TYPE,
  NODE_PROPS_TIMEOUT_MS,
  isDirectNodePropsErrorReason,
  type DirectNodePropsResponse,
} from '../layer-3d/node-props-transport';
import { utf8ByteLength } from '../main-world/dom-clone-snapshot';
import { fireAndForget } from './runtime';
import { clearMountStamps } from '../main-world/stamp';
import {
  createPreviewController,
  type PreviewContext,
  type PreviewController,
} from '../preview/controller';
import { PREVIEW_STYLE_SELECTOR, createPreviewEngine, type PreviewEngine } from '../preview/engine';
import { clearAllPreviewMarks, resolveTargetElements } from '../preview/targets';
import { createBridgeChannel, type BridgeWindowWithEvents } from './bridge';
import { createContentRouter } from './content-router';
import {
  parseCapture3DSnapshot,
  parseEditContextErrorResult,
  parseEditContextRequest,
  parseEditContextResult,
  parseHighlight2DNode,
  parseLayerStackResult,
  parseNodePropsRequest,
  parseNodePropsResult,
  parseOverlayPickMode,
  parsePrepareCapture,
  parsePreviewRemoveItem,
  parsePreviewClear,
  parsePreviewRekey,
  parsePreviewResetTab,
  parsePreviewSet,
  parsePreviewToggleItem,
  parseRestoreAfterCapture,
  parseSetHoverPin,
  parseSnapshot3DResult,
} from './schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type Snapshot3DResultPayload,
  type SnapshotDirtyReason,
} from './types';
import { isNonEmptyString, isRecord } from '../is-record';

// FR-02 — ISOLATED(content) 기능 묶음: Overlay Pick + MAIN 편집 컨텍스트 중계 + 3D 캡처.
// top frame 에만 Overlay·프리뷰·3D 캡처를 만들고(Overlay·프리뷰 top frame 전용), 모든 프레임이 수신한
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
  /** 확장 페이지 → top frame 직접 3D 복제·props 조회 요청 처리(미해당 시 undefined). */
  handleDirectMessage(
    message: unknown,
  ): Promise<DirectCaptureResponse | DirectNodePropsResponse> | undefined;
  /** 1MB 초과 3D 복제 번들 단회성 Port 스트림 처리. */
  handleDirectPort(port: PortLike): boolean;
  /** ① 브리지가 받은 PICK_RESULT 를 requestId→좌표 캐시에 연결. */
  onPickResult(payload: PickResultPayload): void;
  /** 진행 중인 3D 캡처 완료를 기다린다(테스트·정리용). */
  whenIdle(): Promise<void>;
  destroy(): void;
};

type PickCacheEntry = {
  readonly point: { readonly x: number; readonly y: number };
  readonly layerSelection?: LayerSelection;
  reactTarget?: ReactTarget;
};

const newRequestId = (): string => {
  const source = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  return `pick-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
};

/** FR-02 — Pick 종료/취소를 SidePanel 이 알 수 있도록 상태를 올린다(tabId 는 SW 보강). */
const sendPickState = (deps: InstallContentDeps, enabled: boolean): void => {
  // 확장 컨텍스트 종료 등 — Pick 상태 알림 실패가 기능을 막지 않는다.
  fireAndForget(() =>
    deps.sendRuntime({
      type: FEATURE_MESSAGE_TYPES.PICK_STATE,
      payload: { enabled },
    }),
  );
};

const rectOfElement = (element: Element): LayerRect => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
};

/** `:scope` 기준 slotSelector 를 문서 수준 셀렉터로 근사한다(rect dirty 재측정용). */
const resolvableSelector = (selector: string): string => {
  const trimmed = selector.trim();
  if (trimmed.startsWith(':scope > ')) {
    return trimmed.slice(':scope > '.length);
  }
  if (trimmed.startsWith(':scope ')) {
    return trimmed.slice(':scope '.length);
  }
  return trimmed;
};

const SELECTOR_QUERY_LIMIT = 64;
const DIRECT_CAPTURE_TIMEOUT_MS = 5000;
/** INT-20261209-165953 — captureVisibleTab 호출 간 최소 간격(초당 2회 한도 경합 방지). */
const VISIBLE_CAPTURE_MIN_INTERVAL_MS = 600;
/** INT-20261209-165953 — SW captureVisibleTab 무응답 시 큐를 풀기 위한 응답 대기 상한(직접 응답 5s 이내). */
const VISIBLE_CAPTURE_RESPONSE_TIMEOUT_MS = 3000;
const PORT_PAYLOAD_TTL_MS = 15_000;

export const installContentFeatures = (deps: InstallContentDeps): ContentFeatures => {
  const router = createContentRouter();
  const unregister: Array<() => void> = [];
  const picks = createLruMap<string, PickCacheEntry>(DEFAULT_PICK_LRU_LIMIT);

  let controller: PickController | null = null;
  let preview: PreviewController | null = null;
  let previewEngine: PreviewEngine | null = null;
  let overlayHost: OverlayHost | null = null;
  let highlight: Highlight | null = null;
  let lastPickPoint: { readonly x: number; readonly y: number } | null = null;
  let pendingSwSnapshots = 0;
  const directWaiters: Array<{
    readonly resolve: (response: DirectCaptureResponse) => void;
    readonly timer: unknown;
  }> = [];
  const pendingPortPayloads = new Map<string, { readonly json: string; readonly timer: unknown }>();
  /** INT-20261210-003123 — props 조회 요청별 응답 대기(3초 타임아웃). */
  const nodePropsWaiters = new Map<
    string,
    {
      readonly resolve: (response: DirectNodePropsResponse) => void;
      readonly timer: unknown;
    }
  >();
  /** INT-20261206-005147 — 별도 3D 창 수명 감지 Port(destroy 시 무효화 통지 후 종료). */
  const lifecyclePorts = new Set<PortLike>();
  let postLayerStackRequest:
    | ((requestId: string, point: { readonly x: number; readonly y: number }) => void)
    | null = null;
  const lastContext: PreviewContext = {};
  if (deps.isTopFrame) {
    const host = createOverlayHost(deps.doc);
    overlayHost = host;
    const activeHighlight = createHighlight(deps.doc, host.shadow);
    highlight = activeHighlight;
    controller = createPickController({
      doc: deps.doc,
      overlay: host,
      highlight: activeHighlight,
      onRequestLayerStack(requestId, point) {
        postLayerStackRequest?.(requestId, point);
      },
      onPick(point, selection) {
        const requestId = newRequestId();
        lastPickPoint = { x: point.x, y: point.y };
        picks.set(requestId, {
          point,
          ...(selection === undefined ? {} : { layerSelection: selection }),
        });
        sendPickState(deps, false);
        deps.requestPick({
          requestId,
          x: point.x,
          y: point.y,
          ...(selection === undefined ? {} : { layerSelection: selection }),
        });
      },
      onCancel() {
        sendPickState(deps, false);
      },
    });
    previewEngine = createPreviewEngine({ doc: deps.doc });
    preview = createPreviewController({
      doc: deps.doc,
      engine: previewEngine,
      lastContext,
    });
  }

  // --- FR-14·E-16 3D 캡처 시퀀스 상태 ---------------------------------------------
  const view = deps.doc.defaultView;
  const timers = globalThis as unknown as {
    setTimeout(callback: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
  };
  const dirtyScheduler = createRecaptureScheduler({
    schedule: (callback, ms) => timers.setTimeout(callback, ms),
    cancel: (handle) => timers.clearTimeout(handle),
  });

  let hiddenState: { readonly overlayVisibility: string; readonly previewDisplay: string } | null =
    null;
  let highlightVisibleBeforeCapture = false;
  let trackedRects: Array<{ readonly selector: string; readonly rect: LayerRect }> = [];
  let snapshotTask: Promise<void> = Promise.resolve();
  let lastVisibleCaptureAt = Number.NEGATIVE_INFINITY;
  let captureQueue: Promise<unknown> = Promise.resolve();
  let captureDestroyed = false;
  const captureTimers = new Set<{ readonly timer: unknown; readonly resolve: () => void }>();

  /** 취소 가능한 대기 타이머. destroy 시 일괄 정리(clearTimeout + resolve)된다. */
  const captureDelay = (ms: number): { readonly done: Promise<void>; cancel(): void } => {
    let entry: { readonly timer: unknown; readonly resolve: () => void } | null = null;
    const done = new Promise<void>((resolve) => {
      const current = {
        timer: timers.setTimeout(() => {
          captureTimers.delete(current);
          resolve();
        }, ms),
        resolve,
      };
      entry = current;
      captureTimers.add(current);
    });
    return {
      done,
      cancel: () => {
        if (entry !== null) {
          timers.clearTimeout(entry.timer);
          captureTimers.delete(entry);
          entry = null;
        }
      },
    };
  };

  const previewStyleElement = (): HTMLStyleElement | null =>
    deps.doc.querySelector<HTMLStyleElement>(PREVIEW_STYLE_SELECTOR);

  /** PREPARE_CAPTURE_HIDE(멱등) — 프리뷰 style·Overlay·2D 하이라이트를 숨긴다. */
  const prepareCaptureHide = (): void => {
    if (!deps.isTopFrame || hiddenState !== null) {
      return;
    }
    const style = previewStyleElement();
    hiddenState = {
      overlayVisibility: overlayHost?.element.style.visibility ?? '',
      previewDisplay: style?.style.display ?? '',
    };
    if (overlayHost !== null) {
      overlayHost.element.style.visibility = 'hidden';
    }
    if (style !== null) {
      style.style.display = 'none';
    }
    highlightVisibleBeforeCapture = highlight?.isVisible() ?? false;
    highlight?.hide();
  };

  /** RESTORE_AFTER_CAPTURE(멱등) — 캡처 전 상태로 되돌린다. */
  const restoreAfterCapture = (): void => {
    if (hiddenState === null) {
      return;
    }
    const saved = hiddenState;
    hiddenState = null;
    if (overlayHost !== null) {
      overlayHost.element.style.visibility = saved.overlayVisibility;
    }
    const style = previewStyleElement();
    if (style !== null) {
      style.style.display = saved.previewDisplay;
    }
    if (highlightVisibleBeforeCapture) {
      highlight?.restore();
    }
    highlightVisibleBeforeCapture = false;
  };

  const nextFrame = (): Promise<void> =>
    new Promise((resolve) => {
      if (view !== null && typeof view.requestAnimationFrame === 'function') {
        view.requestAnimationFrame(() => resolve());
        return;
      }
      timers.setTimeout(() => resolve(), 0);
    });

  const requestVisibleTabCapture = async (): Promise<string | null> => {
    let response: unknown;
    // 무응답이면 타임아웃으로 null(capture-failed) 처리해 캡처 큐가 영구 대기하지 않게 한다.
    const timeout = captureDelay(VISIBLE_CAPTURE_RESPONSE_TIMEOUT_MS);
    try {
      response = await Promise.race([
        Promise.resolve(deps.sendRuntime({ type: RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB })),
        timeout.done.then(() => undefined),
      ]);
    } catch {
      return null;
    } finally {
      timeout.cancel();
    }
    if (!isRecord(response)) {
      return null;
    }
    if (response['kind'] !== 'ok') {
      // INT-20261206-005147 — SW 분류 코드를 전파해 capture-sequence 가 사유를 분류한다.
      const code = response['code'];
      if (code === 'TARGET_TAB_NOT_ACTIVE' || code === 'ACTIVE_TAB_PERMISSION_EXPIRED') {
        throw new Error(code);
      }
      // INT-20261209-165953 FR-01 — 원 오류 요약을 던져 quota·unsupported 를 분류할 수 있게 한다.
      const detail = response['detail'];
      throw new Error(typeof detail === 'string' && detail.length > 0 ? detail : 'capture-failed');
    }
    const dataUrl = response['dataUrl'];
    return typeof dataUrl === 'string' && dataUrl.length > 0 ? dataUrl : null;
  };

  /**
   * INT-20261209-165953 — 캡처 시퀀스(hide → capture → restore) 전체를 직렬화하고 호출 간 최소 간격을 보장한다
   * (StrictMode·재캡처 경합). 간격 대기는 hide 이전에 수행해 오버레이가 추가로 숨겨지지 않게 한다.
   */
  const runSerializedCaptureSequence = (): Promise<CaptureSequenceResult> => {
    const run = captureQueue.then(async (): Promise<CaptureSequenceResult> => {
      const wait = lastVisibleCaptureAt + VISIBLE_CAPTURE_MIN_INTERVAL_MS - Date.now();
      if (wait > 0) {
        await captureDelay(wait).done;
      }
      if (captureDestroyed) {
        return { fallback: 'grid-pattern', error: 'capture-failed' };
      }
      try {
        return await runCaptureSequence({
          hide: prepareCaptureHide,
          requestCapture: requestVisibleTabCapture,
          restore: restoreAfterCapture,
          nextFrame,
        });
      } finally {
        lastVisibleCaptureAt = Date.now();
      }
    });
    captureQueue = run.catch(() => undefined);
    return run;
  };

  const trackSnapshotRects = (snapshot: Layer3DSnapshot): void => {
    const tracked: Array<{ readonly selector: string; readonly rect: LayerRect }> = [];
    for (const node of snapshot.nodes) {
      if (node.slotSelector === undefined || tracked.length >= SELECTOR_QUERY_LIMIT) {
        continue;
      }
      const selector = resolvableSelector(node.slotSelector);
      if (selector.length === 0) {
        continue;
      }
      try {
        const element = deps.doc.querySelector(selector);
        if (element !== null) {
          tracked.push({ selector, rect: rectOfElement(element) });
        }
      } catch {
        // 잘못된 셀렉터는 추적에서 제외한다.
      }
    }
    trackedRects = tracked;
  };

  const sendSnapshotDirty = (reason: SnapshotDirtyReason): void => {
    fireAndForget(() =>
      deps.sendRuntime({
        type: FEATURE_MESSAGE_TYPES.SNAPSHOT_DIRTY,
        payload: { reason },
      }),
    );
  };

  const trackedRectsDirty = (): boolean => {
    for (const tracked of trackedRects) {
      try {
        const element = deps.doc.querySelector(tracked.selector);
        if (element === null) {
          continue;
        }
        if (isDirtyByRect(tracked.rect, rectOfElement(element))) {
          return true;
        }
      } catch {
        continue;
      }
    }
    return false;
  };

  const scheduleDirty = (reason: SnapshotDirtyReason): void => {
    if (!deps.isTopFrame) {
      return;
    }
    // AC-09 — scroll/resize 도 편집 경로와 동일하게 rect 2px 초과 변화일 때만 dirty 로 본다.
    dirtyScheduler.request(() => {
      if (trackedRectsDirty()) {
        sendSnapshotDirty(reason);
      }
    });
  };

  /** 편집 rect ±2px 변화 감지(500ms 디바운스). */
  const scheduleRectCheck = (): void => {
    if (!deps.isTopFrame || trackedRects.length === 0) {
      return;
    }
    dirtyScheduler.request(() => {
      if (trackedRectsDirty()) {
        sendSnapshotDirty('css-edit-rect-changed');
      }
    });
  };

  const storePortPayload = (json: string): string => {
    const requestId = newRequestId();
    const timer = timers.setTimeout(() => {
      pendingPortPayloads.delete(requestId);
    }, PORT_PAYLOAD_TTL_MS);
    pendingPortPayloads.set(requestId, { json, timer });
    return requestId;
  };

  /** FR-05·E-07 — 복제 번들이 성공하면 captureVisibleTab을 호출하지 않고, 폴백 필요 시에만 실행한다. */
  const completeSnapshotResult = async (
    incoming: Snapshot3DResultPayload,
  ): Promise<Snapshot3DResultPayload> => {
    if (hasUsableCloneBundle(incoming.cloneBundle)) {
      trackSnapshotRects(incoming.snapshot);
      // MAIN world 가 보낸 원 오류 요약은 신뢰하지 않는다(INT-20261209-165953 FR-01).
      const { baseScreenshotErrorDetail: _untrusted, ...trusted } = incoming;
      return trusted;
    }
    const result = await runSerializedCaptureSequence();
    const completed: Layer3DSnapshot =
      result.dataUrl === undefined
        ? incoming.snapshot
        : { ...incoming.snapshot, baseScreenshotDataUrl: result.dataUrl };
    trackSnapshotRects(completed);
    return {
      snapshot: completed,
      ...(incoming.snapshotId === undefined ? {} : { snapshotId: incoming.snapshotId }),
      ...(incoming.cloneBundle === undefined ? {} : { cloneBundle: incoming.cloneBundle }),
      ...(result.error === undefined ? {} : { baseScreenshotError: result.error }),
      ...(result.errorDetail === undefined
        ? {}
        : { baseScreenshotErrorDetail: result.errorDetail }),
    };
  };

  /** MAIN 스냅샷 수신 → 복제 성공 시 즉시 반환 / 폴백 시 캡처 시퀀스 → 직접 응답 또는 SW 전달. */
  const finishSnapshot = (incoming: Snapshot3DResultPayload): void => {
    if (!deps.isTopFrame) {
      return;
    }
    const waiters = directWaiters.splice(0, directWaiters.length);
    const shouldSendRuntime = pendingSwSnapshots > 0 || waiters.length === 0;
    if (pendingSwSnapshots > 0) {
      pendingSwSnapshots -= 1;
    }

    snapshotTask = (async () => {
      const payload = await completeSnapshotResult(incoming);
      if (waiters.length > 0) {
        const serialized = JSON.stringify(payload);
        const byteLength = utf8ByteLength(serialized);
        for (const waiter of waiters) {
          timers.clearTimeout(waiter.timer);
          if (byteLength > DIRECT_CLONE_PORT_THRESHOLD_BYTES) {
            const requestId = storePortPayload(serialized);
            waiter.resolve({ kind: 'use-port', requestId, byteLength });
          } else {
            waiter.resolve({ kind: 'ok', result: payload });
          }
        }
      }
      if (!shouldSendRuntime) {
        return;
      }
      try {
        await Promise.resolve(
          deps.sendRuntime({ type: FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT, payload }),
        );
      } catch {
        // 확장 컨텍스트 종료 등 — 무시한다.
      }
    })();
  };

  const onScroll = (): void => scheduleDirty('scroll');
  const onResize = (): void => scheduleDirty('resize');
  if (deps.isTopFrame && view !== null) {
    view.addEventListener('scroll', onScroll, true);
    view.addEventListener('resize', onResize);
  }

  const channel = createBridgeChannel({
    win: deps.win,
    nonce: () => deps.nonce,
    onMessage(type, payload) {
      if (type === FEATURE_MESSAGE_TYPES.LAYER_STACK_RESULT) {
        const parsed = parseLayerStackResult(payload);
        if (parsed.ok && controller !== null) {
          const namesByIndex = new Map<number, string>();
          for (const item of parsed.value.items) {
            if (item.componentName !== undefined) {
              namesByIndex.set(item.index, item.componentName);
            }
          }
          controller.applyLayerStackNames(parsed.value.requestId, namesByIndex);
        }
        return;
      }
      if (type === FEATURE_MESSAGE_TYPES.NODE_PROPS_RESULT) {
        if (!isRecord(payload) || !isNonEmptyString(payload['requestId'])) {
          return;
        }
        const waiter = nodePropsWaiters.get(payload['requestId']);
        if (waiter === undefined) {
          return;
        }
        nodePropsWaiters.delete(payload['requestId']);
        timers.clearTimeout(waiter.timer);
        const result = parseNodePropsResult(payload['result']);
        if (result === null) {
          const reason = payload['error'];
          waiter.resolve({
            kind: 'error',
            ...(isDirectNodePropsErrorReason(reason) ? { reason } : {}),
          });
          return;
        }
        waiter.resolve({ kind: 'ok', result });
        return;
      }
      if (type === FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT) {
        const expectedOrigin = deps.win.location?.origin;
        const parsed = parseSnapshot3DResult(payload, expectedOrigin);
        if (parsed.ok) {
          finishSnapshot(parsed.value);
        }
        return;
      }
      if (type !== FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT) {
        return;
      }
      const parsedError = parseEditContextErrorResult(payload);
      if (parsedError.ok) {
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
            payload: parsedError.value,
          }),
        );
        return;
      }
      const parsed = parseEditContextResult(payload);
      if (!parsed.ok) {
        return;
      }
      lastContext.mountTokens = parsed.value.targetKeySet;
      fireAndForget(() =>
        deps.sendRuntime({
          type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
          payload: parsed.value,
        }),
      );
    },
  });
  postLayerStackRequest = (requestId, point) => {
    channel.post(FEATURE_MESSAGE_TYPES.LAYER_STACK_REQUEST, {
      requestId,
      x: point.x,
      y: point.y,
    });
  };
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
      if (parsed.value.snapshotNode !== undefined) {
        // INT-20261206-005146 — 3D snapshot-node 비좌표 요청은 좌표 없이 MAIN world 로 중계한다.
        channel.post(FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST, {
          pickId: parsed.value.pickId,
          snapshotNode: parsed.value.snapshotNode,
          includeTarget: true,
        });
        return;
      }
      const cached = picks.get(parsed.value.pickId);
      const point = parsed.value.point ?? cached?.point;
      if (point === undefined) {
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
            payload: { pickId: parsed.value.pickId, ok: false, error: 'PICK_EXPIRED' },
          }),
        );
        return;
      }
      const includeTarget = parsed.value.point !== undefined;
      channel.post(FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST, {
        pickId: parsed.value.pickId,
        point,
        ...(cached?.reactTarget === undefined ? {} : { reactTarget: cached.reactTarget }),
        ...(parsed.value.layerIndex === undefined ? {} : { layerIndex: parsed.value.layerIndex }),
        ...(includeTarget ? { includeTarget: true } : {}),
        ...(cached?.layerSelection === undefined ? {} : { fromLayerSelection: true }),
      });
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_SET, (payload) => {
      const parsed = parsePreviewSet(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      const result = preview.set({
        changeId: parsed.value.changeId,
        cssRule: parsed.value.cssRule,
        targets: parsed.value.targets,
      });
      // E-14 — 타깃 마킹 결과(0건 = 타깃 분리됨)를 SidePanel 로 돌려준다. top frame 전용.
      if (deps.isTopFrame) {
        fireAndForget(() =>
          deps.sendRuntime({
            type: FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT,
            payload: {
              changeId: parsed.value.changeId,
              marked: result.marked,
              detached: result.detached,
            },
          }),
        );
      }
      scheduleRectCheck();
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM, (payload) => {
      const parsed = parsePreviewToggleItem(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.toggle(parsed.value.changeId, parsed.value.enabled);
      scheduleRectCheck();
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM, (payload) => {
      const parsed = parsePreviewRemoveItem(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.remove(parsed.value.changeId);
      scheduleRectCheck();
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_RESET_TAB, (payload) => {
      const parsed = parsePreviewResetTab(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.resetTab(parsed.value.changeIds);
      scheduleRectCheck();
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_REKEY, (payload) => {
      const parsed = parsePreviewRekey(payload);
      if (!parsed.ok || preview === null) {
        return;
      }
      preview.rekey(parsed.value.fromId, parsed.value.toId);
      scheduleRectCheck();
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREVIEW_CLEAR, (payload) => {
      const parsed = parsePreviewClear(payload);
      if (!parsed.ok) {
        return;
      }
      // NFR-05 — 탭 이동 시 이전 라우트의 프리뷰 규칙·마킹·hover 강제 속성을 모두 해제한다.
      preview?.clear();
      preview?.setHoverPinRule(null);
      clearAllPreviewMarks(deps.doc);
      clearForceHovers(deps.doc);
      picks.clear();
      lastContext.mountTokens = undefined;
      lastContext.slotSelector = undefined;
    }),
  );

  /** FR-09 — content 는 결과를 올리기만 한다(SW 라우터가 SidePanel 로 중계). top frame 전용. */
  const reportHoverPinResult = (
    appliedMode: 'stylesheet-clone' | 'chrome-debugger',
    blockedCount?: number,
  ): void => {
    fireAndForget(() =>
      deps.sendRuntime({
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
        payload: {
          appliedMode,
          ...(blockedCount === undefined ? {} : { blockedCount }),
        },
      }),
    );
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
      reportHoverPinResult(mode, clone.blocked);
    }),
  );

  // --- FR-12·FR-14 3D 메시지 ------------------------------------------------------
  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT, (payload) => {
      if (!deps.isTopFrame) {
        return;
      }
      const parsed = parseCapture3DSnapshot(payload);
      if (!parsed.ok) {
        return;
      }
      // SidePanel 이 targetPoint 를 모르면 content 가 마지막 Pick 좌표로 보강한다(Subtree Focus 기준점).
      const request =
        parsed.value.targetPoint === undefined && lastPickPoint !== null
          ? { ...parsed.value, targetPoint: { x: lastPickPoint.x, y: lastPickPoint.y } }
          : parsed.value;
      pendingSwSnapshots += 1;
      channel.post(FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT, request);
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.PREPARE_CAPTURE_HIDE, (payload) => {
      if (parsePrepareCapture(payload).ok) {
        prepareCaptureHide();
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.RESTORE_AFTER_CAPTURE, (payload) => {
      if (parseRestoreAfterCapture(payload).ok) {
        restoreAfterCapture();
      }
    }),
  );

  unregister.push(
    router.register(FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE, (payload) => {
      const parsed = parseHighlight2DNode(payload);
      if (!parsed.ok || highlight === null) {
        return;
      }
      if (parsed.value.nodeId === null || parsed.value.rect === undefined) {
        highlight.hide();
        return;
      }
      highlight.show(parsed.value.rect, parsed.value.nodeId);
    }),
  );

  return {
    handleMessage(message) {
      return router.dispatch(message);
    },
    handleDirectMessage(message) {
      if (isRecord(message) && message['type'] === DIRECT_NODE_PROPS_MESSAGE_TYPE) {
        if (!deps.isTopFrame) {
          return Promise.resolve<DirectNodePropsResponse>({
            kind: 'error',
            reason: 'not-top-frame',
          });
        }
        const parsed = parseNodePropsRequest(message['payload']);
        if (parsed === null) {
          return Promise.resolve<DirectNodePropsResponse>({
            kind: 'error',
            reason: 'invalid-request',
          });
        }
        const requestId = isNonEmptyString(message['requestId'])
          ? message['requestId']
          : newRequestId();
        return new Promise<DirectNodePropsResponse>((resolve) => {
          const entry = {
            resolve,
            timer: timers.setTimeout(() => {
              nodePropsWaiters.delete(requestId);
              resolve({ kind: 'error', reason: 'timeout' });
            }, NODE_PROPS_TIMEOUT_MS),
          };
          nodePropsWaiters.set(requestId, entry);
          const posted = channel.post(FEATURE_MESSAGE_TYPES.NODE_PROPS_REQUEST, {
            requestId,
            ...parsed,
          });
          if (!posted) {
            timers.clearTimeout(entry.timer);
            nodePropsWaiters.delete(requestId);
            resolve({ kind: 'error', reason: 'unsupported' });
          }
        });
      }
      if (!isRecord(message) || message['type'] !== DIRECT_CLONE_MESSAGE_TYPE) {
        return undefined;
      }
      if (!deps.isTopFrame) {
        return Promise.resolve({ kind: 'error', reason: 'not-top-frame' });
      }
      const parsed = parseCapture3DSnapshot(message['payload']);
      if (!parsed.ok) {
        return Promise.resolve({ kind: 'error', reason: 'invalid-request' });
      }
      const request =
        parsed.value.targetPoint === undefined && lastPickPoint !== null
          ? { ...parsed.value, targetPoint: { x: lastPickPoint.x, y: lastPickPoint.y } }
          : parsed.value;
      return new Promise<DirectCaptureResponse>((resolve) => {
        const entry = {
          resolve,
          timer: timers.setTimeout(() => {
            const idx = directWaiters.indexOf(entry);
            if (idx >= 0) {
              directWaiters.splice(idx, 1);
            }
            resolve({ kind: 'error', reason: 'timeout' });
          }, DIRECT_CAPTURE_TIMEOUT_MS),
        };
        directWaiters.push(entry);
        channel.post(FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT, request);
      });
    },
    handleDirectPort(port) {
      if (parseLayer3DWindowPortName(port.name) !== null) {
        // tabId 는 content 가 알 수 없으므로 형식만 검증한다(바인딩 검증은 SW·별도 창 담당).
        if (!deps.isTopFrame) {
          return false;
        }
        lifecyclePorts.add(port);
        const onLifecycleDisconnect = (): void => {
          lifecyclePorts.delete(port);
          try {
            port.onDisconnect.removeListener(onLifecycleDisconnect);
          } catch {
            // 무시
          }
        };
        port.onDisconnect.addListener(onLifecycleDisconnect);
        return true;
      }
      if (!deps.isTopFrame || port.name !== DIRECT_CLONE_PORT_NAME) {
        return false;
      }
      const onMessage = (message: unknown): void => {
        if (!isRecord(message) || message['kind'] !== 'fetch') {
          return;
        }
        const requestId = message['requestId'];
        if (typeof requestId !== 'string' || requestId.length === 0) {
          return;
        }
        const entry = pendingPortPayloads.get(requestId);
        pendingPortPayloads.delete(requestId);
        if (entry === undefined) {
          try {
            port.postMessage({ kind: 'error', requestId, reason: 'not-found' });
            port.disconnect();
          } catch {
            // 무시
          }
          return;
        }
        timers.clearTimeout(entry.timer);
        const total = Math.max(1, Math.ceil(entry.json.length / DIRECT_CLONE_CHUNK_SIZE));
        try {
          for (let index = 0; index < total; index += 1) {
            const start = index * DIRECT_CLONE_CHUNK_SIZE;
            const data = entry.json.slice(start, start + DIRECT_CLONE_CHUNK_SIZE);
            port.postMessage({ kind: 'chunk', requestId, index, total, data });
          }
        } catch {
          // 포트 조기 종료 시 무시
        } finally {
          try {
            port.onMessage.removeListener(onMessage);
            port.disconnect();
          } catch {
            // 무시
          }
        }
      };
      port.onMessage.addListener(onMessage);
      return true;
    },
    onPickResult(payload) {
      if (!payload.ok) {
        return;
      }
      const cached = picks.get(payload.requestId);
      // F-4 — PREVIEW_CLEAR/네비게이션으로 폐기된 요청의 늦은 결과는 명시적으로 무시한다.
      if (cached === undefined) {
        return;
      }
      cached.reactTarget = payload.reactTarget;
    },
    whenIdle() {
      return snapshotTask;
    },
    destroy() {
      for (const dispose of unregister) {
        dispose();
      }
      if (view !== null) {
        view.removeEventListener('scroll', onScroll, true);
        view.removeEventListener('resize', onResize);
      }
      dirtyScheduler.cancel();
      // 캡처 간격·응답 대기 타이머를 정리하고 대기 중인 큐 작업을 풀어 준다(이후 캡처는 수행하지 않음).
      captureDestroyed = true;
      for (const entry of [...captureTimers]) {
        timers.clearTimeout(entry.timer);
        entry.resolve();
      }
      captureTimers.clear();
      restoreAfterCapture();
      for (const waiter of directWaiters.splice(0, directWaiters.length)) {
        timers.clearTimeout(waiter.timer);
        waiter.resolve({ kind: 'error', reason: 'destroyed' });
      }
      for (const entry of pendingPortPayloads.values()) {
        timers.clearTimeout(entry.timer);
      }
      pendingPortPayloads.clear();
      for (const waiter of nodePropsWaiters.values()) {
        timers.clearTimeout(waiter.timer);
        waiter.resolve({ kind: 'error', reason: 'unsupported' });
      }
      nodePropsWaiters.clear();
      // INT-20261206-005147 — 페이지 이탈 시 별도 3D 창에 무효화를 알리고 Port 를 닫는다.
      for (const port of [...lifecyclePorts]) {
        try {
          port.postMessage({ kind: PORT_TARGET_INVALIDATED });
        } catch {
          // 포트 이미 종료됨
        }
        try {
          port.disconnect();
        } catch {
          // 무시
        }
      }
      lifecyclePorts.clear();
      // NFR-04 — 프리뷰 규칙·타깃 마킹·hover 강제 속성·Overlay host 를 모두 정리한다.
      preview?.clear();
      clearAllPreviewMarks(deps.doc);
      clearMountStamps(deps.doc);
      clearForceHovers(deps.doc);
      controller?.destroy();
      previewEngine?.destroy();
      overlayHost?.destroy();
      overlayHost = null;
      highlight = null;
      trackedRects = [];
      picks.clear();
    },
  };
};
