import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Highlight } from './highlight';
import { createSelectionHighlight, type SelectionHighlight } from './selection-highlight';

const RECT = { x: 10, y: 20, width: 100, height: 30 };

let frames: Map<number, FrameRequestCallback>;
let nextFrameId: number;
let highlight: Highlight;
let selection: SelectionHighlight;
let element: HTMLElement;
let measure: ReturnType<typeof vi.fn>;
let resizeCallback: (() => void) | null;
let disconnect: ReturnType<typeof vi.fn>;
let originalResizeObserver: unknown;

const flushFrames = (): void => {
  const pending = [...frames.values()];
  frames.clear();
  for (const callback of pending) {
    callback(0);
  }
};

const moveTo = (y: number): void => {
  measure.mockReturnValue(new DOMRect(RECT.x, y, RECT.width, RECT.height));
};

beforeEach(() => {
  frames = new Map();
  nextFrameId = 1;
  resizeCallback = null;
  disconnect = vi.fn();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    const id = nextFrameId;
    nextFrameId += 1;
    frames.set(id, callback);
    return id as never;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    frames.delete(id as never);
  });
  const view = window as unknown as { ResizeObserver: unknown };
  originalResizeObserver = view.ResizeObserver;
  view.ResizeObserver = class {
    observe = vi.fn();
    disconnect = disconnect;
    constructor(callback: () => void) {
      resizeCallback = callback;
    }
  };

  element = document.createElement('div');
  element.id = 'target';
  document.body.append(element);
  measure = vi.fn();
  element.getBoundingClientRect = measure as never;
  moveTo(RECT.y);
  highlight = { show: vi.fn(), hide: vi.fn(), destroy: vi.fn() };
  selection = createSelectionHighlight(document, highlight);
});

afterEach(() => {
  selection.destroy();
  vi.restoreAllMocks();
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = originalResizeObserver;
  document.body.innerHTML = '';
});

describe('createSelectionHighlight (U-5)', () => {
  it('shows the tracked element immediately with the default label', () => {
    selection.track(element);
    expect(highlight.show).toHaveBeenCalledWith(RECT, 'div#target 100×30');
  });

  it('re-measures at most once per frame on scroll, resize, element resize and refresh', () => {
    selection.track(element);
    moveTo(5);
    document.dispatchEvent(new Event('scroll'));
    document.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    resizeCallback?.();
    selection.refresh();
    expect(frames.size).toBe(1);
    expect(highlight.show).toHaveBeenCalledTimes(1);

    flushFrames();
    expect(highlight.show).toHaveBeenCalledTimes(2);
    expect(highlight.show).toHaveBeenLastCalledWith({ ...RECT, y: 5 }, 'div#target 100×30');
  });

  it('moves only while the expected element is tracked (INT-20261225-011031)', () => {
    const other = document.createElement('div');
    document.body.append(other);
    selection.track(element);
    selection.move(other, element);
    expect(highlight.show).toHaveBeenCalledTimes(1);
    selection.move(element, other);
    expect(highlight.show).toHaveBeenCalledTimes(2);
  });

  it('hides when the tracked element is detached', () => {
    selection.track(element);
    element.remove();
    selection.refresh();
    flushFrames();
    expect(highlight.hide).toHaveBeenCalledTimes(1);
    expect(highlight.show).toHaveBeenCalledTimes(1);
  });

  it('ignores refresh but hides on scroll when only a rect is shown', () => {
    selection.track(element);
    selection.showRect(RECT, 'Layer0');
    expect(highlight.show).toHaveBeenLastCalledWith(RECT, 'Layer0');
    selection.refresh();
    expect(frames.size).toBe(0);
    expect(highlight.hide).not.toHaveBeenCalled();

    document.dispatchEvent(new Event('scroll'));
    expect(highlight.hide).toHaveBeenCalledTimes(1);
  });

  it('releases listeners, the observer and the pending frame on hide', () => {
    selection.track(element);
    selection.refresh();
    selection.hide();
    expect(frames.size).toBe(0);
    expect(disconnect).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    selection.refresh();
    expect(frames.size).toBe(0);
    expect(highlight.hide).toHaveBeenCalledTimes(1);
  });
});
