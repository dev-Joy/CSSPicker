import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Layer3DSnapshot } from '@csspicker/shared';
import {
  PERMISSION_EXPIRED_TEXT,
  TARGET_CLOSED_TEXT,
  TARGET_NAVIGATED_TEXT,
} from '../../lib/layer-3d/detached-window-status';
import { DIRECT_CLONE_MESSAGE_TYPE, type PortLike } from '../../lib/layer-3d/direct-transport';
import { parseDetachedWindowSearch } from '../../lib/background/detached-window-registry';
import { RUNTIME_MESSAGE_TYPES } from '../../lib/constants';
import { FEATURE_MESSAGE_TYPES } from '../../lib/messages/types';
import { create3DNode, create3DSnapshot, test3DReactTarget } from '../../lib/testing/layer-3d';
import { cleanupDom, render } from '../../lib/testing/render';
import {
  DetachedLayer3DApp,
  EDIT_IN_SIDEPANEL_TEXT,
  INVALID_WINDOW_TEXT,
  type DetachedWindowBridges,
} from './DetachedLayer3DApp';

afterEach(() => {
  cleanupDom();
});

const TAB_ID = 7;

const snapshotOf = (): Layer3DSnapshot =>
  create3DSnapshot({
    nodes: [create3DNode({ nodeId: 'root', reactTarget: test3DReactTarget })],
  });

type DirectResult = {
  snapshot: Layer3DSnapshot;
  snapshotId?: string;
  baseScreenshotError?: string;
  baseScreenshotErrorDetail?: string;
};

const createBridges = (
  options: { direct?: DirectResult | null; sidePanelAccepts?: boolean } = {},
) => {
  const listeners = new Set<(message: unknown) => void>();
  const portMessageListeners = new Set<(message: unknown) => void>();
  const portDisconnectListeners = new Set<() => void>();
  const port: PortLike = {
    name: '',
    postMessage: vi.fn(),
    disconnect: vi.fn(),
    onMessage: {
      addListener: (listener) => portMessageListeners.add(listener),
      removeListener: (listener) => portMessageListeners.delete(listener),
    },
    onDisconnect: {
      addListener: (listener) => portDisconnectListeners.add(listener),
      removeListener: (listener) => portDisconnectListeners.delete(listener),
    },
  };
  const direct = options.direct === undefined ? { snapshot: snapshotOf() } : options.direct;
  const runtimeSend = vi.fn(async (message: unknown) => {
    const type = (message as { type?: string }).type;
    if (type === FEATURE_MESSAGE_TYPES.LAYER3D_WINDOW_SELECTED) {
      return options.sidePanelAccepts === true ? { kind: 'ok' } : undefined;
    }
    if (type === FEATURE_MESSAGE_TYPES.QUERY_DETACHED_3D_WINDOW) {
      return { kind: 'ok', open: true, popupWindowId: 500 };
    }
    return undefined;
  });
  const tabsSend = vi.fn(async (_tabId: number, message: unknown) => {
    if ((message as { type?: string }).type === DIRECT_CLONE_MESSAGE_TYPE) {
      return direct === null ? { kind: 'error' } : { kind: 'ok', result: direct };
    }
    return undefined;
  });
  const connect = vi.fn(() => port);
  const bridges: DetachedWindowBridges = {
    runtime: {
      sendMessage: runtimeSend,
      onMessage: {
        addListener: (listener) => listeners.add(listener),
        removeListener: (listener) => listeners.delete(listener),
      },
    },
    tabs: { sendMessage: tabsSend, connect },
  };
  return {
    bridges,
    runtimeSend,
    tabsSend,
    connect,
    port,
    emit: (message: unknown) => {
      for (const listener of [...listeners]) {
        listener(message);
      }
    },
    emitPort: (message: unknown) => {
      for (const listener of [...portMessageListeners]) {
        listener(message);
      }
    },
    disconnectPort: () => {
      for (const listener of [...portDisconnectListeners]) {
        listener();
      }
    },
    listenerCount: () => listeners.size,
  };
};

const flush = async (): Promise<void> => {
  await act(async () => {
    for (let index = 0; index < 5; index += 1) {
      await Promise.resolve();
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const mount = async (harness: ReturnType<typeof createBridges>, search = `?tabId=${TAB_ID}`) => {
  const result = render(<DetachedLayer3DApp search={search} bridges={harness.bridges} />);
  await flush();
  return result;
};

describe('parseDetachedWindowSearch', () => {
  it('accepts only positive integer tab ids', () => {
    expect(parseDetachedWindowSearch('?tabId=7&windowId=2')).toEqual({ tabId: 7, windowId: 2 });
    expect(parseDetachedWindowSearch('?tabId=0')).toBeNull();
    expect(parseDetachedWindowSearch('?tabId=-1')).toBeNull();
    expect(parseDetachedWindowSearch('?tabId=1.5')).toBeNull();
    expect(parseDetachedWindowSearch('')).toBeNull();
  });
});

describe('DetachedLayer3DApp (INT-20261206-005147)', () => {
  it('shows an error screen and opens no Port for an invalid query', async () => {
    const harness = createBridges();
    const { container } = await mount(harness, '?tabId=abc');
    expect(container.querySelector('[data-detached-error]')?.textContent).toContain(
      INVALID_WINDOW_TEXT,
    );
    expect(harness.connect).not.toHaveBeenCalled();
    expect(harness.runtimeSend).not.toHaveBeenCalled();
  });

  it('opens the lifecycle Port and renders the directly received snapshot', async () => {
    const harness = createBridges();
    const { container, unmount } = await mount(harness);

    expect(harness.connect).toHaveBeenCalledWith(TAB_ID, {
      name: `csspicker-layer3d:${TAB_ID}`,
      frameId: 0,
    });
    expect(harness.tabsSend).toHaveBeenCalledWith(
      TAB_ID,
      expect.objectContaining({ type: DIRECT_CLONE_MESSAGE_TYPE }),
      { frameId: 0 },
    );
    expect(container.querySelector('[data-layer3d-stage]')).not.toBeNull();
    expect(container.querySelector('[data-open-overlay]')).toBeNull();

    unmount();
    expect(harness.port.disconnect).toHaveBeenCalled();
    expect(harness.listenerCount()).toBe(0);
  });

  it('drops the snapshot and shows a banner when the target tab closes', async () => {
    const harness = createBridges();
    const { container } = await mount(harness);
    expect(container.querySelector('[data-layer3d-stage]')).not.toBeNull();

    act(() => {
      harness.emit({
        type: FEATURE_MESSAGE_TYPES.DETACHED_3D_WINDOW_STATUS,
        payload: { tabId: TAB_ID, status: 'target-closed' },
      });
    });

    expect(container.querySelector('[data-layer3d-stage]')).toBeNull();
    expect(container.querySelector('[data-detached-banner="invalidated"]')?.textContent).toBe(
      TARGET_CLOSED_TEXT,
    );
    expect(container.querySelector('[data-refresh]')).toBeNull();
    expect(container.querySelector('[data-edit-node]')).toBeNull();

    // 다른 탭 상태·이후 Port 단절은 닫힘 배너를 덮어쓰지 않는다.
    act(() => {
      harness.disconnectPort();
    });
    expect(container.querySelector('[data-detached-banner]')?.textContent).toBe(TARGET_CLOSED_TEXT);
  });

  it('ignores SNAPSHOT_3D_RESULT of other tabs when falling back to the SW relay', async () => {
    const harness = createBridges({ direct: null });
    const { container } = await mount(harness);

    expect(harness.runtimeSend).toHaveBeenCalledWith(
      expect.objectContaining({ type: FEATURE_MESSAGE_TYPES.CAPTURE_3D_SNAPSHOT, tabId: TAB_ID }),
    );
    expect(container.querySelector('[data-layer3d-stage]')).toBeNull();

    act(() => {
      harness.emit({
        type: FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT,
        tabId: 99,
        payload: { snapshot: snapshotOf() },
      });
    });
    expect(container.querySelector('[data-layer3d-stage]')).toBeNull();

    act(() => {
      harness.emit({
        type: FEATURE_MESSAGE_TYPES.SNAPSHOT_3D_RESULT,
        tabId: TAB_ID,
        payload: { snapshot: snapshotOf() },
      });
    });
    expect(container.querySelector('[data-layer3d-stage]')).not.toBeNull();
  });

  describe('target tab Pick (D2)', () => {
    const pickResult = (tabId?: number, warnings: readonly object[] = []) => ({
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      ...(tabId === undefined ? {} : { tabId, frameId: 0 }),
      payload: {
        requestId: 'pick-1',
        ok: true,
        reactTarget: test3DReactTarget,
        styleContext: {
          detectedSystem: 'plain-css',
          cssLayers: [],
          hasUnlayeredConflict: false,
          recommendedEdit: 'plain-css-file',
        },
        warnings,
      },
    });
    const directCaptures = (harness: ReturnType<typeof createBridges>) =>
      harness.tabsSend.mock.calls.filter(
        ([, message]) => (message as { type?: string }).type === DIRECT_CLONE_MESSAGE_TYPE,
      ).length;

    it('re-captures subtree-focus for a PICK_RESULT of the bound tab', async () => {
      const harness = createBridges();
      await mount(harness);
      const before = directCaptures(harness);

      act(() => {
        harness.emit(pickResult(TAB_ID));
      });
      await flush();
      expect(directCaptures(harness)).toBe(before + 1);
      expect(harness.tabsSend).toHaveBeenLastCalledWith(
        TAB_ID,
        expect.objectContaining({ type: DIRECT_CLONE_MESSAGE_TYPE }),
        { frameId: 0 },
      );
    });

    it('ignores PICK_RESULT of other tabs, unrelayed or fiber-missing picks', async () => {
      const harness = createBridges();
      await mount(harness);
      const before = directCaptures(harness);

      act(() => {
        harness.emit(pickResult(99));
        harness.emit(pickResult());
        harness.emit(
          pickResult(TAB_ID, [{ code: 'react-fiber-not-found', message: 'React Fiber 없음' }]),
        );
      });
      await flush();
      expect(directCaptures(harness)).toBe(before);
    });
  });

  it('asks to reconnect when the lifecycle Port is invalidated or disconnects', async () => {
    const harness = createBridges();
    const { container } = await mount(harness);

    act(() => {
      harness.emitPort({ kind: 'PORT_TARGET_INVALIDATED' });
    });
    expect(container.querySelector('[data-detached-banner="invalidated"]')?.textContent).toBe(
      TARGET_NAVIGATED_TEXT,
    );
    expect(container.querySelector('[data-layer3d-stage]')).toBeNull();
  });

  it('keeps rendering with the grid fallback badge when capture permission expired', async () => {
    const harness = createBridges({
      direct: {
        snapshot: snapshotOf(),
        baseScreenshotError: 'permission-expired',
        baseScreenshotErrorDetail: "Either the '<all_urls>' or 'activeTab' permission is required.",
      },
    });
    const { container } = await mount(harness);

    expect(container.querySelector('[data-layer3d-stage]')).not.toBeNull();
    const badge = container.querySelector('[data-capture-error="permission-expired"]');
    expect(badge).not.toBeNull();
    // INT-20261209-165953 FR-01 — 원 오류 요약이 배지 detail 로 전달된다.
    expect(badge?.getAttribute('data-capture-error-detail')).toBe(
      "Either the '<all_urls>' or 'activeTab' permission is required.",
    );
    expect(container.querySelector('[data-detached-banner="warning"]')?.textContent).toBe(
      PERMISSION_EXPIRED_TEXT,
    );
  });

  it('toggles the camera overlay and inspector dock while keeping CameraControls mounted (INT-20261209-165953 FR-07·FR-08)', async () => {
    const harness = createBridges();
    const { container } = await mount(harness);

    const controlsToggle = container.querySelector<HTMLButtonElement>('[data-toggle-controls]');
    const inspectorToggle = container.querySelector<HTMLButtonElement>('[data-toggle-inspector]');
    const panel = container.querySelector<HTMLElement>('[data-camera-panel]');
    const dock = container.querySelector<HTMLElement>('[data-inspector-dock]');
    expect(controlsToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(inspectorToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(panel?.hidden).toBe(false);
    expect(dock?.hidden).toBe(false);
    expect(container.querySelector('[data-stage-area] [data-layer3d-stage]')).not.toBeNull();

    act(() => {
      controlsToggle?.click();
      inspectorToggle?.click();
    });
    expect(controlsToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(inspectorToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(container.querySelector<HTMLElement>('[data-camera-panel]')?.hidden).toBe(true);
    expect(container.querySelector<HTMLElement>('[data-inspector-dock]')?.hidden).toBe(true);
    // 접혀도 카메라 표면과 단축키 소유 컴포넌트는 DOM 에 남는다.
    expect(container.querySelector('[data-camera-panel] [data-camera-surface]')).not.toBeNull();
    expect(container.querySelector('[data-layer3d-stage]')).not.toBeNull();

    // FR-08 — 접힌 상태에서도 스테이지 위 드래그 회전·휠 줌이 sceneTransform 을 바꾼다.
    const sceneTransform = (): string =>
      container.querySelector<HTMLElement>('[data-scene-root]')?.style.transform ?? '';
    const gesture = container.querySelector<HTMLElement>('[data-stage-gesture]');
    expect(gesture).not.toBeNull();
    const before = sceneTransform();
    act(() => {
      gesture?.dispatchEvent(
        new PointerEvent('pointerdown', { button: 0, clientX: 10, clientY: 10, bubbles: true }),
      );
      gesture?.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 50, clientY: 40, bubbles: true }),
      );
      gesture?.dispatchEvent(
        new PointerEvent('pointerup', { clientX: 50, clientY: 40, bubbles: true }),
      );
    });
    const rotated = sceneTransform();
    expect(rotated).not.toBe(before);
    act(() => {
      gesture?.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true }));
    });
    expect(sceneTransform()).not.toBe(rotated);

    // 드래그 직후의 click 은 노드 선택으로 처리하지 않고, 이동 없는 클릭은 선택한다.
    const node = container.querySelector<HTMLButtonElement>('[data-node-id="root"]');
    act(() => {
      node?.click();
    });
    expect(node?.getAttribute('aria-pressed')).toBe('false');
    act(() => {
      node?.dispatchEvent(
        new PointerEvent('pointerdown', { button: 0, clientX: 5, clientY: 5, bubbles: true }),
      );
      node?.dispatchEvent(new PointerEvent('pointerup', { clientX: 5, clientY: 5, bubbles: true }));
      node?.click();
    });
    expect(container.querySelector('[data-node-id="root"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );

    act(() => {
      controlsToggle?.click();
    });
    expect(controlsToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(container.querySelector<HTMLElement>('[data-camera-panel]')?.hidden).toBe(false);
    expect(harness.runtimeSend).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: expect.stringMatching(/STORAGE/i) }),
    );
  });

  it('delegates edits to the SidePanel and explains when it is unavailable', async () => {
    const harness = createBridges({
      direct: {
        snapshot: { ...snapshotOf(), baseScreenshotDataUrl: 'data:image/png;base64,AAAA' },
        snapshotId: 'snap-1',
      },
    });
    const { container } = await mount(harness);

    act(() => {
      (container.querySelector('[data-node-id="root"]') as HTMLButtonElement).click();
    });
    expect(harness.tabsSend).toHaveBeenCalledWith(
      TAB_ID,
      expect.objectContaining({ type: FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE }),
      { frameId: 0 },
    );

    act(() => {
      (container.querySelector('[data-edit-node]') as HTMLButtonElement).click();
    });
    await flush();

    const editCall = harness.runtimeSend.mock.calls.find(
      ([message]) =>
        (message as { type?: string; payload?: { edit?: boolean } }).type ===
          FEATURE_MESSAGE_TYPES.LAYER3D_WINDOW_SELECTED &&
        (message as { payload?: { edit?: boolean } }).payload?.edit === true,
    )?.[0] as { payload: { snapshotId?: string; snapshot?: Record<string, unknown> } };
    expect(editCall.payload.snapshotId).toBe('snap-1');
    expect(editCall.payload.snapshot).not.toHaveProperty('baseScreenshotDataUrl');
    expect(container.textContent).toContain(EDIT_IN_SIDEPANEL_TEXT);
  });
});
