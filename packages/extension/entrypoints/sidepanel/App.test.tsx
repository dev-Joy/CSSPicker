import { act } from 'react';
import type { ReactTarget, StyleContext } from '@csspicker/shared';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render, type RenderResult } from '../../lib/testing/render';
import { App } from './App';

// AC-9 — Playground 조작·복사 흐름에서 postChanges 0건. PlaygroundPanel 은 edit-store 를 import 하지
// 않으므로(패널 단위 테스트의 mock 등록은 의미 없음) Provider 가 실제로 사용하는 daemon-adapter 의
// postChanges 를 스파이로 감싸 App 통합 경로에서 미호출을 단언한다.
const postChangesSpy = vi.hoisted(() => vi.fn());

vi.mock('../../lib/edit-store/daemon-adapter', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/edit-store/daemon-adapter')>();
  return {
    ...actual,
    createDaemonAdapter: (runtime: Parameters<typeof actual.createDaemonAdapter>[0]) => {
      const adapter = actual.createDaemonAdapter(runtime);
      return {
        ...adapter,
        postChanges: (items: Parameters<typeof adapter.postChanges>[0]) => {
          postChangesSpy();
          return adapter.postChanges(items);
        },
      };
    },
  };
});

// AC-01 — SidePanel App 통합: Pick 결과 주입 → Breadcrumb(조상→leaf) 렌더 + EDIT_CONTEXT_REQUEST 전송.
// F-4 — 탭 네비게이션 후 늦게 도착한 EDIT_CONTEXT_RESULT 가 draft 를 만들지 않는지 확인한다.
// E-15 — react-fiber-not-found 경고 시 안내·scope 비활성.

type Listener = (message: unknown, sender?: unknown, sendResponse?: unknown) => unknown;

type FakeBrowser = {
  listeners: Set<Listener>;
  sent: unknown[];
  tabs: Array<{ id: number; url: string; active: boolean; windowId: number }>;
  browser: unknown;
  activate(tabId: number, windowId?: number): void;
};

const createFakeBrowser = (
  initialTabs: Array<{ id: number; url: string; active: boolean; windowId: number }> = [
    { id: 7, url: 'http://localhost:5173/', active: true, windowId: 1 },
  ],
  respond?: (message: unknown) => unknown,
): FakeBrowser => {
  const listeners = new Set<Listener>();
  const sent: unknown[] = [];
  let tabs = initialTabs.map((tab) => ({ ...tab }));
  const activeListeners = new Set<
    (info: { readonly tabId: number; readonly windowId?: number }) => void
  >();
  const event = {
    addListener: () => undefined,
    removeListener: () => undefined,
  };
  const browser = {
    runtime: {
      id: 'test-extension',
      onMessage: {
        addListener: (listener: Listener) => listeners.add(listener),
        removeListener: (listener: Listener) => listeners.delete(listener),
      },
      sendMessage: async (message: unknown) => {
        sent.push(message);
        return respond?.(message);
      },
    },
    tabs: {
      query: async (query: { active?: boolean; currentWindow?: boolean }) =>
        tabs.filter((tab) => (query.active === true ? tab.active : true)),
      sendMessage: async () => ({}),
      onActivated: {
        addListener: (
          listener: (info: { readonly tabId: number; readonly windowId?: number }) => void,
        ) => {
          activeListeners.add(listener);
        },
        removeListener: (
          listener: (info: { readonly tabId: number; readonly windowId?: number }) => void,
        ) => {
          activeListeners.delete(listener);
        },
      },
      onRemoved: event,
    },
    windows: {
      getCurrent: async () => ({ id: 1 }),
    },
    storage: {
      session: {
        get: async () => ({}),
        set: async () => undefined,
        remove: async () => undefined,
      },
    },
  };
  return {
    listeners,
    sent,
    get tabs() {
      return tabs;
    },
    browser,
    activate(tabId, windowId) {
      if (windowId === undefined) {
        tabs = tabs.map((tab) => ({ ...tab, active: tab.id === tabId }));
      }
      for (const listener of activeListeners) {
        listener(windowId === undefined ? { tabId } : { tabId, windowId });
      }
    },
  };
};

const dispatch = async (fake: FakeBrowser, message: Record<string, unknown>): Promise<void> => {
  await act(async () => {
    for (const listener of fake.listeners) {
      listener(message, {}, () => undefined);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const reactTarget: ReactTarget = {
  fiberKey: 'unknown',
  location: { file: '/repo/src/App.tsx', line: 12, column: 5, source: 'debugSource' },
  componentChain: Array.from({ length: 6 }, (_, index) => ({
    name: `Layer${index}`,
    isUserCode: true,
    location: {
      file: `/repo/src/Layer${index}.tsx`,
      line: index + 1,
      column: 1,
      source: 'debugSource' as const,
    },
  })),
  slotSelector: ':scope > .slot',
  scope: 'instance',
};

const styleContext: StyleContext = {
  detectedSystem: 'plain-css',
  cssLayers: [],
  hasUnlayeredConflict: false,
  recommendedEdit: 'plain-css-file',
};

const editContext = (pickId: string) => ({
  pickId,
  viewportWidth: 1280,
  colorScheme: 'light',
  rootFontSizePx: 16,
  cssVariables: [],
  instanceCount: null,
  instanceCountTruncated: false,
  authored: [],
  portalBoundaryIndexes: [],
  targetKeySet: ['i-a'],
});

const pickMessage = (warnings: readonly { code: string; message: string }[]) => ({
  type: 'csspicker:pick-result',
  tabId: 7,
  frameId: 0,
  payload: {
    requestId: 'pick-1',
    ok: true,
    reactTarget,
    styleContext,
    warnings,
  },
});

let mounted: RenderResult | null = null;

const buttonByText = (container: HTMLElement, text: string): HTMLButtonElement => {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === text,
  );
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error(`button not found: ${text}`);
  }
  return button;
};

const setNumberInput = (input: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

beforeAll(() => {
  // 데몬 미연결 경로만 사용하지만 행업 방지를 위해 안전 stub.
  (globalThis as { WebSocket?: unknown }).WebSocket = class {
    onopen: unknown = null;
    onclose: unknown = null;
    onerror: unknown = null;
    onmessage: unknown = null;
    close(): void {}
  };
  (globalThis as { fetch?: unknown }).fetch = () => new Promise(() => undefined);
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  cleanupDom();
  postChangesSpy.mockClear();
  delete (globalThis as { browser?: unknown }).browser;
  delete (globalThis as { chrome?: unknown }).chrome;
});

const renderApp = async (
  initialTabs?: Array<{ id: number; url: string; active: boolean; windowId: number }>,
  respond?: (message: unknown) => unknown,
): Promise<{ fake: FakeBrowser; result: RenderResult }> => {
  const fake = createFakeBrowser(initialTabs, respond);
  (globalThis as { browser?: unknown }).browser = fake.browser;
  const result = render(<App />);
  mounted = result;
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return { fake, result };
};

describe('App — AC-01 integration', () => {
  it('renders the picked 6-layer chain ancestor→leaf and requests EDIT_CONTEXT', async () => {
    const { fake, result } = await renderApp();

    await dispatch(fake, pickMessage([]));

    const names = Array.from(
      result.container.querySelectorAll<HTMLButtonElement>(
        'nav[aria-label="컴포넌트 체인"] button',
      ),
    ).map((button) => button.textContent);
    expect(names).toEqual(['Layer5', 'Layer4', 'Layer3', 'Layer2', 'Layer1', 'Layer0']);

    expect(fake.sent).toContainEqual(
      expect.objectContaining({
        type: 'EDIT_CONTEXT_REQUEST',
        tabId: 7,
        payload: expect.objectContaining({ pickId: 'pick-1' }),
      }),
    );
  });

  it('shows the fiber-missing notice and disables component/slot scopes (E-15)', async () => {
    const { fake, result } = await renderApp();

    await dispatch(
      fake,
      pickMessage([{ code: 'react-fiber-not-found', message: 'React Fiber 없음' }]),
    );

    expect(result.container.querySelector('[data-fiber-missing]')?.textContent).toContain(
      'Raw CSS만 사용할 수 있습니다',
    );
    const component = result.container.querySelector(
      'input[value="component"]',
    ) as HTMLInputElement;
    const slot = result.container.querySelector('input[value="slot"]') as HTMLInputElement;
    expect(component.disabled).toBe(true);
    expect(slot.disabled).toBe(true);
  });

  it('drops a late EDIT_CONTEXT_RESULT after TAB_NAVIGATED (F-4)', async () => {
    const { fake, result } = await renderApp();
    await dispatch(fake, pickMessage([]));

    await dispatch(fake, {
      type: 'TAB_NAVIGATED',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7 },
    });
    expect(result.container.querySelector('[data-fiber-missing]')).toBeNull();
    expect(result.container.textContent).toContain('Pick을 시작해');

    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: editContext('pick-1'),
    });

    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(0);
  });

  it('rejects a late PICK_RESULT after navigation until a new Pick starts (F-4)', async () => {
    const { fake, result } = await renderApp();
    const sentBefore = fake.sent.length;

    await dispatch(fake, {
      type: 'TAB_NAVIGATED',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7 },
    });
    await dispatch(fake, pickMessage([]));

    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).toBeNull();
    expect(result.container.textContent).toContain('Pick을 시작해');
    expect(
      fake.sent
        .slice(sentBefore)
        .some((message) => (message as { type?: string }).type === 'EDIT_CONTEXT_REQUEST'),
    ).toBe(false);

    // 새 Pick 을 시작하면 차단이 해제되어 정상 결과를 수용한다.
    const pickButton = Array.from(result.container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Pick 시작'),
    ) as HTMLButtonElement;
    await act(async () => {
      pickButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await dispatch(fake, {
      ...pickMessage([]),
      payload: { ...pickMessage([]).payload, requestId: 'pick-2' },
    });

    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).not.toBeNull();
  });

  it('keeps the active tab selection and hover pin on a background tab navigation (E-07)', async () => {
    const { fake, result } = await renderApp();
    fake.tabs.push({ id: 102, url: 'http://localhost:5173/other', active: false, windowId: 1 });

    await dispatch(fake, pickMessage([]));
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: editContext('pick-1'),
    });
    await act(async () => {
      (
        result.container.querySelector('button[aria-label="hover 고정 토글"]') as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await dispatch(fake, {
      type: 'SET_HOVER_PIN_RESULT',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, appliedMode: 'stylesheet-clone' },
    });

    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);
    const hoverButton = result.container.querySelector(
      'button[aria-label="hover 고정 토글"]',
    ) as HTMLButtonElement;
    expect(hoverButton.getAttribute('aria-pressed')).toBe('true');

    await dispatch(fake, {
      type: 'TAB_NAVIGATED',
      tabId: 102,
      frameId: 0,
      payload: { tabId: 102 },
    });

    // 배경 탭 네비게이션은 활성 탭 selection/hover 를 유지한다.
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).not.toBeNull();
    expect(
      (
        result.container.querySelector('button[aria-label="hover 고정 토글"]') as HTMLButtonElement
      ).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);

    // 활성 탭 네비게이션은 전역 UI 를 초기화한다.
    await dispatch(fake, {
      type: 'TAB_NAVIGATED',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7 },
    });
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).toBeNull();
    expect(result.container.querySelector('button[aria-label="hover 고정 토글"]')).toBeNull();
  });

  it('keeps hover pin OFF after an OFF result and clears fallback badges (FR-09)', async () => {
    const { fake, result } = await renderApp();
    await dispatch(fake, pickMessage([]));
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: editContext('pick-1'),
    });

    const toggle = () =>
      result.container.querySelector('button[aria-label="hover 고정 토글"]') as HTMLButtonElement;

    await act(async () => {
      toggle().click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await dispatch(fake, {
      type: 'SET_HOVER_PIN_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        tabId: 7,
        appliedMode: 'stylesheet-clone',
        fallbackReason: 'attach-failed',
        blockedCount: 2,
      },
    });
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(result.container.querySelector('[data-hover-fallback]')).not.toBeNull();
    expect(result.container.querySelector('[data-hover-blocked]')).not.toBeNull();

    await act(async () => {
      toggle().click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await dispatch(fake, {
      type: 'SET_HOVER_PIN_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        tabId: 7,
        appliedMode: 'stylesheet-clone',
        fallbackReason: 'attach-failed',
        blockedCount: 2,
      },
    });
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(result.container.querySelector('[data-hover-fallback]')).toBeNull();
    expect(result.container.querySelector('[data-hover-blocked]')).toBeNull();

    // OFF 후 늦게 도착한 결과도 상태를 다시 켜지 않는다.
    await dispatch(fake, {
      type: 'SET_HOVER_PIN_RESULT',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, appliedMode: 'stylesheet-clone' },
    });
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
  });

  it('uses activeTabId as the single routing basis across tab switches (F1·E-07)', async () => {
    const { fake, result } = await renderApp([
      { id: 101, url: 'http://localhost:5173/a', active: true, windowId: 1 },
      { id: 102, url: 'http://localhost:5173/b', active: false, windowId: 1 },
    ]);

    await dispatch(fake, { ...pickMessage([]), tabId: 101 });
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).not.toBeNull();

    await act(async () => {
      fake.activate(102);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).toBeNull();

    // 102 활성 상태의 Pick 결과/Pick 상태는 수용한다.
    await dispatch(fake, {
      ...pickMessage([]),
      tabId: 102,
      payload: { ...pickMessage([]).payload, requestId: 'pick-102' },
    });
    await dispatch(fake, {
      type: 'PICK_STATE',
      tabId: 102,
      frameId: 0,
      payload: { tabId: 102, enabled: true },
    });
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).not.toBeNull();
    expect(result.container.textContent).toContain('Pick 끄기');

    // 이전 탭(101)의 늦은 PICK_RESULT/PICK_STATE 는 폐기한다.
    const sentBefore = fake.sent.length;
    await dispatch(fake, {
      ...pickMessage([]),
      tabId: 101,
      payload: { ...pickMessage([]).payload, requestId: 'pick-late-101' },
    });
    await dispatch(fake, {
      type: 'PICK_STATE',
      tabId: 101,
      frameId: 0,
      payload: { tabId: 101, enabled: false },
    });
    expect(result.container.textContent).toContain('Pick 끄기');
    expect(
      fake.sent
        .slice(sentBefore)
        .some(
          (message) =>
            (message as { type?: string; payload?: { pickId?: string } }).type ===
              'EDIT_CONTEXT_REQUEST' &&
            (message as { payload?: { pickId?: string } }).payload?.pickId === 'pick-late-101',
        ),
    ).toBe(false);

    // 101 활성 + 102 배경 네비게이션은 101 selection 을 건드리지 않는다.
    await act(async () => {
      fake.activate(101);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await dispatch(fake, {
      ...pickMessage([]),
      tabId: 101,
      payload: { ...pickMessage([]).payload, requestId: 'pick-101-again' },
    });
    await dispatch(fake, {
      type: 'TAB_NAVIGATED',
      tabId: 102,
      frameId: 0,
      payload: { tabId: 102 },
    });
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).not.toBeNull();
  });

  it('moves 2D highlight on Breadcrumb layer click when rect is visible and skips invalid/offscreen/zero rects (AC-4·FR-11·E-14)', async () => {
    const { fake, result } = await renderApp();
    await dispatch(fake, pickMessage([]));
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: editContext('pick-1'),
    });

    const clickBreadcrumbLayer = async (name: string): Promise<void> => {
      const button = Array.from(
        result.container.querySelectorAll<HTMLButtonElement>(
          'nav[aria-label="컴포넌트 체인"] button',
        ),
      ).find((candidate) => candidate.textContent === name) as HTMLButtonElement;
      await act(async () => {
        button.click();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };

    const highlightMessages = () =>
      fake.sent.filter((message) => (message as { type?: string }).type === 'HIGHLIGHT_2D_NODE');

    const layerReactTarget = (name: string): ReactTarget => ({
      ...reactTarget,
      componentChain: [
        {
          name,
          isUserCode: true,
          location: { file: `/repo/src/${name}.tsx`, line: 1, column: 1, source: 'debugSource' },
        },
      ],
    });

    // 1. Visible rect → sends HIGHLIGHT_2D_NODE and updates edit target.
    await clickBreadcrumbLayer('Layer2');
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        ...editContext('pick-1'),
        viewportHeight: 800,
        rect: { x: 20, y: 30, width: 200, height: 60 },
        reactTarget: layerReactTarget('Layer2'),
      },
    });
    expect(highlightMessages()).toHaveLength(1);
    expect(highlightMessages()[0]).toEqual({
      type: 'HIGHLIGHT_2D_NODE',
      tabId: 7,
      payload: {
        tabId: 7,
        nodeId: 'Layer2',
        rect: { x: 20, y: 30, width: 200, height: 60 },
      },
    });
    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);

    // 2. Missing rect → skips highlight, keeps edit target switch.
    await clickBreadcrumbLayer('Layer2');
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        ...editContext('pick-1'),
        reactTarget: layerReactTarget('Layer2'),
      },
    });
    expect(highlightMessages()).toHaveLength(1);
    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);

    // 3. Offscreen rect → skips highlight, keeps edit target switch.
    await clickBreadcrumbLayer('Layer2');
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        ...editContext('pick-1'),
        viewportHeight: 800,
        rect: { x: 0, y: 900, width: 100, height: 40 },
        reactTarget: layerReactTarget('Layer2'),
      },
    });
    expect(highlightMessages()).toHaveLength(1);
    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);

    // 4. Zero-size rect → skips highlight, keeps edit target switch.
    await clickBreadcrumbLayer('Layer2');
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        ...editContext('pick-1'),
        viewportHeight: 800,
        rect: { x: 10, y: 10, width: 0, height: 40 },
        reactTarget: layerReactTarget('Layer2'),
      },
    });
    expect(highlightMessages()).toHaveLength(1);
    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);
  });

  it('sends snapshotNode without point on 3D edit and triggers refresh on SNAPSHOT_NODE_EVICTED (AC-05)', async () => {
    const { fake, result } = await renderApp();

    await dispatch(fake, {
      type: 'SNAPSHOT_3D_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        snapshotId: 'snap-100',
        snapshot: {
          mode: 'subtree-focus',
          nodes: [
            {
              nodeId: 'node-btn',
              componentName: 'ActionButton',
              depth: 1,
              rect: { x: 40, y: 80, width: 120, height: 36 },
              isOffscreen: false,
              isLibrary: false,
              isLibrarySource: 'heuristic',
              isHost: false,
              parentId: null,
              childIds: [],
              reactTarget,
            },
          ],
          wrapperClusters: [],
          portalGroupIds: [],
          viewport: { width: 1280, height: 720, devicePixelRatio: 1 },
          viewportOnlyBase: true,
          truncated: false,
          snapshotDirty: false,
        },
      },
    });

    // 3D 노드 선택
    const planeBtn = result.container.querySelector<HTMLButtonElement>('[data-node-id="node-btn"]');
    expect(planeBtn).not.toBeNull();
    await act(async () => {
      planeBtn?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const sentBeforeEdit = fake.sent.length;
    const editBtn = Array.from(result.container.querySelectorAll<HTMLButtonElement>('button')).find(
      (btn) => btn.textContent?.includes('이 층 편집'),
    );
    expect(editBtn).not.toBeNull();
    await act(async () => {
      editBtn?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const editReq = fake.sent
      .slice(sentBeforeEdit)
      .find((msg) => (msg as { type?: string }).type === 'EDIT_CONTEXT_REQUEST') as
      | { payload?: { pickId?: string; point?: unknown; snapshotNode?: unknown } }
      | undefined;
    expect(editReq).toBeDefined();
    expect(editReq?.payload?.point).toBeUndefined();
    expect(editReq?.payload?.snapshotNode).toEqual({
      snapshotId: 'snap-100',
      nodeId: 'node-btn',
    });

    // SNAPSHOT_NODE_EVICTED 수신 → 안내 메시지 표시 및 재수집 트리거
    const sentBeforeEvict = fake.sent.length;
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: {
        pickId: editReq?.payload?.pickId,
        ok: false,
        error: 'SNAPSHOT_NODE_EVICTED',
      },
    });

    expect(result.container.textContent).toContain('다시 수집합니다');
    const recaptureSent = fake.sent
      .slice(sentBeforeEvict)
      .some((msg) => (msg as { type?: string }).type === 'CAPTURE_3D_SNAPSHOT');
    expect(recaptureSent).toBe(true);
  });

  it('switches between 편집 and Playground modes while keeping the edit tree (AC-1)', async () => {
    const { fake, result } = await renderApp();
    await dispatch(fake, pickMessage([]));
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: editContext('pick-1'),
    });

    const main = result.container.querySelector('main');
    expect(main?.getAttribute('data-mode')).toBe('edit');
    expect(result.container.querySelector('[aria-label="편집 패널"]')).not.toBeNull();
    expect(result.container.querySelector('[aria-label="Playground 패널"]')).toBeNull();

    await act(async () => {
      buttonByText(result.container, 'Playground').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(main?.getAttribute('data-mode')).toBe('playground');
    expect(result.container.querySelector('[aria-label="Playground 패널"]')).not.toBeNull();
    expect(result.container.querySelector('[aria-label="편집 패널"]')).toBeNull();
    expect(result.container.querySelector('[aria-label="배치 큐"]')).toBeNull();
    // FR-1 — PickToolbar·notice 는 두 모드 공통.
    expect(result.container.querySelector('[aria-label="모드 전환"]')).not.toBeNull();
    const preview = result.container.querySelector(
      'textarea[aria-label="생성 프롬프트"]',
    ) as HTMLTextAreaElement | null;
    expect(preview?.value).toContain('/repo/src/Layer0.tsx');

    // AC-9 — 프리셋 변경·컨트롤 수정·복사 흐름에서 postChanges 가 호출되지 않는다.
    postChangesSpy.mockClear();
    await act(async () => {
      buttonByText(result.container, 'Compact Admin').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const widthInput = result.container.querySelector<HTMLInputElement>(
      'input[type="number"][aria-label="카드 최대 폭"]',
    );
    expect(widthInput).not.toBeNull();
    if (widthInput !== null) {
      setNumberInput(widthInput, '500');
    }
    expect(preview?.value).toContain('500px');
    await act(async () => {
      buttonByText(result.container, '프롬프트 복사').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(postChangesSpy).not.toHaveBeenCalled();

    await act(async () => {
      buttonByText(result.container, '편집').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(main?.getAttribute('data-mode')).toBe('edit');
    expect(result.container.querySelector('[aria-label="편집 패널"]')).not.toBeNull();
    expect(result.container.querySelector('[aria-label="Playground 패널"]')).toBeNull();
  });
});

describe('App — detached 3D window (INT-20261206-005147)', () => {
  const snapshot3DMessage = (tabId = 7) => ({
    type: 'SNAPSHOT_3D_RESULT',
    tabId,
    frameId: 0,
    payload: {
      snapshotId: 'snap-w',
      snapshot: {
        mode: 'subtree-focus',
        nodes: [
          {
            nodeId: 'node-btn',
            componentName: 'ActionButton',
            depth: 1,
            rect: { x: 40, y: 80, width: 120, height: 36 },
            isOffscreen: false,
            isLibrary: false,
            isLibrarySource: 'heuristic',
            isHost: false,
            parentId: null,
            childIds: [],
            reactTarget,
          },
        ],
        wrapperClusters: [],
        portalGroupIds: [],
        viewport: { width: 1280, height: 720, devicePixelRatio: 1 },
        viewportOnlyBase: true,
        truncated: false,
        snapshotDirty: false,
      },
    },
  });

  const openWindowResponder = (message: unknown): unknown => {
    const type = (message as { type?: string }).type;
    if (type === 'OPEN_DETACHED_3D_WINDOW') {
      return { kind: 'ok', popupWindowId: 500, reused: false };
    }
    if (type === 'QUERY_DETACHED_3D_WINDOW') {
      return { kind: 'ok', open: false };
    }
    return undefined;
  };

  const click = async (element: Element | null): Promise<void> => {
    await act(async () => {
      (element as HTMLButtonElement | null)?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  it('closes the overlay before opening the window and stops consuming snapshots (E-11·FR-05)', async () => {
    const { fake, result } = await renderApp(undefined, openWindowResponder);
    await dispatch(fake, snapshot3DMessage());
    await click(result.container.querySelector('[data-open-overlay]'));
    expect(
      result.container.querySelector('[data-open-overlay]')?.getAttribute('aria-pressed'),
    ).toBe('true');

    const sentBefore = fake.sent.length;
    await click(result.container.querySelector('[data-open-window]'));
    const messages = fake.sent
      .slice(sentBefore)
      .map((message) => message as Record<string, unknown>);
    const closeIndex = messages.findIndex(
      (message) =>
        message['type'] === 'TOGGLE_OVERLAY_MODE' &&
        (message['payload'] as { open?: boolean }).open === false,
    );
    const openIndex = messages.findIndex(
      (message) => message['type'] === 'OPEN_DETACHED_3D_WINDOW',
    );
    expect(closeIndex).toBeGreaterThanOrEqual(0);
    expect(openIndex).toBeGreaterThan(closeIndex);
    expect(messages[openIndex]).toMatchObject({
      payload: { tabId: 7, initialViewState: { containerMode: 'window' } },
    });

    expect(result.container.querySelector('[data-layer3d-window-placeholder]')).not.toBeNull();
    expect(result.container.querySelector('[data-layer3d-stage]')).toBeNull();

    // window 모드에서는 SidePanel 이 스냅샷을 적용하지 않는다.
    await dispatch(fake, snapshot3DMessage());
    expect(result.container.querySelector('[data-layer3d-stage]')).toBeNull();
  });

  it('returns to the SidePanel 3D view on DETACHED_3D_WINDOW_STATUS closed', async () => {
    const { fake, result } = await renderApp(undefined, openWindowResponder);
    await click(result.container.querySelector('[data-open-window]'));
    expect(result.container.querySelector('[data-layer3d-window-placeholder]')).not.toBeNull();

    await dispatch(fake, {
      type: 'DETACHED_3D_WINDOW_STATUS',
      payload: { tabId: 7, status: 'closed' },
    });
    expect(result.container.querySelector('[data-layer3d-window-placeholder]')).toBeNull();
    await dispatch(fake, snapshot3DMessage());
    expect(result.container.querySelector('[data-layer3d-stage]')).not.toBeNull();
  });

  it('syncs window mode from QUERY on mount (E-10)', async () => {
    const { result } = await renderApp(undefined, (message) =>
      (message as { type?: string }).type === 'QUERY_DETACHED_3D_WINDOW'
        ? { kind: 'ok', open: true, popupWindowId: 500 }
        : undefined,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.container.querySelector('[data-layer3d-window-placeholder]')).not.toBeNull();
  });

  it('re-queries on focus/visibilitychange in window mode and returns to sidepanel when the popup is gone (D1)', async () => {
    let popupOpen = true;
    const { fake, result } = await renderApp(undefined, (message) =>
      (message as { type?: string }).type === 'QUERY_DETACHED_3D_WINDOW'
        ? { kind: 'ok', open: popupOpen, ...(popupOpen ? { popupWindowId: 500 } : {}) }
        : undefined,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.container.querySelector('[data-layer3d-window-placeholder]')).not.toBeNull();

    // SW 유휴 중 창이 닫혀 'closed' 통지가 유실된 상황.
    popupOpen = false;
    const queries = () =>
      fake.sent.filter(
        (message) => (message as { type?: string }).type === 'QUERY_DETACHED_3D_WINDOW',
      ).length;
    const before = queries();
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(queries()).toBe(before + 1);
    expect(result.container.querySelector('[data-layer3d-window-placeholder]')).toBeNull();

    // sidepanel 모드에서는 focus 로 재조회하지 않는다.
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(queries()).toBe(before + 1);
  });

  it('does not capture from the SidePanel after a pick in window mode (D2)', async () => {
    const { fake, result } = await renderApp(undefined, openWindowResponder);
    await click(result.container.querySelector('[data-open-window]'));
    expect(result.container.querySelector('[data-layer3d-window-placeholder]')).not.toBeNull();

    const sentBefore = fake.sent.length;
    await dispatch(fake, pickMessage([]));
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: { ...editContext('pick-1'), viewportHeight: 800 },
    });
    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);
    expect(
      fake.sent
        .slice(sentBefore)
        .some((message) => (message as { type?: string }).type === 'CAPTURE_3D_SNAPSHOT'),
    ).toBe(false);
  });

  it('keeps activeTabId and the selection when the popup window tab activates (E-07 Pick guard regression)', async () => {
    const { fake, result } = await renderApp();
    await dispatch(fake, pickMessage([]));
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).not.toBeNull();

    await act(async () => {
      fake.activate(900, 2);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(result.container.querySelector('nav[aria-label="컴포넌트 체인"]')).not.toBeNull();

    // 원본 탭(7)의 Pick 결과는 계속 수용된다.
    await dispatch(fake, {
      ...pickMessage([]),
      payload: { ...pickMessage([]).payload, requestId: 'pick-after-popup' },
    });
    expect(fake.sent).toContainEqual(
      expect.objectContaining({
        type: 'EDIT_CONTEXT_REQUEST',
        tabId: 7,
        payload: expect.objectContaining({ pickId: 'pick-after-popup' }),
      }),
    );
  });

  it('turns LAYER3D_WINDOW_SELECTED edit requests into a snapshotNode EDIT_CONTEXT_REQUEST', async () => {
    const { fake } = await renderApp();
    const responses: unknown[] = [];
    const payload = snapshot3DMessage().payload;
    await act(async () => {
      for (const listener of fake.listeners) {
        listener(
          {
            type: 'LAYER3D_WINDOW_SELECTED',
            payload: {
              tabId: 7,
              nodeId: 'node-btn',
              edit: true,
              snapshotId: payload.snapshotId,
              snapshot: payload.snapshot,
            },
          },
          {},
          (response: unknown) => responses.push(response),
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(responses).toEqual([{ kind: 'ok' }]);
    expect(fake.sent).toContainEqual(
      expect.objectContaining({
        type: 'EDIT_CONTEXT_REQUEST',
        tabId: 7,
        payload: expect.objectContaining({
          snapshotNode: { snapshotId: 'snap-w', nodeId: 'node-btn' },
        }),
      }),
    );

    // 다른 탭 대상 요청은 거부한다.
    await act(async () => {
      for (const listener of fake.listeners) {
        listener(
          { type: 'LAYER3D_WINDOW_SELECTED', payload: { tabId: 8, nodeId: 'node-btn' } },
          {},
          (response: unknown) => responses.push(response),
        );
      }
    });
    expect(responses.at(-1)).toEqual({ kind: 'error' });
  });
});
