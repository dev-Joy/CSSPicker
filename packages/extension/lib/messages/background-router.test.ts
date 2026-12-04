import { RUNTIME_MESSAGE_TYPES } from '../constants';
import { describe, expect, it, vi } from 'vitest';
import {
  createFeatureListener,
  createFeatureRouter,
  onTabRemoved,
  type FeatureRouterDeps,
} from './background-router';
import { FEATURE_MESSAGE_TYPES } from './types';

const createDeps = (overrides: Partial<FeatureRouterDeps> = {}): FeatureRouterDeps => ({
  tabs: { sendMessage: vi.fn(async () => undefined) },
  broadcast: vi.fn(async () => undefined),
  ...overrides,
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
      RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB,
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
});
