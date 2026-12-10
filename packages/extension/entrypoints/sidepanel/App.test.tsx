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

  it('sends snapshotNode without point on a 3D window edit and recaptures via SW on SNAPSHOT_NODE_EVICTED (AC-05)', async () => {
    const { fake, result } = await renderApp();

    // INT-20261209-165952 — SidePanel 은 3D 를 렌더하지 않으므로 별도 창의 '이 층 편집' 요청으로 시드한다.
    const responses: unknown[] = [];
    const sentBeforeEdit = fake.sent.length;
    await act(async () => {
      for (const listener of fake.listeners) {
        listener(
          {
            type: 'LAYER3D_WINDOW_SELECTED',
            payload: {
              tabId: 7,
              nodeId: 'node-btn',
              edit: true,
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
          },
          {},
          (response: unknown) => responses.push(response),
        );
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(responses).toEqual([{ kind: 'ok' }]);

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

    // SNAPSHOT_NODE_EVICTED 수신 → 3D 창 층 재선택 안내 표시 및 SW 경유 재캡처 요청(CAPTURE_3D_SNAPSHOT)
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

    expect(result.container.textContent).toContain('3D 스냅샷이 만료되었습니다');
    expect(result.container.textContent).toContain('3D 창에서 층을 다시 선택하세요');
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

  const windowButtons = (container: HTMLElement): HTMLButtonElement[] =>
    Array.from(container.querySelectorAll<HTMLButtonElement>('[data-layer3d-window-button]'));

  const sentOfType = (fake: FakeBrowser, type: string, from = 0): Record<string, unknown>[] =>
    fake.sent
      .slice(from)
      .map((message) => message as Record<string, unknown>)
      .filter((message) => message['type'] === type);

  it('renders only the 3D window button without an in-panel 3D view (AC-01·FR-01·FR-04)', async () => {
    const { fake, result } = await renderApp(undefined, openWindowResponder);
    const { container } = result;
    expect(container.querySelector('[data-scene-root]')).toBeNull();
    expect(container.querySelector('[data-layer-inspector]')).toBeNull();
    expect(container.querySelector('[data-open-overlay]')).toBeNull();
    expect(container.querySelector('[data-layer3d-window-placeholder]')).toBeNull();
    expect(container.textContent).not.toContain('별도 창에서 표시 중');
    expect(windowButtons(container)).toHaveLength(1);
    expect(windowButtons(container)[0]?.textContent).toBe('3D 뷰 열기');

    const sentBefore = fake.sent.length;
    await click(windowButtons(container)[0] ?? null);
    const opens = sentOfType(fake, 'OPEN_DETACHED_3D_WINDOW', sentBefore);
    expect(opens).toHaveLength(1);
    expect(opens[0]).toMatchObject({
      payload: { tabId: 7, initialViewState: { containerMode: 'window' } },
    });
    expect(windowButtons(container)[0]?.textContent).toBe('창으로 이동');
    expect(windowButtons(container)[0]?.getAttribute('data-window-open')).toBe('true');

    // FR-04 — SidePanel 은 3D 스냅샷을 렌더하지 않는다.
    await dispatch(fake, snapshot3DMessage());
    expect(container.querySelector('[data-layer3d-stage]')).toBeNull();
    expect(container.querySelector('[data-scene-root]')).toBeNull();
  });

  it('falls back to OPEN exactly once when FOCUS fails and skips OPEN when FOCUS succeeds (AC-02·E-01)', async () => {
    let focusKind = 'error';
    const { fake, result } = await renderApp(undefined, (message) => {
      const type = (message as { type?: string }).type;
      if (type === 'QUERY_DETACHED_3D_WINDOW') {
        return { kind: 'ok', open: true, popupWindowId: 500 };
      }
      if (type === 'FOCUS_DETACHED_3D_WINDOW') {
        return { kind: focusKind };
      }
      if (type === 'OPEN_DETACHED_3D_WINDOW') {
        return { kind: 'ok', popupWindowId: 501, reused: false };
      }
      return undefined;
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(windowButtons(result.container)[0]?.textContent).toBe('창으로 이동');

    const sentBefore = fake.sent.length;
    await click(windowButtons(result.container)[0] ?? null);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(sentOfType(fake, 'FOCUS_DETACHED_3D_WINDOW', sentBefore)).toHaveLength(1);
    expect(sentOfType(fake, 'OPEN_DETACHED_3D_WINDOW', sentBefore)).toHaveLength(1);
    expect(windowButtons(result.container)[0]?.textContent).toBe('창으로 이동');

    // 대조 — FOCUS 성공 시 OPEN 을 보내지 않는다.
    focusKind = 'ok';
    const sentBeforeOk = fake.sent.length;
    await click(windowButtons(result.container)[0] ?? null);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(sentOfType(fake, 'FOCUS_DETACHED_3D_WINDOW', sentBeforeOk)).toHaveLength(1);
    expect(sentOfType(fake, 'OPEN_DETACHED_3D_WINDOW', sentBeforeOk)).toHaveLength(0);
  });

  it('switches the button label on DETACHED_3D_WINDOW_STATUS open/closed', async () => {
    const { fake, result } = await renderApp(undefined, openWindowResponder);
    expect(windowButtons(result.container)[0]?.textContent).toBe('3D 뷰 열기');

    await dispatch(fake, {
      type: 'DETACHED_3D_WINDOW_STATUS',
      payload: { tabId: 7, status: 'open' },
    });
    expect(windowButtons(result.container)[0]?.textContent).toBe('창으로 이동');

    await dispatch(fake, {
      type: 'DETACHED_3D_WINDOW_STATUS',
      payload: { tabId: 7, status: 'closed' },
    });
    expect(windowButtons(result.container)[0]?.textContent).toBe('3D 뷰 열기');
    expect(windowButtons(result.container)[0]?.getAttribute('data-window-open')).toBe('false');
  });

  it('syncs the window-open label from QUERY on mount (E-10)', async () => {
    const { result } = await renderApp(undefined, (message) =>
      (message as { type?: string }).type === 'QUERY_DETACHED_3D_WINDOW'
        ? { kind: 'ok', open: true, popupWindowId: 500 }
        : undefined,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(windowButtons(result.container)[0]?.textContent).toBe('창으로 이동');
  });

  it('queries the window state once per mount/tab switch and not on focus/visibilitychange (AC-03·FR-03)', async () => {
    const { fake, result } = await renderApp(
      [
        { id: 7, url: 'http://localhost:5173/', active: true, windowId: 1 },
        { id: 8, url: 'http://localhost:5173/b', active: false, windowId: 1 },
      ],
      (message) =>
        (message as { type?: string }).type === 'QUERY_DETACHED_3D_WINDOW'
          ? { kind: 'ok', open: true, popupWindowId: 500 }
          : undefined,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(windowButtons(result.container)[0]?.textContent).toBe('창으로 이동');

    const queries = () => sentOfType(fake, 'QUERY_DETACHED_3D_WINDOW').length;
    const before = queries();
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(queries()).toBe(before);

    await act(async () => {
      fake.activate(8);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(queries()).toBe(before + 1);
  });

  it('does not capture 3D from the SidePanel after a pick (FR-04·D2)', async () => {
    const { fake, result } = await renderApp(undefined, openWindowResponder);

    const sentBefore = fake.sent.length;
    await dispatch(fake, pickMessage([]));
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: { ...editContext('pick-1'), viewportHeight: 800 },
    });
    expect(result.container.querySelectorAll('[data-change-id]')).toHaveLength(1);
    expect(sentOfType(fake, 'CAPTURE_3D_SNAPSHOT', sentBefore)).toHaveLength(0);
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

describe('App — preview emulation toggle (INT-20261210-222227)', () => {
  const previewButton = (container: HTMLElement, text: string): HTMLButtonElement => {
    const button = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[data-preview-emulation] button'),
    ).find((candidate) => candidate.textContent === text);
    if (button === undefined) {
      throw new Error(`preview button not found: ${text}`);
    }
    return button;
  };

  const previewLabels = (container: HTMLElement): (string | null)[] =>
    Array.from(container.querySelectorAll('[data-preview-emulation] button')).map(
      (button) => button.textContent,
    );

  const clickPreview = async (container: HTMLElement, text: string): Promise<void> => {
    await act(async () => {
      previewButton(container, text).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  const previewStatus = (container: HTMLElement): Element | null =>
    container.querySelector('[data-preview-emulation] [role="status"]');

  const sentPreview = (fake: FakeBrowser): Record<string, unknown>[] =>
    fake.sent
      .map((message) => message as Record<string, unknown>)
      .filter((message) => message['type'] === 'SET_PREVIEW_EMULATION');

  it('renders the four preview buttons in both edit and playground modes (AC-01)', async () => {
    const { result } = await renderApp();

    expect(previewLabels(result.container)).toEqual(['Light', 'Dark', 'Desktop', 'Mobile 390']);

    await act(async () => {
      buttonByText(result.container, 'Playground').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(previewLabels(result.container)).toEqual(['Light', 'Dark', 'Desktop', 'Mobile 390']);
  });

  it('sends SET_PREVIEW_EMULATION for the active tab on a Dark click (AC-01)', async () => {
    const { fake, result } = await renderApp();

    await clickPreview(result.container, 'Dark');

    expect(previewButton(result.container, 'Dark').getAttribute('aria-pressed')).toBe('true');
    expect(sentPreview(fake)).toContainEqual({
      type: 'SET_PREVIEW_EMULATION',
      tabId: 7,
      payload: { tabId: 7, colorScheme: 'dark', viewport: 'desktop' },
    });
  });

  it('reverts the toggle and shows one Korean error line on a cdp conflict (AC-06)', async () => {
    const { fake, result } = await renderApp();
    await clickPreview(result.container, 'Dark');

    await dispatch(fake, {
      type: 'PREVIEW_EMULATION_RESULT',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, colorScheme: null, viewport: 'desktop', error: 'cdp-conflict' },
    });

    expect(previewButton(result.container, 'Dark').getAttribute('aria-pressed')).toBe('false');
    const status = previewStatus(result.container);
    expect(status?.textContent).toBe('개발자 도구가 열려 있어 미리보기를 바꿀 수 없어요');
  });

  it('keeps the pressed state after a successful result', async () => {
    const { fake, result } = await renderApp();
    await clickPreview(result.container, 'Dark');

    await dispatch(fake, {
      type: 'PREVIEW_EMULATION_RESULT',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, colorScheme: 'dark', viewport: 'desktop' },
    });

    expect(previewButton(result.container, 'Dark').getAttribute('aria-pressed')).toBe('true');
    expect(previewStatus(result.container)).toBeNull();
  });

  it('shows the per-tab state and falls back to defaults on tab activation', async () => {
    const { fake, result } = await renderApp();
    await clickPreview(result.container, 'Dark');
    await dispatch(fake, {
      type: 'PREVIEW_EMULATION_RESULT',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, colorScheme: 'dark', viewport: 'desktop' },
    });

    await act(async () => {
      fake.activate(9);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(previewButton(result.container, 'Dark').getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      fake.activate(7);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(previewButton(result.container, 'Dark').getAttribute('aria-pressed')).toBe('true');
  });

  it('resets the display state when the preview tab is closed (FR-07)', async () => {
    const { fake, result } = await renderApp();
    await clickPreview(result.container, 'Dark');

    await dispatch(fake, { type: 'tab:removed', tabId: 7 });

    expect(previewButton(result.container, 'Dark').getAttribute('aria-pressed')).toBe('false');
    expect(previewButton(result.container, 'Desktop').getAttribute('aria-pressed')).toBe('true');
    expect(previewStatus(result.container)).toBeNull();
  });
});
