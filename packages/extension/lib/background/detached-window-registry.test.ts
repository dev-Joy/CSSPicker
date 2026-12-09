import { describe, expect, it, vi } from 'vitest';
import { createDetachedWindowRegistry, parseDetachedWindowUrl } from './detached-window-registry';

const ORIGIN = 'chrome-extension://abcdefghijklmnop/';
const pageUrl = (query: string) =>
  `chrome-extension://abcdefghijklmnop/layer-3d-window.html${query}`;

describe('parseDetachedWindowUrl', () => {
  it('extracts tabId and optional windowId from the extension page url', () => {
    expect(parseDetachedWindowUrl(pageUrl('?tabId=12&windowId=3'), ORIGIN)).toEqual({
      tabId: 12,
      windowId: 3,
    });
    expect(parseDetachedWindowUrl(pageUrl('?tabId=12'), ORIGIN)).toEqual({ tabId: 12 });
  });

  it('rejects non-integer, negative, foreign origin and other pages', () => {
    expect(parseDetachedWindowUrl(pageUrl('?tabId=1.5'), ORIGIN)).toBeNull();
    expect(parseDetachedWindowUrl(pageUrl('?tabId=-4'), ORIGIN)).toBeNull();
    expect(parseDetachedWindowUrl(pageUrl('?tabId=abc'), ORIGIN)).toBeNull();
    expect(parseDetachedWindowUrl(pageUrl(''), ORIGIN)).toBeNull();
    expect(
      parseDetachedWindowUrl(
        'chrome-extension://otherextension/layer-3d-window.html?tabId=1',
        ORIGIN,
      ),
    ).toBeNull();
    expect(
      parseDetachedWindowUrl('chrome-extension://abcdefghijklmnop/sidepanel.html?tabId=1', ORIGIN),
    ).toBeNull();
    expect(parseDetachedWindowUrl('not a url', ORIGIN)).toBeNull();
  });
});

describe('detached window registry', () => {
  it('keeps one entry per target tab and looks up by popup window', () => {
    const registry = createDetachedWindowRegistry();
    registry.set({ targetTabId: 1, targetWindowId: 10, popupWindowId: 100, popupTabId: 1000 });
    registry.set({ targetTabId: 1, targetWindowId: 10, popupWindowId: 101, popupTabId: 1001 });

    expect(registry.get(1)?.popupWindowId).toBe(101);
    expect(registry.findByPopupWindow(100)).toBeUndefined();
    expect(registry.findByPopupWindow(101)?.targetTabId).toBe(1);
    expect(registry.isPopupTab(1001)).toBe(true);
    expect(registry.isPopupTab(1)).toBe(false);
  });

  it('removes by popup window and by target and updates the target window', () => {
    const registry = createDetachedWindowRegistry();
    registry.set({ targetTabId: 1, targetWindowId: 10, popupWindowId: 100 });
    registry.set({ targetTabId: 2, targetWindowId: 10, popupWindowId: 200 });

    registry.updateTargetWindow(1, 11);
    expect(registry.get(1)?.targetWindowId).toBe(11);

    expect(registry.removeByPopupWindow(100)?.targetTabId).toBe(1);
    expect(registry.get(1)).toBeUndefined();
    expect(registry.removeByTarget(2)?.popupWindowId).toBe(200);
    expect(registry.removeByTarget(2)).toBeUndefined();
  });

  it('recovers open windows from contexts and popup windows idempotently', async () => {
    const registry = createDetachedWindowRegistry();
    const getContexts = vi.fn(async () => [
      { documentUrl: pageUrl('?tabId=7&windowId=2'), windowId: 70, tabId: 700 },
      { documentUrl: 'chrome-extension://abcdefghijklmnop/sidepanel.html', windowId: 2 },
    ]);
    const getPopupWindows = vi.fn(async () => [
      { id: 80, tabs: [{ id: 800, url: pageUrl('?tabId=8') }] },
      { id: 71, tabs: [{ id: 701, url: pageUrl('?tabId=7') }] },
    ]);

    await registry.recover({ extensionOrigin: ORIGIN, getContexts, getPopupWindows });
    await registry.recover({ extensionOrigin: ORIGIN, getContexts, getPopupWindows });

    expect(registry.get(7)).toEqual({
      targetTabId: 7,
      targetWindowId: 2,
      popupWindowId: 70,
      popupTabId: 700,
    });
    expect(registry.get(8)?.popupWindowId).toBe(80);
    expect(registry.isPopupTab(800)).toBe(true);
  });

  it('tolerates failing recovery sources', async () => {
    const registry = createDetachedWindowRegistry();
    await registry.recover({
      extensionOrigin: ORIGIN,
      getContexts: async () => {
        throw new Error('unsupported');
      },
      getPopupWindows: async () => [{ id: 9, tabs: [{ id: 90, url: pageUrl('?tabId=9') }] }],
    });
    expect(registry.get(9)?.popupWindowId).toBe(9);
  });
});
