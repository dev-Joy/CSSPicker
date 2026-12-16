import { act } from 'react';
import type { ReactTarget, StyleContext } from '@csspicker/shared';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { UUID_A } from '../../lib/testing/edit-item';
import { cleanupDom, render, type RenderResult } from '../../lib/testing/render';
import { App } from './App';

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

  it('restores the Pick toggle and prompts a reload when the tab has no content script (§6.4)', async () => {
    const { fake, result } = await renderApp();
    const pickButton = () =>
      Array.from(result.container.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Pick'),
      ) as HTMLButtonElement;

    await act(async () => {
      pickButton().click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(pickButton().getAttribute('aria-pressed')).toBe('true');

    await dispatch(fake, {
      type: 'PICK_STATE',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, enabled: false, reason: 'content-unavailable' },
    });

    expect(pickButton().getAttribute('aria-pressed')).toBe('false');
    expect(result.container.querySelector('main > p[role="status"]')?.textContent).toContain(
      '새로고침',
    );
  });

  it('keeps the notice empty on a plain PICK_STATE and ignores other tabs (§6.4)', async () => {
    const { fake, result } = await renderApp();
    const pickButton = () =>
      Array.from(result.container.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Pick'),
      ) as HTMLButtonElement;

    await act(async () => {
      pickButton().click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(pickButton().getAttribute('aria-pressed')).toBe('true');

    // 다른 탭(101)의 실패 보고는 폐기한다.
    await dispatch(fake, {
      type: 'PICK_STATE',
      tabId: 101,
      frameId: 0,
      payload: { tabId: 101, enabled: false, reason: 'content-unavailable' },
    });
    expect(pickButton().getAttribute('aria-pressed')).toBe('true');
    expect(result.container.querySelector('main > p[role="status"]')).toBeNull();

    // 사유 없는 종료 보고는 안내 문구를 남기지 않는다.
    await dispatch(fake, {
      type: 'PICK_STATE',
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, enabled: false },
    });
    expect(pickButton().getAttribute('aria-pressed')).toBe('false');
    expect(result.container.querySelector('main > p[role="status"]')).toBeNull();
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

  it('keeps activeTabId and the selection when another window tab activates (E-07 Pick guard regression)', async () => {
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

  it('renders the four preview buttons in the edit panel (AC-01)', async () => {
    const { result } = await renderApp();

    expect(previewLabels(result.container)).toEqual(['Light', 'Dark', 'Desktop', 'Mobile 390']);
    expect(result.container.querySelector('[aria-label="모드 전환"]')).toBeNull();
    expect(result.container.querySelector('main')?.hasAttribute('data-mode')).toBe(false);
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

describe('App — EditPanel send lock while sending (INT-20261216-151400 AC-3)', () => {
  // POST /changes 응답을 영원히 보류해 전송 in-flight(state.sending) 상태를 유지한다.
  const hangChanges = (posted: unknown[]) => (message: unknown) => {
    const record = message as Record<string, unknown>;
    if (
      record['type'] === 'csspicker:daemon-request' &&
      record['path'] === '/changes' &&
      record['method'] === 'POST'
    ) {
      posted.push(message);
      return new Promise(() => undefined);
    }
    return undefined;
  };

  const editPanelSend = (container: HTMLElement): HTMLButtonElement => {
    const button = Array.from(
      container.querySelectorAll<HTMLButtonElement>('section[aria-label="편집 패널"] button'),
    ).find((candidate) => candidate.textContent === 'Pending 일괄 전송');
    if (button === undefined) {
      throw new Error('edit panel send button not found');
    }
    return button;
  };

  const clickSend = async (container: HTMLElement): Promise<void> => {
    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  it('disables the dom_move EditPanel send button while a send is in flight', async () => {
    const posted: unknown[] = [];
    const { fake, result } = await renderApp(undefined, hangChanges(posted));
    await dispatch(fake, {
      type: 'DOM_MOVE_COMMITTED',
      tabId: 7,
      frameId: 0,
      payload: {
        moveId: UUID_A,
        mutation: {
          kind: 'dom_move',
          action: 'reorder',
          movedElementSource: null,
          referenceElementSource: null,
          newPosition: 'after',
          parentSelector: '#list',
          movedSelector: '#a',
          referenceSelector: '#b',
          fromIndex: 0,
          toIndex: 1,
        },
        pageUrl: 'http://localhost:5173/',
        title: 'App',
        historyCounts: { undoCount: 1, redoCount: 0 },
      },
    });
    expect(editPanelSend(result.container).disabled).toBe(false);

    await clickSend(result.container);

    expect(posted).toHaveLength(1);
    expect(editPanelSend(result.container).disabled).toBe(true);
  });

  it('disables the style EditPanel send button while a send is in flight', async () => {
    const posted: unknown[] = [];
    const { fake, result } = await renderApp(undefined, hangChanges(posted));
    await dispatch(fake, pickMessage([]));
    await dispatch(fake, {
      type: 'EDIT_CONTEXT_RESULT',
      tabId: 7,
      frameId: 0,
      payload: editContext('pick-1'),
    });
    const textarea = result.container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, '배경색 토마토로');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(editPanelSend(result.container).disabled).toBe(false);

    await clickSend(result.container);

    expect(posted).toHaveLength(1);
    expect(editPanelSend(result.container).disabled).toBe(true);
  });
});
