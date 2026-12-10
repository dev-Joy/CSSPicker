import type { Layer3DViewState } from '@csspicker/shared';
import { LOCAL_MATCHES } from '../constants';
import type { StorageLike } from '../daemon-client/pairing-store';
import { isRecord } from '../is-record';
import {
  MIN_WINDOW_SIZE,
  loadWindowBounds,
  parseWindowBounds,
  restoreWindowBounds,
  saveWindowBounds,
} from '../layer-3d/window-bounds';
import type { DetachedWindowBounds } from '../layer-3d/window-bounds';
import { isExtensionPageSender, type FeatureMessageSender } from '../messages/background-router';
import { parseDetached3DWindowTarget, parseOpenDetached3DWindow } from '../messages/schemas';
import {
  FEATURE_MESSAGE_TYPES,
  type Detached3DWindowResponse,
  type Detached3DWindowStatus,
} from '../messages/types';
import {
  DETACHED_WINDOW_PAGE_PATH,
  parseDetachedWindowUrl,
  type DetachedWindowRegistry,
} from './detached-window-registry';

// INT-20261206-005147 FR-01~FR-03·FR-06·FR-07 — 별도 3D 창(popup) 수명주기 SW 핸들러(순수 DI).
// chrome.* 는 entrypoints/background.ts 가 주입한다. windows.* 는 별도 권한 없이 동작하며,
// 스냅샷·스크린샷은 절대 SW 를 거치거나 저장하지 않는다(NFR-02·NFR-04).

export const BOUNDS_SAVE_DEBOUNCE_MS = 300 as const;
const SIDEPANEL_PAGE_PATH = '/sidepanel.html';

export type WindowBoundsLike = {
  readonly id?: number;
  readonly left?: number;
  readonly top?: number;
  readonly width?: number;
  readonly height?: number;
};

export type DetachedWindowDeps = {
  readonly windows: {
    create(options: {
      readonly type: 'popup';
      readonly url: string;
      readonly focused: boolean;
      readonly left: number;
      readonly top: number;
      readonly width: number;
      readonly height: number;
    }): Promise<{ readonly id?: number; readonly tabs?: readonly { readonly id?: number }[] }>;
    update(windowId: number, options: { readonly focused: boolean }): Promise<unknown>;
    remove(windowId: number): Promise<void>;
    getLastFocused?(): Promise<WindowBoundsLike>;
    /** 생성 후 실제 배치 대조용(선택 — 없으면 검증을 생략한다, FR-05). */
    get?(windowId: number): Promise<WindowBoundsLike | undefined>;
  };
  readonly tabs: {
    get(tabId: number): Promise<{
      readonly id?: number;
      readonly windowId?: number;
      readonly active?: boolean;
      readonly url?: string;
    }>;
  };
  /** browser.storage.local — 창 bounds 4필드 전용. */
  readonly storage: StorageLike;
  readonly broadcast: (message: unknown) => Promise<void>;
  readonly getURL: (path: string) => string;
  readonly registry: DetachedWindowRegistry;
  readonly runtimeId: string;
  /** `browser.runtime.getURL('/')`. */
  readonly extensionOrigin: string;
  /** SW 기동 시 registry.recover 완료 신호(요청 처리 전 대기). */
  readonly ready?: Promise<void>;
  readonly schedule?: (callback: () => void, delayMs: number) => unknown;
  readonly cancel?: (handle: unknown) => void;
};

/** 대상 탭별 SidePanel 이 넘긴 초기 뷰 상태(메모리 전용, 창 닫힘 시 폐기). */
const initialViewStates = new WeakMap<DetachedWindowDeps, Map<number, Layer3DViewState>>();
/** 동일 대상 탭 OPEN 동시 요청 직렬화(창 1개 보장 — FR-02). */
const pendingOpens = new WeakMap<
  DetachedWindowDeps,
  Map<number, Promise<Detached3DWindowResponse>>
>();
const boundsTimers = new WeakMap<DetachedWindowDeps, unknown>();

const mapOf = <K, V>(store: WeakMap<DetachedWindowDeps, Map<K, V>>, deps: DetachedWindowDeps) => {
  const existing = store.get(deps);
  if (existing !== undefined) {
    return existing;
  }
  const created = new Map<K, V>();
  store.set(deps, created);
  return created;
};

const LOCAL_HOSTNAMES: readonly string[] = LOCAL_MATCHES.map(
  (pattern) => new URL(pattern.slice(0, -1)).hostname,
);

/** host_permissions(LOCAL_MATCHES) 범위 URL 여부. */
export const isLocalMatchUrl = (url: string | undefined): boolean => {
  if (typeof url !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' && LOCAL_HOSTNAMES.includes(parsed.hostname);
  } catch {
    return false;
  }
};

const originOf = (url: string): string | undefined => {
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
};

const broadcastStatus = async (
  deps: DetachedWindowDeps,
  tabId: number,
  status: Detached3DWindowStatus,
  extra: { readonly popupWindowId?: number; readonly targetWindowId?: number } = {},
): Promise<void> => {
  try {
    await deps.broadcast({
      type: FEATURE_MESSAGE_TYPES.DETACHED_3D_WINDOW_STATUS,
      payload: { tabId, status, ...extra },
    });
  } catch {
    // 수신 측(SidePanel·별도 창)이 없으면 무시한다.
  }
};

/**
 * OPEN·FOCUS·CLOSE·QUERY 발신 검증(NFR-03·E-09): 같은 확장의 SidePanel 또는 별도 창 페이지만 허용하고,
 * 별도 창 발신은 URL 에 바인딩된 대상 tabId 와 요청 tabId 가 같아야 한다.
 */
const isAllowedControlSender = (
  sender: FeatureMessageSender,
  tabId: number,
  deps: DetachedWindowDeps,
): boolean => {
  if (!isExtensionPageSender(sender, deps.runtimeId, deps.extensionOrigin)) {
    return false;
  }
  if (typeof sender.url !== 'string' || !sender.url.startsWith(deps.extensionOrigin)) {
    return false;
  }
  let pathname: string;
  try {
    pathname = new URL(sender.url).pathname;
  } catch {
    return false;
  }
  if (pathname === SIDEPANEL_PAGE_PATH) {
    return true;
  }
  if (pathname !== DETACHED_WINDOW_PAGE_PATH) {
    return false;
  }
  const binding = parseDetachedWindowUrl(sender.url, deps.extensionOrigin);
  return binding !== null && binding.tabId === tabId;
};

const resolveWorkArea = async (
  deps: DetachedWindowDeps,
  provided: DetachedWindowBounds | undefined,
): Promise<DetachedWindowBounds | null> => {
  if (provided !== undefined) {
    return provided;
  }
  try {
    return parseWindowBounds(await deps.windows.getLastFocused?.());
  } catch {
    return null;
  }
};

/**
 * SW 콜드 스타트 시 registry.recover 완료 전에 도착한 이벤트가 빈 레지스트리를 조회하지 않도록 대기한다.
 * recover 실패여도 이벤트 처리는 진행한다(reject 무시).
 */
const whenReady = async (deps: DetachedWindowDeps): Promise<void> => {
  await deps.ready?.catch(() => undefined);
};

const FALLBACK_WORK_AREA: DetachedWindowBounds = { left: 0, top: 0, width: 0, height: 0 };

/** 창 배치 4필드 동일 여부(불필요한 저장 방지 — FR-04·E-09). */
const sameBounds = (a: DetachedWindowBounds, b: DetachedWindowBounds): boolean =>
  a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;

const createWindow = async (
  deps: DetachedWindowDeps,
  tabId: number,
  targetWindowId: number,
  targetOrigin: string | undefined,
  workArea: DetachedWindowBounds | undefined,
): Promise<Detached3DWindowResponse> => {
  let saved: DetachedWindowBounds | null = null;
  try {
    saved = await loadWindowBounds(deps.storage);
  } catch {
    saved = null;
  }
  const area = (await resolveWorkArea(deps, workArea)) ?? FALLBACK_WORK_AREA;
  const bounds = restoreWindowBounds(saved, area);
  // FR-01/FR-03: 저장값을 클램핑 없이 그대로 채택한 경우에만 생성 후 실제 배치를 대조한다.
  const usedSaved =
    saved !== null &&
    saved.width >= MIN_WINDOW_SIZE.width &&
    saved.height >= MIN_WINDOW_SIZE.height;
  let created: Awaited<ReturnType<DetachedWindowDeps['windows']['create']>>;
  try {
    created = await deps.windows.create({
      type: 'popup',
      url: deps.getURL(`${DETACHED_WINDOW_PAGE_PATH}?tabId=${tabId}&windowId=${targetWindowId}`),
      focused: true,
      ...bounds,
    });
  } catch {
    return { kind: 'error', code: 'WINDOW_CREATE_FAILED' };
  }
  const popupWindowId = created.id;
  if (typeof popupWindowId !== 'number') {
    return { kind: 'error', code: 'WINDOW_CREATE_FAILED' };
  }
  const popupTabId = created.tabs?.[0]?.id;
  deps.registry.set({
    targetTabId: tabId,
    targetWindowId,
    popupWindowId,
    ...(typeof popupTabId === 'number' ? { popupTabId } : {}),
    ...(targetOrigin === undefined ? {} : { targetOrigin }),
  });
  await broadcastStatus(deps, tabId, 'open', { popupWindowId, targetWindowId });
  if (usedSaved && deps.windows.get !== undefined) {
    try {
      const actual = parseWindowBounds(await deps.windows.get(popupWindowId));
      if (actual !== null && !sameBounds(actual, bounds)) {
        await saveWindowBounds(deps.storage, actual);
      }
    } catch {
      // FR-05·NFR-04: 실제 배치 조회·저장 실패는 창 열기 결과에 영향을 주지 않는다.
    }
  }
  return { kind: 'ok', popupWindowId, reused: false };
};

const openWindow = async (
  deps: DetachedWindowDeps,
  tabId: number,
  workArea: DetachedWindowBounds | undefined,
  initialViewState: Layer3DViewState | undefined,
): Promise<Detached3DWindowResponse> => {
  if (deps.registry.isPopupTab(tabId)) {
    return { kind: 'error', code: 'INVALID_TAB' };
  }
  let tab: Awaited<ReturnType<DetachedWindowDeps['tabs']['get']>>;
  try {
    tab = await deps.tabs.get(tabId);
  } catch {
    return { kind: 'error', code: 'INVALID_TAB' };
  }
  if (typeof tab.windowId !== 'number' || !isLocalMatchUrl(tab.url)) {
    return { kind: 'error', code: 'INVALID_TAB' };
  }
  if (initialViewState !== undefined) {
    mapOf(initialViewStates, deps).set(tabId, initialViewState);
  }

  const existing = deps.registry.get(tabId);
  if (existing !== undefined) {
    try {
      await deps.windows.update(existing.popupWindowId, { focused: true });
      return { kind: 'ok', popupWindowId: existing.popupWindowId, reused: true };
    } catch {
      // 창이 이미 사라졌으면 항목을 지우고 새로 만든다.
      deps.registry.removeByTarget(tabId);
    }
  }
  return createWindow(deps, tabId, tab.windowId, originOf(tab.url ?? ''), workArea);
};

/** 별도 창이 마운트 시 조회하는 초기 뷰 상태(SidePanel 이 OPEN 시 전달, 1회 소비). */
const takeInitialViewState = (
  tabId: number,
  deps: DetachedWindowDeps,
): Layer3DViewState | undefined => {
  const map = mapOf(initialViewStates, deps);
  const value = map.get(tabId);
  map.delete(tabId);
  return value;
};

/** 처리 대상이 아니면 null(다른 리스너가 처리). */
export const handleDetachedWindowMessage = (
  message: unknown,
  sender: FeatureMessageSender,
  deps: DetachedWindowDeps,
): Promise<Detached3DWindowResponse> | null => {
  if (!isRecord(message)) {
    return null;
  }
  const type = message['type'];
  if (
    type !== FEATURE_MESSAGE_TYPES.OPEN_DETACHED_3D_WINDOW &&
    type !== FEATURE_MESSAGE_TYPES.FOCUS_DETACHED_3D_WINDOW &&
    type !== FEATURE_MESSAGE_TYPES.CLOSE_DETACHED_3D_WINDOW &&
    type !== FEATURE_MESSAGE_TYPES.QUERY_DETACHED_3D_WINDOW
  ) {
    return null;
  }
  const payload = message['payload'];
  const run = async (): Promise<Detached3DWindowResponse> => {
    await whenReady(deps);
    if (type === FEATURE_MESSAGE_TYPES.OPEN_DETACHED_3D_WINDOW) {
      const parsed = parseOpenDetached3DWindow(payload);
      if (!parsed.ok) {
        return { kind: 'error', code: 'INVALID_TAB' };
      }
      const { tabId } = parsed.value;
      if (!isAllowedControlSender(sender, tabId, deps)) {
        return { kind: 'error', code: 'FORBIDDEN_SENDER' };
      }
      const pending = mapOf(pendingOpens, deps);
      const inFlight = pending.get(tabId);
      if (inFlight !== undefined) {
        return inFlight;
      }
      const task = openWindow(deps, tabId, parsed.value.workArea, parsed.value.initialViewState);
      pending.set(tabId, task);
      try {
        return await task;
      } finally {
        pending.delete(tabId);
      }
    }

    const parsed = parseDetached3DWindowTarget(payload);
    if (!parsed.ok) {
      return { kind: 'error', code: 'INVALID_TAB' };
    }
    const { tabId } = parsed.value;
    if (!isAllowedControlSender(sender, tabId, deps)) {
      return { kind: 'error', code: 'FORBIDDEN_SENDER' };
    }
    const entry = deps.registry.get(tabId);

    if (type === FEATURE_MESSAGE_TYPES.QUERY_DETACHED_3D_WINDOW) {
      if (entry === undefined) {
        return { kind: 'ok', open: false };
      }
      // 별도 창 자신의 조회에만 SidePanel 이 넘긴 초기 뷰 상태를 1회 전달한다.
      const initialViewState =
        sender.tab?.id !== undefined ? takeInitialViewState(tabId, deps) : undefined;
      return {
        kind: 'ok',
        open: true,
        popupWindowId: entry.popupWindowId,
        ...(initialViewState === undefined ? {} : { initialViewState }),
      };
    }
    if (type === FEATURE_MESSAGE_TYPES.FOCUS_DETACHED_3D_WINDOW) {
      if (entry === undefined) {
        return { kind: 'error', code: 'INVALID_TAB' };
      }
      try {
        await deps.windows.update(entry.popupWindowId, { focused: true });
        return { kind: 'ok', popupWindowId: entry.popupWindowId, reused: true };
      } catch {
        deps.registry.removeByTarget(tabId);
        mapOf(initialViewStates, deps).delete(tabId);
        await broadcastStatus(deps, tabId, 'closed');
        return { kind: 'error', code: 'INVALID_TAB' };
      }
    }
    // CLOSE — 멱등. 레지스트리를 먼저 비워 windows.onRemoved 의 중복 통지를 막는다.
    mapOf(initialViewStates, deps).delete(tabId);
    if (entry !== undefined) {
      deps.registry.removeByTarget(tabId);
      try {
        await deps.windows.remove(entry.popupWindowId);
      } catch {
        // 이미 닫힌 창.
      }
    }
    await broadcastStatus(deps, tabId, 'closed');
    return { kind: 'ok', open: false };
  };
  return run();
};

/** tabs.onRemoved — 대상 탭 닫힘(E-03). popup 창은 유지하고 안내만 통지한다. */
export const onTargetTabRemoved = async (
  tabId: number,
  deps: DetachedWindowDeps,
): Promise<void> => {
  await whenReady(deps);
  const entry = deps.registry.removeByTarget(tabId);
  if (entry === undefined) {
    return;
  }
  mapOf(initialViewStates, deps).delete(tabId);
  await broadcastStatus(deps, tabId, 'target-closed', { popupWindowId: entry.popupWindowId });
};

/**
 * tabs.onUpdated — 대상 탭 네비게이션(E-04). `tabs` 권한이 없어 changeInfo.url 이 비노출일 수 있으므로
 * 'loading' 시 tabs.get 으로 url 을 확인하고, 부재·LOCAL_MATCHES 밖이면 'target-navigated' 를 통지한다.
 */
export const onTargetTabUpdated = async (
  tabId: number,
  changeInfo: { readonly status?: string; readonly url?: string },
  deps: DetachedWindowDeps,
): Promise<void> => {
  await whenReady(deps);
  const entry = deps.registry.get(tabId);
  if (entry === undefined) {
    return;
  }
  let url = changeInfo.url;
  if (url === undefined) {
    if (changeInfo.status !== 'loading') {
      return;
    }
    try {
      url = (await deps.tabs.get(tabId)).url;
    } catch {
      url = undefined;
    }
  }
  const origin = url === undefined ? undefined : originOf(url);
  const outOfScope = !isLocalMatchUrl(url);
  const originChanged =
    entry.targetOrigin !== undefined && origin !== undefined && origin !== entry.targetOrigin;
  if (outOfScope || originChanged) {
    await broadcastStatus(deps, tabId, 'target-navigated', {
      popupWindowId: entry.popupWindowId,
    });
  }
};

/** tabs.onAttached — 대상 탭이 다른 창으로 이동하면 targetWindowId 를 갱신한다(E-01). */
export const onTabAttached = async (
  tabId: number,
  attachInfo: { readonly newWindowId: number },
  deps: DetachedWindowDeps,
): Promise<void> => {
  await whenReady(deps);
  deps.registry.updateTargetWindow(tabId, attachInfo.newWindowId);
};

/** windows.onRemoved — 별도 창 닫힘 시 레지스트리 정리 + 'closed' 통지(SidePanel 복귀). */
export const onPopupWindowRemoved = async (
  windowId: number,
  deps: DetachedWindowDeps,
): Promise<void> => {
  await whenReady(deps);
  const entry = deps.registry.removeByPopupWindow(windowId);
  if (entry === undefined) {
    return;
  }
  mapOf(initialViewStates, deps).delete(entry.targetTabId);
  await broadcastStatus(deps, entry.targetTabId, 'closed', { popupWindowId: windowId });
};

/** windows.onBoundsChanged — 별도 창이면 300ms 디바운스로 bounds 4필드만 저장한다(FR-07). */
export const onPopupBoundsChanged = async (
  window: WindowBoundsLike,
  deps: DetachedWindowDeps,
): Promise<void> => {
  await whenReady(deps);
  if (typeof window.id !== 'number' || deps.registry.findByPopupWindow(window.id) === undefined) {
    return;
  }
  const bounds = parseWindowBounds(window);
  if (bounds === null) {
    return;
  }
  const schedule =
    deps.schedule ??
    ((callback: () => void, delayMs: number) =>
      (globalThis as { setTimeout: (cb: () => void, ms: number) => unknown }).setTimeout(
        callback,
        delayMs,
      ));
  const cancel =
    deps.cancel ??
    ((handle: unknown) =>
      (globalThis as { clearTimeout: (value: unknown) => void }).clearTimeout(handle));
  if (boundsTimers.has(deps)) {
    cancel(boundsTimers.get(deps));
  }
  boundsTimers.set(
    deps,
    schedule(() => {
      boundsTimers.delete(deps);
      void saveWindowBounds(deps.storage, bounds).catch(() => undefined);
    }, BOUNDS_SAVE_DEBOUNCE_MS),
  );
};
