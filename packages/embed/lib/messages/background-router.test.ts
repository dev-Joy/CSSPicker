import { RUNTIME_MESSAGE_TYPES } from '../constants';
import { describe, expect, it, vi } from 'vitest';
import type { PreviewEmulationService, PreviewEmulationState } from '../debugger/preview-emulation';
import type { ForceHoverSession, HoverPinAttachResult } from '../hover-pin/chrome-debugger';
import {
  createFeatureListener,
  createFeatureRouter,
  isExtensionPageSender,
  onDebuggerDetach,
  onTabRemoved,
  onTabUpdated,
  type FeatureRouterDeps,
} from './background-router';
import { FEATURE_MESSAGE_TYPES } from './types';

const createDeps = (overrides: Partial<FeatureRouterDeps> = {}): FeatureRouterDeps => ({
  tabs: { sendMessage: vi.fn(async () => undefined) },
  broadcast: vi.fn(async () => undefined),
  ...overrides,
});

const createHover = (
  attach: (tabId: number, selector: string) => Promise<HoverPinAttachResult> = async () => ({
    ok: true,
  }),
): ForceHoverSession => ({
  attach: vi.fn(attach),
  release: vi.fn(async () => undefined),
  releaseAll: vi.fn(async () => undefined),
  activeTabIds: () => [],
  dispose: vi.fn(),
});

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const createPreviewEmulation = (): PreviewEmulationService => ({
  apply: vi.fn(async (tabId: number, next: PreviewEmulationState) => ({ tabId, ...next })),
  stateOf: vi.fn(() => ({ colorScheme: null, viewport: 'desktop' as const })),
  onTabNavigated: vi.fn(async () => undefined),
  onTabRemoved: vi.fn(),
  dispose: vi.fn(),
});

describe('feature background router', () => {
  it('forwards SidePanel commands to the top frame of the target tab', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);
    const payload = { tabId: 101, enabled: true };

    expect(router.handle({ type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, payload }, {})).toBe(
      true,
    );
    expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
      101,
      { type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, payload },
      { frameId: 0 },
    );
  });

  it('forwards ① PICK_REQUEST without leaking the routing tabId into the content payload', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);
    const payload = { requestId: 'r1', x: 10, y: 20 };

    expect(
      router.handle({ type: RUNTIME_MESSAGE_TYPES.PICK_REQUEST, tabId: 77, payload }, {}),
    ).toBe(true);
    expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
      77,
      { type: RUNTIME_MESSAGE_TYPES.PICK_REQUEST, payload },
      { frameId: 0 },
    );
  });

  it('relays content results with sender tabId/frameId preserved', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);
    const payload = { pickId: 'p1' };

    expect(
      router.handle(
        { type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT, payload },
        { tab: { id: 42 }, frameId: 3 },
      ),
    ).toBe(true);
    expect(deps.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload,
      tabId: 42,
      frameId: 3,
    });
  });

  it('relays ① PICK_RESULT to the SidePanel', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);

    expect(
      router.handle(
        { type: RUNTIME_MESSAGE_TYPES.PICK_RESULT, payload: { requestId: 'r1', ok: false } },
        { tab: { id: 9 }, frameId: 0 },
      ),
    ).toBe(true);
    expect(deps.broadcast).toHaveBeenCalledWith(
      expect.objectContaining({ type: RUNTIME_MESSAGE_TYPES.PICK_RESULT, tabId: 9, frameId: 0 }),
    );
  });

  it('never intercepts ① owned messages', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);
    for (const type of [
      RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST,
      RUNTIME_MESSAGE_TYPES.BRIDGE_SESSION,
      RUNTIME_MESSAGE_TYPES.PAIR_TOKEN,
      RUNTIME_MESSAGE_TYPES.TAB_REMOVED,
    ]) {
      expect(router.handle({ type }, { tab: { id: 1 } })).toBe(false);
    }
    expect(deps.tabs.sendMessage).not.toHaveBeenCalled();
    expect(deps.broadcast).not.toHaveBeenCalled();
  });

  it('ignores commands without a resolvable tabId and malformed messages', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);
    expect(router.handle({ type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, payload: {} }, {})).toBe(
      false,
    );
    expect(router.handle(null, {})).toBe(false);
    expect(router.handle('x', {})).toBe(false);
  });

  it('returns false from the chrome listener and still handles the message', () => {
    const deps = createDeps();
    const listener = createFeatureListener(createFeatureRouter(deps));
    const result = listener(
      { type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, payload: { tabId: 1, enabled: false } },
      {},
    );
    expect(result).toBe(false);
    expect(deps.tabs.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('clears tab state on tab removal', () => {
    const clearTabState = vi.fn();
    const router = createFeatureRouter(createDeps({ clearTabState }));
    onTabRemoved(12, router);
    expect(clearTabState).toHaveBeenCalledWith(12);
  });

  it('forwards stylesheet-clone hover pin to content (FR-09)', () => {
    const hover = createHover();
    const deps = createDeps({ hover });
    const router = createFeatureRouter(deps);
    const payload = {
      tabId: 101,
      enabled: true,
      mode: 'stylesheet-clone' as const,
      mountTokens: ['i-a'],
    };

    expect(router.handle({ type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, payload }, {})).toBe(true);
    expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
      101,
      { type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, payload },
      { frameId: 0 },
    );
    expect(hover.attach).not.toHaveBeenCalled();
  });

  it('attaches chrome-debugger on the first mount token and broadcasts the success', async () => {
    const hover = createHover();
    const deps = createDeps({ hover });
    const router = createFeatureRouter(deps);

    expect(
      router.handle(
        {
          type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
          payload: { tabId: 101, enabled: true, mode: 'chrome-debugger', mountTokens: ['i-a'] },
        },
        {},
      ),
    ).toBe(true);
    await flush();

    expect(hover.attach).toHaveBeenCalledWith(101, '[data-cp-mount~="i-a"]');
    expect(deps.tabs.sendMessage).not.toHaveBeenCalled();
    expect(deps.broadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
        payload: { appliedMode: 'chrome-debugger', tabId: 101 },
        tabId: 101,
      }),
    );
  });

  it('falls back to stylesheet-clone when chrome-debugger attach fails (E-05)', async () => {
    const hover = createHover(async () => ({ ok: false, reason: 'cdp-conflict' }));
    const deps = createDeps({ hover });
    const router = createFeatureRouter(deps);

    router.handle(
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        payload: { tabId: 101, enabled: true, mode: 'chrome-debugger', mountTokens: ['i-a'] },
      },
      {},
    );
    await flush();

    expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
      101,
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        payload: { tabId: 101, enabled: true, mode: 'stylesheet-clone', mountTokens: ['i-a'] },
      },
      { frameId: 0 },
    );
    expect(deps.broadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
        payload: { appliedMode: 'stylesheet-clone', fallbackReason: 'cdp-conflict', tabId: 101 },
      }),
    );
  });

  it('falls back with selector-not-found when mount tokens are missing', async () => {
    const hover = createHover();
    const deps = createDeps({ hover });
    const router = createFeatureRouter(deps);

    router.handle(
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        payload: { tabId: 7, enabled: true, mode: 'chrome-debugger' },
      },
      {},
    );
    await flush();

    expect(hover.attach).not.toHaveBeenCalled();
    expect(deps.broadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ fallbackReason: 'selector-not-found' }),
      }),
    );
  });

  it('releases the debugger and forwards disable on hover pin off', () => {
    const hover = createHover();
    const deps = createDeps({ hover });
    const router = createFeatureRouter(deps);
    const payload = { tabId: 5, enabled: false, mode: 'chrome-debugger' as const };

    router.handle({ type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, payload }, {});

    expect(hover.release).toHaveBeenCalledWith(5);
    expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
      5,
      { type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN, payload },
      { frameId: 0 },
    );
  });

  it('releases hover sessions on tab removal', () => {
    const hover = createHover();
    const router = createFeatureRouter(createDeps({ hover }));

    onTabRemoved(12, router);

    expect(hover.release).toHaveBeenCalledWith(12);
  });

  it('falls back to clone when an active debugger session detaches (E-05)', async () => {
    const hover = createHover();
    const deps = createDeps({ hover });
    const router = createFeatureRouter(deps);
    router.handle(
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        payload: { tabId: 9, enabled: true, mode: 'chrome-debugger', mountTokens: ['i-z'] },
      },
      {},
    );
    await flush();
    vi.mocked(deps.broadcast).mockClear();
    vi.mocked(deps.tabs.sendMessage).mockClear();

    onDebuggerDetach(9, 'canceled_by_user', router);

    expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
      9,
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        payload: { tabId: 9, enabled: true, mode: 'stylesheet-clone', mountTokens: ['i-z'] },
      },
      { frameId: 0 },
    );
    expect(deps.broadcast).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          appliedMode: 'stylesheet-clone',
          fallbackReason: 'debugger-detached',
        }),
      }),
    );
  });

  it('does not fall back on detach when the session was already released', async () => {
    const hover = createHover();
    const deps = createDeps({ hover });
    const router = createFeatureRouter(deps);
    router.handle(
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        payload: { tabId: 9, enabled: true, mode: 'chrome-debugger', mountTokens: ['i-z'] },
      },
      {},
    );
    await flush();
    router.handle(
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
        payload: { tabId: 9, enabled: false, mode: 'chrome-debugger' },
      },
      {},
    );
    vi.mocked(deps.broadcast).mockClear();
    vi.mocked(deps.tabs.sendMessage).mockClear();

    onDebuggerDetach(9, 'canceled_by_user', router);

    expect(deps.broadcast).not.toHaveBeenCalled();
    expect(deps.tabs.sendMessage).not.toHaveBeenCalled();
  });

  it('relays SET_HOVER_PIN_RESULT from content to the SidePanel', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);
    const payload = { appliedMode: 'stylesheet-clone' };

    expect(
      router.handle(
        { type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT, payload },
        { tab: { id: 3 }, frameId: 0 },
      ),
    ).toBe(true);
    expect(deps.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
      payload: { ...payload, tabId: 3 },
      tabId: 3,
      frameId: 0,
    });
  });

  it('releases the debugger session and clears tab state on navigation (NFR-05)', () => {
    const hover = createHover();
    const clearTabState = vi.fn();
    const deps = createDeps({ hover, clearTabState });
    const router = createFeatureRouter(deps);

    onTabUpdated(9, { status: 'loading' }, router);

    expect(hover.release).toHaveBeenCalledWith(9);
    expect(clearTabState).toHaveBeenCalledWith(9);
    // 이전 라우트 프리뷰 해제(SW→content) + SidePanel 목록 무효화 broadcast.
    expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
      9,
      { type: FEATURE_MESSAGE_TYPES.PREVIEW_CLEAR, payload: { tabId: 9 } },
      { frameId: 0 },
    );
    expect(deps.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.TAB_NAVIGATED,
      payload: { tabId: 9 },
      tabId: 9,
      frameId: 0,
    });
  });

  it('treats a url change as navigation and ignores unrelated updates (NFR-05)', () => {
    const hover = createHover();
    const router = createFeatureRouter(createDeps({ hover }));

    onTabUpdated(9, { status: 'complete' }, router);
    expect(hover.release).not.toHaveBeenCalled();

    onTabUpdated(9, { url: 'http://localhost:5173/next' }, router);
    expect(hover.release).toHaveBeenCalledWith(9);
  });

  it('relays PREVIEW_SET_RESULT with the sender tabId injected (E-14)', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);
    const payload = { changeId: 'c1', marked: 0, detached: true };

    expect(
      router.handle(
        { type: FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT, payload },
        { tab: { id: 8 }, frameId: 0 },
      ),
    ).toBe(true);
    expect(deps.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT,
      payload: { ...payload, tabId: 8 },
      tabId: 8,
      frameId: 0,
    });
  });

  it('relays PICK_STATE to the SidePanel with the sender tabId injected (NEW-07)', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);

    expect(
      router.handle(
        { type: FEATURE_MESSAGE_TYPES.PICK_STATE, payload: { enabled: false } },
        { tab: { id: 7 }, frameId: 0 },
      ),
    ).toBe(true);
    expect(deps.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.PICK_STATE,
      payload: { enabled: false, tabId: 7 },
      tabId: 7,
      frameId: 0,
    });
  });

  it('strips a spoofed PICK_STATE reason coming from content', () => {
    const deps = createDeps();
    const router = createFeatureRouter(deps);

    expect(
      router.handle(
        {
          type: FEATURE_MESSAGE_TYPES.PICK_STATE,
          payload: { enabled: false, reason: 'content-unavailable' },
        },
        { tab: { id: 7 }, frameId: 0 },
      ),
    ).toBe(true);
    expect(deps.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.PICK_STATE,
      payload: { enabled: false, tabId: 7 },
      tabId: 7,
      frameId: 0,
    });
  });

  it('reports content-unavailable when an enable command cannot reach the tab', async () => {
    const deps = createDeps({
      tabs: {
        sendMessage: vi.fn(async () => {
          throw new Error('no receiving end');
        }),
      },
    });
    const router = createFeatureRouter(deps);

    expect(
      router.handle(
        { type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, payload: { tabId: 101, enabled: true } },
        {},
      ),
    ).toBe(true);
    await flush();

    expect(deps.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.PICK_STATE,
      payload: { tabId: 101, enabled: false, reason: 'content-unavailable' },
      tabId: 101,
      frameId: 0,
    });
  });

  it('stays silent when a disable or non-pick command cannot reach the tab', async () => {
    const deps = createDeps({
      tabs: {
        sendMessage: vi.fn(async () => {
          throw new Error('no receiving end');
        }),
      },
    });
    const router = createFeatureRouter(deps);

    router.handle(
      { type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, payload: { tabId: 101, enabled: false } },
      {},
    );
    router.handle(
      { type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST, payload: { tabId: 101 } },
      {},
    );
    await flush();

    expect(deps.broadcast).not.toHaveBeenCalled();
  });

  describe('preview emulation (INT-20261210-222227)', () => {
    const previewPayload = {
      tabId: 101,
      colorScheme: 'dark' as const,
      viewport: 'mobile-390' as const,
    };

    it('applies SET_PREVIEW_EMULATION from an extension page (AC-05)', () => {
      const previewEmulation = createPreviewEmulation();
      const deps = createDeps({ previewEmulation });
      const router = createFeatureRouter(deps);

      expect(
        router.handle(
          {
            type: FEATURE_MESSAGE_TYPES.SET_PREVIEW_EMULATION,
            tabId: 101,
            payload: previewPayload,
          },
          {},
        ),
      ).toBe(true);
      expect(previewEmulation.apply).toHaveBeenCalledTimes(1);
      expect(previewEmulation.apply).toHaveBeenCalledWith(101, {
        colorScheme: 'dark',
        viewport: 'mobile-390',
      });
      expect(deps.tabs.sendMessage).not.toHaveBeenCalled();
    });

    it('rejects SET_PREVIEW_EMULATION from a content sender', () => {
      const previewEmulation = createPreviewEmulation();
      const router = createFeatureRouter(createDeps({ previewEmulation }));

      expect(
        router.handle(
          {
            type: FEATURE_MESSAGE_TYPES.SET_PREVIEW_EMULATION,
            tabId: 101,
            payload: previewPayload,
          },
          { tab: { id: 101 } },
        ),
      ).toBe(false);
      expect(previewEmulation.apply).not.toHaveBeenCalled();
    });

    it('rejects a malformed preview emulation payload', () => {
      const previewEmulation = createPreviewEmulation();
      const router = createFeatureRouter(createDeps({ previewEmulation }));

      expect(
        router.handle(
          {
            type: FEATURE_MESSAGE_TYPES.SET_PREVIEW_EMULATION,
            payload: { tabId: 101, colorScheme: 'dark', viewport: 'mobile-400' },
          },
          {},
        ),
      ).toBe(false);
      expect(previewEmulation.apply).not.toHaveBeenCalled();
    });

    it('broadcasts attach-failed when the preview service is not wired', () => {
      const deps = createDeps();
      const router = createFeatureRouter(deps);

      expect(
        router.handle(
          {
            type: FEATURE_MESSAGE_TYPES.SET_PREVIEW_EMULATION,
            tabId: 101,
            payload: previewPayload,
          },
          {},
        ),
      ).toBe(true);
      expect(deps.broadcast).toHaveBeenCalledWith({
        type: FEATURE_MESSAGE_TYPES.PREVIEW_EMULATION_RESULT,
        payload: { tabId: 101, colorScheme: null, viewport: 'desktop', error: 'attach-failed' },
        tabId: 101,
        frameId: 0,
      });
    });

    it('drops the tab preview state on tab removal (AC-07)', () => {
      const previewEmulation = createPreviewEmulation();
      const router = createFeatureRouter(createDeps({ previewEmulation }));

      onTabRemoved(12, router);

      expect(previewEmulation.onTabRemoved).toHaveBeenCalledTimes(1);
      expect(previewEmulation.onTabRemoved).toHaveBeenCalledWith(12);
    });

    it('keeps the emulation on navigation while hover is released (AC-08)', () => {
      const hover = createHover();
      const previewEmulation = createPreviewEmulation();
      const router = createFeatureRouter(createDeps({ hover, previewEmulation }));

      onTabUpdated(9, { status: 'loading' }, router);

      expect(hover.release).toHaveBeenCalledWith(9);
      expect(previewEmulation.onTabNavigated).toHaveBeenCalledTimes(1);
      expect(previewEmulation.onTabNavigated).toHaveBeenCalledWith(9);
      expect(previewEmulation.onTabRemoved).not.toHaveBeenCalled();
    });

    it('does not relay PREVIEW_EMULATION_RESULT from content to the SidePanel', () => {
      const deps = createDeps();
      const router = createFeatureRouter(deps);

      expect(
        router.handle(
          {
            type: FEATURE_MESSAGE_TYPES.PREVIEW_EMULATION_RESULT,
            payload: { tabId: 101, colorScheme: null, viewport: 'desktop' },
          },
          { tab: { id: 101 }, frameId: 0 },
        ),
      ).toBe(false);
      expect(deps.broadcast).not.toHaveBeenCalled();
    });
  });

  describe('extension page sender checks', () => {
    const RUNTIME_ID = 'ext-id';
    const ORIGIN = 'chrome-extension://ext-id/';
    const createSecureRouter = (deps: FeatureRouterDeps) =>
      createFeatureRouter({ ...deps, runtimeId: RUNTIME_ID, extensionOrigin: ORIGIN });

    it('classifies extension page senders', () => {
      expect(isExtensionPageSender({ id: RUNTIME_ID }, RUNTIME_ID, ORIGIN)).toBe(true);
      expect(
        isExtensionPageSender(
          { id: RUNTIME_ID, tab: { id: 5 }, url: 'http://localhost:5173/' },
          RUNTIME_ID,
          ORIGIN,
        ),
      ).toBe(false);
      expect(isExtensionPageSender({ id: 'other' }, RUNTIME_ID, ORIGIN)).toBe(false);
    });

    it('rejects tab-targeted commands from extension pages hosted in a tab', () => {
      const deps = createDeps();
      const router = createSecureRouter(deps);
      const tabbedPageSender = {
        id: RUNTIME_ID,
        tab: { id: 900 },
        frameId: 0,
        url: 'chrome-extension://ext-id/page.html',
      };
      const message = {
        type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE,
        payload: { tabId: 101, enabled: true },
      };

      expect(isExtensionPageSender(tabbedPageSender, RUNTIME_ID, ORIGIN)).toBe(true);
      expect(router.handle(message, tabbedPageSender)).toBe(false);
      expect(
        router.handle(
          {
            type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
            payload: {
              tabId: 101,
              enabled: true,
              mode: 'stylesheet-clone' as const,
              mountTokens: ['i-a'],
            },
          },
          tabbedPageSender,
        ),
      ).toBe(false);
      expect(deps.tabs.sendMessage).not.toHaveBeenCalled();

      expect(router.handle(message, { id: RUNTIME_ID })).toBe(true);
      expect(deps.tabs.sendMessage).toHaveBeenCalledWith(101, message, { frameId: 0 });
    });

    it('keeps relaying content results when sender checks are enabled', () => {
      const deps = createDeps();
      const router = createSecureRouter(deps);
      const payload = { changeId: 'c1', marked: 1, detached: false };
      expect(
        router.handle(
          { type: FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT, payload },
          { id: RUNTIME_ID, tab: { id: 42 }, frameId: 0, url: 'http://localhost:5173/' },
        ),
      ).toBe(true);
      expect(deps.broadcast).toHaveBeenCalledWith(
        expect.objectContaining({
          type: FEATURE_MESSAGE_TYPES.PREVIEW_SET_RESULT,
          payload: { ...payload, tabId: 42 },
          tabId: 42,
        }),
      );
    });

    it('drops messages from other extensions at the listener', () => {
      const deps = createDeps();
      const listener = createFeatureListener(createSecureRouter(deps), RUNTIME_ID);
      expect(
        listener(
          { type: FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE, payload: { tabId: 1, enabled: true } },
          { id: 'other' },
        ),
      ).toBe(false);
      expect(deps.tabs.sendMessage).not.toHaveBeenCalled();
    });
  });

  describe('agent preview routing (INT-20261215-143721)', () => {
    it('forwards AGENT_PREVIEW_SET and AGENT_PREVIEW_CLEAR to content top frame', () => {
      const deps = createDeps();
      const router = createFeatureRouter(deps);
      const setPayload = { tabId: 101, previewId: 'p1', variantId: 'v1', patches: [] };
      const clearPayload = { tabId: 101, previewId: 'p1' };

      expect(
        router.handle({ type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET, payload: setPayload }, {}),
      ).toBe(true);
      expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
        101,
        { type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET, payload: setPayload },
        { frameId: 0 },
      );

      expect(
        router.handle(
          { type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_CLEAR, payload: clearPayload },
          {},
        ),
      ).toBe(true);
      expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
        101,
        { type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_CLEAR, payload: clearPayload },
        { frameId: 0 },
      );
    });

    it('relays AGENT_PREVIEW_RESULT to SidePanel with tabId enrichment', () => {
      const deps = createDeps();
      const router = createFeatureRouter(deps);
      const payload = {
        previewId: 'p1',
        variantId: 'v1',
        matchedCount: 1,
        unmatchedTargets: [],
      };
      expect(
        router.handle(
          { type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_RESULT, payload },
          { tab: { id: 42 }, frameId: 0 },
        ),
      ).toBe(true);
      expect(deps.broadcast).toHaveBeenCalledWith({
        type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_RESULT,
        payload: { ...payload, tabId: 42 },
        tabId: 42,
        frameId: 0,
      });
    });

    it('sends AGENT_PREVIEW_CLEAR alongside PREVIEW_CLEAR on tab navigation (FR-03-3)', () => {
      const deps = createDeps();
      const router = createFeatureRouter(deps);
      router.onTabNavigated(101);

      expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
        101,
        { type: FEATURE_MESSAGE_TYPES.PREVIEW_CLEAR, payload: { tabId: 101 } },
        { frameId: 0 },
      );
      expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
        101,
        { type: FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_CLEAR, payload: { tabId: 101 } },
        { frameId: 0 },
      );
    });
  });

  describe('inline style preview routing (INT-20261218-123839 AC-10)', () => {
    it('forwards INLINE_STYLE_PREVIEW_SET and CLEAR to content top frame', () => {
      const deps = createDeps();
      const router = createFeatureRouter(deps);
      const setPayload = {
        tabId: 101,
        changeId: 'c1',
        declarations: [{ property: 'background-color', value: 'tomato' }],
        targets: { scope: 'instance', mountTokens: ['i-1'] },
      };
      const clearPayload = { tabId: 101, changeId: 'c1' };

      expect(
        router.handle(
          { type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET, payload: setPayload },
          {},
        ),
      ).toBe(true);
      expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
        101,
        { type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET, payload: setPayload },
        { frameId: 0 },
      );

      expect(
        router.handle(
          { type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR, payload: clearPayload },
          {},
        ),
      ).toBe(true);
      expect(deps.tabs.sendMessage).toHaveBeenCalledWith(
        101,
        { type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR, payload: clearPayload },
        { frameId: 0 },
      );
    });

    it('relays INLINE_STYLE_PREVIEW_RESULT to SidePanel with tabId enrichment', () => {
      const deps = createDeps();
      const router = createFeatureRouter(deps);
      const payload = { changeId: 'c1', applied: true, appliedCount: 2 };
      expect(
        router.handle(
          { type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT, payload },
          { tab: { id: 42 }, frameId: 0 },
        ),
      ).toBe(true);
      expect(deps.broadcast).toHaveBeenCalledWith({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: { ...payload, tabId: 42 },
        tabId: 42,
        frameId: 0,
      });
    });
  });
});
