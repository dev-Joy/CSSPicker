import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../testing/memory-storage';
import { DETACHED_3D_WINDOW_BOUNDS_KEY } from '../layer-3d/window-bounds';
import { DEFAULT_3D_VIEW_STATE } from '../layer-3d/view-state';
import { FEATURE_MESSAGE_TYPES } from '../messages/types';
import { createDetachedWindowRegistry } from './detached-window-registry';
import {
  BOUNDS_SAVE_DEBOUNCE_MS,
  handleDetachedWindowMessage,
  isLocalMatchUrl,
  onPopupBoundsChanged,
  onPopupWindowRemoved,
  onTabAttached,
  onTargetTabRemoved,
  onTargetTabUpdated,
  type DetachedWindowDeps,
  type WindowBoundsLike,
} from './detached-window';

const RUNTIME_ID = 'ext-id';
const ORIGIN = 'chrome-extension://ext-id/';
const SIDEPANEL = { id: RUNTIME_ID, url: 'chrome-extension://ext-id/sidepanel.html' };
const popupSender = (tabId: number) => ({
  id: RUNTIME_ID,
  tab: { id: 900 },
  url: `chrome-extension://ext-id/layer-3d-window.html?tabId=${tabId}&windowId=1`,
});

type CreateOptions = Parameters<DetachedWindowDeps['windows']['create']>[0];

const createDeps = (overrides: Partial<DetachedWindowDeps> = {}) => {
  const { storage, data } = createMemoryStorage();
  let nextWindowId = 500;
  let lastCreate: CreateOptions | undefined;
  const windows = {
    create: vi.fn(async (options: CreateOptions) => {
      lastCreate = options;
      nextWindowId += 1;
      return { id: nextWindowId, tabs: [{ id: nextWindowId * 10 }] };
    }),
    update: vi.fn(async () => undefined),
    remove: vi.fn(async () => undefined),
    getLastFocused: vi.fn(async () => ({ left: 0, top: 0, width: 1920, height: 1080 })),
    // 기본값은 "브라우저가 요청한 배치를 그대로 따랐다" — 불필요 저장이 없음을 확인하는 기준.
    get: vi.fn(async (): Promise<WindowBoundsLike | undefined> => lastCreate),
  };
  const deps: DetachedWindowDeps = {
    windows,
    tabs: {
      get: vi.fn(async (tabId: number) => ({
        id: tabId,
        windowId: 1,
        active: true,
        url: 'http://localhost:5173/',
      })),
    },
    storage,
    broadcast: vi.fn(async () => undefined),
    getURL: (path: string) => `chrome-extension://ext-id${path}`,
    registry: createDetachedWindowRegistry(),
    runtimeId: RUNTIME_ID,
    extensionOrigin: ORIGIN,
    ...overrides,
  };
  return { deps, data, windows };
};

const open = (deps: DetachedWindowDeps, payload: unknown, sender: object = SIDEPANEL) =>
  handleDetachedWindowMessage(
    { type: FEATURE_MESSAGE_TYPES.OPEN_DETACHED_3D_WINDOW, payload },
    sender,
    deps,
  );

const statusCalls = (deps: DetachedWindowDeps) =>
  vi
    .mocked(deps.broadcast)
    .mock.calls.map(([message]) => (message as { payload: { status: string } }).payload.status);

describe('detached window SW handler', () => {
  it('ignores unrelated messages', () => {
    const { deps } = createDeps();
    expect(handleDetachedWindowMessage({ type: 'OTHER' }, SIDEPANEL, deps)).toBeNull();
    expect(handleDetachedWindowMessage('x', SIDEPANEL, deps)).toBeNull();
  });

  it('creates one popup per target tab and focuses it on the second OPEN (FR-02·E-05)', async () => {
    const { deps } = createDeps();
    const first = await open(deps, {
      tabId: 7,
      workArea: { left: 0, top: 0, width: 1920, height: 1080 },
    });
    const second = await open(deps, { tabId: 7 });

    expect(first).toEqual({ kind: 'ok', popupWindowId: 501, reused: false });
    expect(second).toEqual({ kind: 'ok', popupWindowId: 501, reused: true });
    expect(deps.windows.create).toHaveBeenCalledTimes(1);
    expect(deps.windows.update).toHaveBeenCalledTimes(1);
    expect(deps.windows.update).toHaveBeenCalledWith(501, { focused: true });
    expect(deps.windows.create).toHaveBeenCalledWith({
      type: 'popup',
      url: 'chrome-extension://ext-id/layer-3d-window.html?tabId=7&windowId=1',
      focused: true,
      left: 400,
      top: 160,
      width: 1120,
      height: 760,
    });
    expect(deps.registry.isPopupTab(5010)).toBe(true);
    expect(statusCalls(deps)).toEqual(['open']);
  });

  it('serializes concurrent OPEN requests for the same tab', async () => {
    const { deps } = createDeps();
    const [a, b] = await Promise.all([open(deps, { tabId: 7 }), open(deps, { tabId: 7 })]);
    expect(a).toEqual(b);
    expect(deps.windows.create).toHaveBeenCalledTimes(1);
  });

  it('recreates the popup when focusing a stale window fails', async () => {
    const { deps } = createDeps();
    await open(deps, { tabId: 7 });
    vi.mocked(deps.windows.update).mockRejectedValueOnce(new Error('No window'));
    expect(await open(deps, { tabId: 7 })).toEqual({
      kind: 'ok',
      popupWindowId: 502,
      reused: false,
    });
  });

  it('rejects external senders, invalid tab ids and popup tabs (E-09)', async () => {
    const { deps } = createDeps();
    expect(await open(deps, { tabId: 7 }, { id: 'other', url: SIDEPANEL.url })).toEqual({
      kind: 'error',
      code: 'FORBIDDEN_SENDER',
    });
    expect(
      await open(deps, { tabId: 7 }, { id: RUNTIME_ID, url: 'chrome-extension://ext-id/x.html' }),
    ).toEqual({ kind: 'error', code: 'FORBIDDEN_SENDER' });
    expect(await open(deps, { tabId: 1.5 })).toEqual({ kind: 'error', code: 'INVALID_TAB' });
    expect(await open(deps, { tabId: -1 })).toEqual({ kind: 'error', code: 'INVALID_TAB' });

    await open(deps, { tabId: 7 });
    // popup 창 자기 탭(5010)을 대상으로 여는 요청 거부.
    expect(await open(deps, { tabId: 5010 })).toEqual({ kind: 'error', code: 'INVALID_TAB' });
    expect(deps.windows.create).toHaveBeenCalledTimes(1);
  });

  it('rejects non-local target tabs', async () => {
    const { deps } = createDeps({
      tabs: { get: vi.fn(async () => ({ id: 7, windowId: 1, url: 'https://example.com/' })) },
    });
    expect(await open(deps, { tabId: 7 })).toEqual({ kind: 'error', code: 'INVALID_TAB' });
    expect(deps.windows.create).not.toHaveBeenCalled();
  });

  it('binds popup senders to their URL tabId', async () => {
    const { deps } = createDeps();
    await open(deps, { tabId: 7 });
    const query = (tabId: number, sender: object) =>
      handleDetachedWindowMessage(
        { type: FEATURE_MESSAGE_TYPES.QUERY_DETACHED_3D_WINDOW, payload: { tabId } },
        sender,
        deps,
      );
    expect(await query(8, popupSender(7))).toEqual({ kind: 'error', code: 'FORBIDDEN_SENDER' });
    expect(await query(7, popupSender(7))).toEqual({
      kind: 'ok',
      open: true,
      popupWindowId: 501,
    });
    expect(await query(9, SIDEPANEL)).toEqual({ kind: 'ok', open: false });
  });

  it('hands the SidePanel view state to the popup once via QUERY', async () => {
    const { deps } = createDeps();
    const viewState = {
      ...DEFAULT_3D_VIEW_STATE,
      containerMode: 'window' as const,
      explodeGap: 40,
    };
    await open(deps, { tabId: 7, initialViewState: viewState });
    const query = () =>
      handleDetachedWindowMessage(
        { type: FEATURE_MESSAGE_TYPES.QUERY_DETACHED_3D_WINDOW, payload: { tabId: 7 } },
        popupSender(7),
        deps,
      );
    expect(await query()).toEqual({
      kind: 'ok',
      open: true,
      popupWindowId: 501,
      initialViewState: viewState,
    });
    expect(await query()).toEqual({ kind: 'ok', open: true, popupWindowId: 501 });
  });

  it('focuses and closes the popup and broadcasts closed', async () => {
    const { deps } = createDeps();
    await open(deps, { tabId: 7 });
    const send = (type: string) =>
      handleDetachedWindowMessage({ type, payload: { tabId: 7 } }, SIDEPANEL, deps);

    expect(await send(FEATURE_MESSAGE_TYPES.FOCUS_DETACHED_3D_WINDOW)).toEqual({
      kind: 'ok',
      popupWindowId: 501,
      reused: true,
    });
    expect(await send(FEATURE_MESSAGE_TYPES.CLOSE_DETACHED_3D_WINDOW)).toEqual({
      kind: 'ok',
      open: false,
    });
    expect(deps.windows.remove).toHaveBeenCalledWith(501);
    expect(deps.registry.get(7)).toBeUndefined();
    expect(statusCalls(deps)).toEqual(['open', 'closed']);
    // windows.onRemoved 후속 이벤트는 중복 통지하지 않는다.
    await onPopupWindowRemoved(501, deps);
    expect(statusCalls(deps)).toEqual(['open', 'closed']);
  });
});

describe('detached window lifecycle events', () => {
  it('tracks the target tab moving to another window (E-01)', async () => {
    const { deps } = createDeps();
    await open(deps, { tabId: 7 });
    await onTabAttached(7, { newWindowId: 42 }, deps);
    expect(deps.registry.get(7)?.targetWindowId).toBe(42);
  });

  it('notifies target-closed and drops the entry when the target tab closes (E-03)', async () => {
    const { deps } = createDeps();
    await open(deps, { tabId: 7 });
    await onTargetTabRemoved(7, deps);
    expect(deps.registry.get(7)).toBeUndefined();
    expect(statusCalls(deps)).toEqual(['open', 'target-closed']);
    expect(deps.windows.remove).not.toHaveBeenCalled();
    await onTargetTabRemoved(99, deps);
    expect(statusCalls(deps)).toEqual(['open', 'target-closed']);
  });

  it('notifies target-navigated when the url is hidden or leaves LOCAL_MATCHES (E-04)', async () => {
    const { deps } = createDeps();
    await open(deps, { tabId: 7 });
    vi.mocked(deps.tabs.get).mockResolvedValueOnce({ id: 7, windowId: 1 });
    await onTargetTabUpdated(7, { status: 'loading' }, deps);
    expect(statusCalls(deps)).toEqual(['open', 'target-navigated']);

    await onTargetTabUpdated(7, { url: 'http://localhost:5173/next' }, deps);
    expect(statusCalls(deps)).toEqual(['open', 'target-navigated']);

    await onTargetTabUpdated(7, { url: 'https://example.com/' }, deps);
    expect(statusCalls(deps)).toEqual(['open', 'target-navigated', 'target-navigated']);

    await onTargetTabUpdated(7, { status: 'complete' }, deps);
    await onTargetTabUpdated(99, { status: 'loading' }, deps);
    expect(statusCalls(deps)).toHaveLength(3);
  });

  it('notifies closed when the popup window is removed', async () => {
    const { deps } = createDeps();
    await open(deps, { tabId: 7 });
    await onPopupWindowRemoved(501, deps);
    expect(deps.registry.get(7)).toBeUndefined();
    expect(statusCalls(deps)).toEqual(['open', 'closed']);
  });

  describe('SW cold start (events before registry.recover completes)', () => {
    const POPUP_URL = 'chrome-extension://ext-id/layer-3d-window.html?tabId=7&windowId=1';
    const coldDeps = (getContexts: () => Promise<readonly object[]>) => {
      const registry = createDetachedWindowRegistry();
      const ready = registry.recover({ extensionOrigin: ORIGIN, getContexts });
      return createDeps({ registry, ready }).deps;
    };
    const deferredContexts = () => {
      let resolve: (value: readonly object[]) => void = () => undefined;
      const promise = new Promise<readonly object[]>((done) => {
        resolve = done;
      });
      return { promise, resolve };
    };
    const POPUP_CONTEXT = { documentUrl: POPUP_URL, windowId: 501, tabId: 5010 };

    it('broadcasts closed for a popup removed before recover finishes', async () => {
      const contexts = deferredContexts();
      const deps = coldDeps(() => contexts.promise);
      const removed = onPopupWindowRemoved(501, deps);
      await Promise.resolve();
      expect(deps.broadcast).not.toHaveBeenCalled();
      contexts.resolve([POPUP_CONTEXT]);
      await removed;
      expect(statusCalls(deps)).toEqual(['closed']);
      expect(deps.registry.get(7)).toBeUndefined();
    });

    it('broadcasts target-closed for a target tab removed before recover finishes', async () => {
      const contexts = deferredContexts();
      const deps = coldDeps(() => contexts.promise);
      const removed = onTargetTabRemoved(7, deps);
      contexts.resolve([POPUP_CONTEXT]);
      await removed;
      expect(statusCalls(deps)).toEqual(['target-closed']);
    });

    it('waits for recover before tracking attach, navigation and bounds', async () => {
      vi.useFakeTimers();
      try {
        const contexts = deferredContexts();
        const deps = coldDeps(() => contexts.promise);
        const attached = onTabAttached(7, { newWindowId: 42 }, deps);
        const navigated = onTargetTabUpdated(7, { url: 'https://example.com/' }, deps);
        const bounds = onPopupBoundsChanged(
          { id: 501, left: 10, top: 20, width: 800, height: 600 },
          deps,
        );
        contexts.resolve([POPUP_CONTEXT]);
        await Promise.all([attached, navigated, bounds]);
        expect(deps.registry.get(7)?.targetWindowId).toBe(42);
        expect(statusCalls(deps)).toEqual(['target-navigated']);
        await vi.advanceTimersByTimeAsync(BOUNDS_SAVE_DEBOUNCE_MS);
        expect(await deps.storage.get(DETACHED_3D_WINDOW_BOUNDS_KEY)).toEqual({
          [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 10, top: 20, width: 800, height: 600 },
        });
      } finally {
        vi.useRealTimers();
      }
    });

    it('still processes events when recover fails', async () => {
      const deps = coldDeps(() => Promise.reject(new Error('unsupported')));
      await onPopupWindowRemoved(501, deps);
      expect(deps.broadcast).not.toHaveBeenCalled();
      await open(deps, { tabId: 7 });
      await onPopupWindowRemoved(501, deps);
      expect(statusCalls(deps)).toEqual(['open', 'closed']);
    });
  });

  describe('bounds persistence', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('debounces bounds saves and stores only the four fields (FR-07·NFR-02)', async () => {
      const { deps, data } = createDeps();
      await open(deps, { tabId: 7 });
      await onPopupBoundsChanged({ id: 501, left: 10, top: 10, width: 800, height: 600 }, deps);
      await onPopupBoundsChanged({ id: 501, left: 20, top: 30, width: 900, height: 700 }, deps);
      await onPopupBoundsChanged({ id: 999, left: 0, top: 0, width: 500, height: 500 }, deps);
      expect(data.has(DETACHED_3D_WINDOW_BOUNDS_KEY)).toBe(false);

      await vi.advanceTimersByTimeAsync(BOUNDS_SAVE_DEBOUNCE_MS);
      expect(data.get(DETACHED_3D_WINDOW_BOUNDS_KEY)).toEqual({
        left: 20,
        top: 30,
        width: 900,
        height: 700,
      });
      expect([...data.keys()]).toEqual([DETACHED_3D_WINDOW_BOUNDS_KEY]);
    });

    it('restores saved bounds outside the work area on the next open (FR-01·AC-01)', async () => {
      const { deps } = createDeps();
      await deps.storage.set({
        [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 5000, top: 10, width: 800, height: 600 },
      });
      const setSpy = vi.spyOn(deps.storage, 'set');
      await open(deps, { tabId: 7, workArea: { left: 0, top: 0, width: 1440, height: 900 } });
      expect(deps.windows.create).toHaveBeenCalledWith(
        expect.objectContaining({ left: 5000, top: 10, width: 800, height: 600 }),
      );
      expect(await deps.storage.get(DETACHED_3D_WINDOW_BOUNDS_KEY)).toEqual({
        [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 5000, top: 10, width: 800, height: 600 },
      });
      expect(setSpy).not.toHaveBeenCalled();
    });

    it('adopts the actual bounds when the browser moved the created window (FR-04·AC-04)', async () => {
      const { deps, data, windows } = createDeps();
      await deps.storage.set({
        [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 2000, top: 100, width: 900, height: 700 },
      });
      windows.get.mockResolvedValueOnce({ left: 100, top: 100, width: 900, height: 700 });
      const setSpy = vi.spyOn(deps.storage, 'set');
      expect(
        await open(deps, { tabId: 7, workArea: { left: 0, top: 0, width: 1440, height: 900 } }),
      ).toEqual({ kind: 'ok', popupWindowId: 501, reused: false });
      expect(deps.windows.create).toHaveBeenCalledWith(expect.objectContaining({ left: 2000 }));
      expect(setSpy).toHaveBeenCalledTimes(1);
      expect(data.get(DETACHED_3D_WINDOW_BOUNDS_KEY)).toEqual({
        left: 100,
        top: 100,
        width: 900,
        height: 700,
      });
      // AC-06 — 좌표 되끌기 없음(update 는 포커스 전용).
      expect(deps.windows.update).not.toHaveBeenCalled();
    });

    it('keeps the requested bounds when windows.get throws (FR-05·E-07)', async () => {
      const { deps, windows } = createDeps();
      await deps.storage.set({
        [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 2000, top: 100, width: 900, height: 700 },
      });
      windows.get.mockRejectedValueOnce(new Error('No window'));
      const setSpy = vi.spyOn(deps.storage, 'set');
      expect(await open(deps, { tabId: 7 })).toEqual({
        kind: 'ok',
        popupWindowId: 501,
        reused: false,
      });
      expect(setSpy).not.toHaveBeenCalled();
    });

    it('skips reconciliation when windows.get is not provided (FR-05·E-06)', async () => {
      const { deps: base } = createDeps();
      const { create, update, remove, getLastFocused } = base.windows;
      const deps: DetachedWindowDeps = {
        ...base,
        windows: { create, update, remove, getLastFocused },
      };
      await deps.storage.set({
        [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 2000, top: 100, width: 900, height: 700 },
      });
      const setSpy = vi.spyOn(deps.storage, 'set');
      expect(await open(deps, { tabId: 7 })).toEqual({
        kind: 'ok',
        popupWindowId: 501,
        reused: false,
      });
      expect(setSpy).not.toHaveBeenCalled();
    });

    it('ignores invalid bounds returned by windows.get (FR-05·E-08)', async () => {
      const { deps, windows } = createDeps();
      await deps.storage.set({
        [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 2000, top: 100, width: 900, height: 700 },
      });
      windows.get
        .mockResolvedValueOnce({ left: 1.5 })
        .mockResolvedValueOnce({ id: 501 })
        .mockResolvedValueOnce(undefined);
      const setSpy = vi.spyOn(deps.storage, 'set');
      expect(await open(deps, { tabId: 7 })).toMatchObject({ kind: 'ok' });
      expect(await open(deps, { tabId: 8 })).toMatchObject({ kind: 'ok' });
      expect(await open(deps, { tabId: 9 })).toMatchObject({ kind: 'ok' });
      expect(setSpy).not.toHaveBeenCalled();
    });

    it('does not save when windows.get matches the requested bounds (E-09)', async () => {
      const { deps, windows } = createDeps();
      await deps.storage.set({
        [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 2000, top: 100, width: 900, height: 700 },
      });
      windows.get.mockResolvedValueOnce({ left: 2000, top: 100, width: 900, height: 700 });
      const setSpy = vi.spyOn(deps.storage, 'set');
      expect(await open(deps, { tabId: 7 })).toMatchObject({ kind: 'ok' });
      expect(setSpy).not.toHaveBeenCalled();
    });
  });
});

describe('isLocalMatchUrl', () => {
  it('accepts only http LOCAL_MATCHES hosts', () => {
    expect(isLocalMatchUrl('http://localhost:5173/')).toBe(true);
    expect(isLocalMatchUrl('http://127.0.0.1:3000/a')).toBe(true);
    expect(isLocalMatchUrl('http://[::1]:8080/')).toBe(true);
    expect(isLocalMatchUrl('https://localhost/')).toBe(false);
    expect(isLocalMatchUrl('http://example.com/')).toBe(false);
    expect(isLocalMatchUrl(undefined)).toBe(false);
  });
});
