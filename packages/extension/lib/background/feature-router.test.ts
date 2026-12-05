import { describe, expect, it, vi } from 'vitest';
import type { ForceHoverSession } from '../hover-pin/chrome-debugger';
import { onTabUpdated } from '../messages/background-router';
import { createBackgroundFeatureRouter } from './feature-router';

const createHover = (): ForceHoverSession => ({
  attach: vi.fn(async () => ({ ok: true }) as const),
  release: vi.fn(async () => undefined),
  releaseAll: vi.fn(async () => undefined),
  activeTabIds: vi.fn(() => []),
  dispose: vi.fn(),
});

describe('createBackgroundFeatureRouter (F-04)', () => {
  it('wires clearTabState to release the hover session on SPA navigation', () => {
    const hover = createHover();
    const router = createBackgroundFeatureRouter({
      tabs: { sendMessage: vi.fn(async () => undefined) },
      broadcast: vi.fn(async () => undefined),
      hover,
    });

    onTabUpdated(9, { status: 'loading' }, router);

    // 라우터 기본 release + clearTabState 배선 release — 최소 1회 이상 실제로 해제된다.
    expect(hover.release).toHaveBeenCalledWith(9);
  });

  it('also clears tab state on URL-only navigation', () => {
    const hover = createHover();
    const router = createBackgroundFeatureRouter({
      tabs: { sendMessage: vi.fn(async () => undefined) },
      broadcast: vi.fn(async () => undefined),
      hover,
    });

    onTabUpdated(9, { url: 'http://localhost:5173/next' }, router);
    expect(hover.release).toHaveBeenCalledWith(9);
  });
});
