import { afterEach, describe, expect, it, vi } from 'vitest';
import { asTrusted } from '../testing/trusted-event';
import { createPickController } from './controller';
import { createOverlayHost } from './host';
import type { Highlight } from './highlight';

const createHighlightDouble = (): Highlight => ({
  show: vi.fn(),
  hide: vi.fn(),
  destroy: vi.fn(),
});

const mockRect = (
  element: Element,
  rect: { left: number; top: number; width: number; height: number },
) =>
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    x: rect.left,
    y: rect.top,
    toJSON: () => ({}),
  });

const createWheelEvent = (init: WheelEventInit): WheelEvent => {
  const event = new WheelEvent('wheel', init);
  Object.defineProperty(event, 'altKey', {
    value: init.altKey === true,
    configurable: true,
  });
  return event;
};

const createFrameQueue = () => {
  let nextId = 1;
  const pending = new Map<number, () => void>();
  const all = new Map<number, () => void>();

  const requestFrame = vi.fn((callback: () => void): number => {
    const id = nextId++;
    pending.set(id, callback);
    all.set(id, callback);
    return id;
  });

  const cancelFrame = vi.fn((id: number): void => {
    pending.delete(id);
  });

  const flushAll = (): void => {
    const entries = Array.from(pending.entries());
    pending.clear();
    for (const [, callback] of entries) {
      callback();
    }
  };

  const forceRun = (id: number): void => {
    all.get(id)?.();
  };

  return {
    requestFrame,
    cancelFrame,
    flushAll,
    forceRun,
    pendingCount: () => pending.size,
  };
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.getElementById('__csspicker_overlay_host__')?.remove();
  document.body.innerHTML = '';
});

describe('pick controller', () => {
  it('shows a highlight on pointermove and blocks + resolves clicks', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementAt: () => button,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 5, clientY: 7, bubbles: true })),
    );
    expect(highlight.show).not.toHaveBeenCalled();
    frames.flushAll();
    expect(highlight.show).toHaveBeenCalledTimes(1);

    const click = asTrusted(
      new MouseEvent('click', {
        clientX: 5,
        clientY: 7,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(onPick).toHaveBeenCalledWith({ x: 5, y: 7 }, { source: 'chain', index: 0 });
    expect(controller.isActive()).toBe(false);

    // 비활성 상태에서는 페이지 클릭을 막지 않는다.
    const after = asTrusted(
      new MouseEvent('click', {
        clientX: 5,
        clientY: 7,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.dispatchEvent(after);
    expect(after.defaultPrevented).toBe(false);
  });

  it('cancels on Escape', () => {
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const onCancel = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      onCancel,
      elementAt: () => null,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })),
    );
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
    expect(highlight.hide).toHaveBeenCalled();
  });

  it('never picks its own elements', () => {
    const stage = document.createElement('div');
    stage.setAttribute('data-cp-overlay', '');
    document.body.append(stage);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementAt: () => stage,
    });

    controller.enable();
    const click = asTrusted(
      new MouseEvent('click', {
        clientX: 1,
        clientY: 1,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
    controller.destroy();
  });

  it('cleans up listeners and overlay on destroy', () => {
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementAt: () => document.body,
    });

    controller.enable();
    controller.destroy();
    expect(overlay.element.isConnected).toBe(false);
    expect(highlight.destroy).toHaveBeenCalledTimes(1);

    const click = asTrusted(new MouseEvent('click', { bubbles: true, cancelable: true }));
    document.dispatchEvent(click);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('coalesces multiple pointermove events within a single animation frame (AC-1)', () => {
    const button = document.createElement('button');
    button.id = 'cta';
    document.body.append(button);
    const rectSpy = mockRect(button, { left: 12, top: 24, width: 100, height: 40 });
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const elementAt = vi.fn((_x: number, _y: number) => button);
    const frames = createFrameQueue();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementAt,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 10, clientY: 20, bubbles: true })),
    );
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 30, clientY: 40, bubbles: true })),
    );
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 50, clientY: 60, bubbles: true })),
    );

    expect(frames.requestFrame).toHaveBeenCalledTimes(1);
    expect(elementAt).not.toHaveBeenCalled();
    expect(rectSpy).not.toHaveBeenCalled();
    expect(highlight.show).not.toHaveBeenCalled();

    frames.flushAll();

    expect(elementAt).toHaveBeenCalledTimes(1);
    expect(elementAt).toHaveBeenCalledWith(50, 60);
    expect(rectSpy).toHaveBeenCalledTimes(1);
    expect(highlight.show).toHaveBeenCalledTimes(1);
    expect(highlight.show).toHaveBeenCalledWith(
      { x: 12, y: 24, width: 100, height: 40 },
      'button#cta 100×40',
    );
    controller.destroy();
  });

  it('schedules and updates highlight across consecutive frames (AC-2)', () => {
    const first = document.createElement('button');
    first.id = 'first';
    const second = document.createElement('a');
    second.id = 'second';
    document.body.append(first, second);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const elementAt = vi.fn((x: number) => (x < 50 ? first : second));
    const frames = createFrameQueue();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementAt,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true })),
    );
    frames.flushAll();

    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 80, clientY: 20, bubbles: true })),
    );
    expect(frames.requestFrame).toHaveBeenCalledTimes(2);
    frames.flushAll();

    expect(highlight.show).toHaveBeenCalledTimes(2);
    expect(highlight.show).toHaveBeenNthCalledWith(1, expect.any(Object), 'button#first 0×0');
    expect(highlight.show).toHaveBeenNthCalledWith(2, expect.any(Object), 'a#second 0×0');
    controller.destroy();
  });

  it.each(['disable', 'destroy', 'click', 'Escape'] as const)(
    'cancels scheduled frame on %s and ignores stale callback (AC-3)',
    (trigger) => {
      const button = document.createElement('button');
      document.body.append(button);
      const overlay = createOverlayHost(document);
      const highlight = createHighlightDouble();
      const frames = createFrameQueue();
      const controller = createPickController({
        doc: document,
        overlay,
        highlight,
        onPick: vi.fn(),
        onCancel: vi.fn(),
        elementAt: () => button,
        requestFrame: frames.requestFrame,
        cancelFrame: frames.cancelFrame,
      });

      controller.enable();
      document.dispatchEvent(
        asTrusted(new MouseEvent('pointermove', { clientX: 15, clientY: 25, bubbles: true })),
      );
      expect(frames.requestFrame).toHaveBeenCalledTimes(1);
      const scheduledId = frames.requestFrame.mock.results[0]?.value as number;

      if (trigger === 'disable') {
        controller.disable();
      } else if (trigger === 'destroy') {
        controller.destroy();
      } else if (trigger === 'click') {
        document.dispatchEvent(
          asTrusted(
            new MouseEvent('click', {
              clientX: 15,
              clientY: 25,
              bubbles: true,
              cancelable: true,
            }),
          ),
        );
      } else {
        document.dispatchEvent(
          asTrusted(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
          ),
        );
      }

      expect(frames.cancelFrame).toHaveBeenCalledTimes(1);
      expect(frames.cancelFrame).toHaveBeenCalledWith(scheduledId);
      expect(frames.pendingCount()).toBe(0);

      // 취소 이후 잔여 콜백이 강제 실행되어도 하이라이트를 표시하지 않는다.
      frames.forceRun(scheduledId);
      expect(highlight.show).not.toHaveBeenCalled();
    },
  );

  it('does not leak previous pendingPoint across disable and re-enable (AC-3)', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementAt: () => button,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true })),
    );
    const staleId = frames.requestFrame.mock.results[0]?.value as number;

    controller.disable();
    controller.enable();

    // 재활성화 상태에서도 이전 세션의 취소된 콜백은 pendingPoint가 비어 있으므로 무시된다.
    frames.forceRun(staleId);
    expect(highlight.show).not.toHaveBeenCalled();
    expect(frames.pendingCount()).toBe(0);
    controller.destroy();
  });

  it('hides highlight when targetAt returns null or an excluded element (AC-4)', () => {
    const stage = document.createElement('div');
    stage.setAttribute('data-cp-overlay', '');
    document.body.append(stage);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    let currentTarget: Element | null = null;
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementAt: () => currentTarget,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 1, clientY: 1, bubbles: true })),
    );
    frames.flushAll();
    expect(highlight.hide).toHaveBeenCalledTimes(1);
    expect(highlight.show).not.toHaveBeenCalled();

    currentTarget = stage;
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 2, clientY: 2, bubbles: true })),
    );
    frames.flushAll();
    expect(highlight.hide).toHaveBeenCalledTimes(2);
    expect(highlight.show).not.toHaveBeenCalled();
    controller.destroy();
  });

  it('uses defaultView.requestAnimationFrame and cancelAnimationFrame by default (AC-4)', () => {
    const view = document.defaultView;
    expect(view).not.toBeNull();
    if (view === null) {
      return;
    }

    const button = document.createElement('button');
    document.body.append(button);
    const callbacks = new Map<number, FrameRequestCallback>();
    let nextId = 100;
    const rafSpy = vi
      .spyOn(view, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback): number => {
        const id = nextId++;
        callbacks.set(id, cb);
        return id;
      });
    const cafSpy = vi.spyOn(view, 'cancelAnimationFrame').mockImplementation((id: number) => {
      callbacks.delete(id);
    });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementAt: () => button,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true })),
    );
    expect(rafSpy).toHaveBeenCalledTimes(1);
    expect(highlight.show).not.toHaveBeenCalled();

    for (const cb of callbacks.values()) {
      cb(0);
    }
    callbacks.clear();
    expect(highlight.show).toHaveBeenCalledTimes(1);

    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    expect(rafSpy).toHaveBeenCalledTimes(2);
    controller.disable();
    expect(cafSpy).toHaveBeenCalledTimes(1);
    expect(cafSpy).toHaveBeenCalledWith(101);
    controller.destroy();
  });

  it('falls back to setTimeout(0)/clearTimeout when requestAnimationFrame is unavailable (AC-4)', () => {
    vi.useFakeTimers();
    const button = document.createElement('button');
    document.body.append(button);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const docWithoutView = new Proxy(document, {
      get(target, prop) {
        if (prop === 'defaultView') {
          return null;
        }
        const value: unknown = Reflect.get(target, prop, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    const controller = createPickController({
      doc: docWithoutView,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementAt: () => button,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 5, clientY: 5, bubbles: true })),
    );
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 15, clientY: 25, bubbles: true })),
    );
    expect(highlight.show).not.toHaveBeenCalled();

    vi.advanceTimersByTime(0);
    expect(highlight.show).toHaveBeenCalledTimes(1);

    // 예약 직후 disable() 호출 시 타이머가 취소되어 이후 시간이 흘러도 show가 호출되지 않는다.
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 30, clientY: 30, bubbles: true })),
    );
    controller.disable();
    vi.runAllTimers();
    expect(highlight.show).toHaveBeenCalledTimes(1);
    controller.destroy();
  });

  it('cycles ancestor layers with Alt+wheel (50px threshold, 40ms cooldown, sign reset, deltaX ignored, no-Alt passthrough) and ArrowUp/Down clamp (AC-1·NFR-5)', () => {
    const outer = document.createElement('section');
    outer.id = 'outer';
    const middle = document.createElement('div');
    middle.className = 'card primary extra';
    const leaf = document.createElement('button');
    leaf.id = 'leaf';
    outer.append(middle);
    middle.append(leaf);
    document.body.append(outer);

    const leafRect = mockRect(leaf, { left: 10, top: 10, width: 80, height: 30 });
    const middleRect = mockRect(middle, { left: 5, top: 5, width: 200, height: 120 });
    mockRect(outer, { left: 0, top: 0, width: 400, height: 300 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const onRequestLayerStack = vi.fn();
    let currentTime = 100;

    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      onRequestLayerStack,
      elementsAt: () => [leaf, middle, outer],
      now: () => currentTime,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    frames.flushAll();
    expect(highlight.show).toHaveBeenLastCalledWith(
      { x: 10, y: 10, width: 80, height: 30 },
      'button#leaf 80×30',
    );

    // 4px 미만 미세 이동은 재계산을 생략한다.
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 21, clientY: 21, bubbles: true })),
    );
    frames.flushAll();
    expect(leafRect).toHaveBeenCalledTimes(1);

    // Alt 없는 휠은 가로채지 않는다(E-5).
    const plainWheel = asTrusted(
      createWheelEvent({ deltaY: -100, altKey: false, bubbles: true, cancelable: true }),
    );
    document.dispatchEvent(plainWheel);
    expect(plainWheel.defaultPrevented).toBe(false);

    // deltaX만 있는 Alt+휠은 preventDefault는 하되 층 이동은 하지 않는다(E-6).
    const horizontalWheel = asTrusted(
      createWheelEvent({
        deltaX: 80,
        deltaY: 0,
        altKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.dispatchEvent(horizontalWheel);
    expect(horizontalWheel.defaultPrevented).toBe(true);
    expect(highlight.show).toHaveBeenCalledTimes(1);

    // 누적 50px 임계치 + 부호 반전 시 누적 리셋.
    document.dispatchEvent(
      asTrusted(createWheelEvent({ deltaY: -30, altKey: true, bubbles: true, cancelable: true })),
    );
    expect(highlight.show).toHaveBeenCalledTimes(1);
    // 부호 반전 → 이전 -30 리셋, +20만 누적 → 미달
    document.dispatchEvent(
      asTrusted(createWheelEvent({ deltaY: 20, altKey: true, bubbles: true, cancelable: true })),
    );
    expect(highlight.show).toHaveBeenCalledTimes(1);
    // 다시 -30 + -25 = -55 >= 50 → 부모(middle)로 1층 상향
    document.dispatchEvent(
      asTrusted(createWheelEvent({ deltaY: -30, altKey: true, bubbles: true, cancelable: true })),
    );
    document.dispatchEvent(
      asTrusted(createWheelEvent({ deltaY: -25, altKey: true, bubbles: true, cancelable: true })),
    );
    expect(highlight.show).toHaveBeenCalledTimes(2);
    expect(highlight.show).toHaveBeenLastCalledWith(
      { x: 5, y: 5, width: 200, height: 120 },
      'div.card.primary 200×120',
    );

    // 40ms 쿨다운 내 추가 휠은 무시된다.
    currentTime = 120;
    document.dispatchEvent(
      asTrusted(createWheelEvent({ deltaY: -60, altKey: true, bubbles: true, cancelable: true })),
    );
    expect(highlight.show).toHaveBeenCalledTimes(2);

    // 40ms 경과 후 휠 → outer로 상향.
    currentTime = 150;
    document.dispatchEvent(
      asTrusted(createWheelEvent({ deltaY: -60, altKey: true, bubbles: true, cancelable: true })),
    );
    expect(highlight.show).toHaveBeenCalledTimes(3);
    expect(highlight.show).toHaveBeenLastCalledWith(
      { x: 0, y: 0, width: 400, height: 300 },
      'section#outer 400×300',
    );

    // ArrowDown으로 middle로 하향, 그 아래 leaf, 다시 ArrowDown은 0으로 clamp.
    document.dispatchEvent(
      asTrusted(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      ),
    );
    expect(highlight.show).toHaveBeenLastCalledWith(
      { x: 5, y: 5, width: 200, height: 120 },
      'div.card.primary 200×120',
    );
    document.dispatchEvent(
      asTrusted(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      ),
    );
    expect(highlight.show).toHaveBeenLastCalledWith(
      { x: 10, y: 10, width: 80, height: 30 },
      'button#leaf 80×30',
    );
    const showCountAtLeaf = (highlight.show as ReturnType<typeof vi.fn>).mock.calls.length;
    document.dispatchEvent(
      asTrusted(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
      ),
    );
    expect(highlight.show).toHaveBeenCalledTimes(showCountAtLeaf);

    // ArrowUp 1회 → middle 확정 클릭 시 { source: 'chain', index: 1 } 전달.
    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })),
    );
    // 순환 중 추가 레이아웃 재측정 0회, MAIN 조회 0회(NFR-5).
    expect(leafRect).toHaveBeenCalledTimes(1);
    expect(middleRect).toHaveBeenCalledTimes(1);
    expect(onRequestLayerStack).not.toHaveBeenCalled();

    document.dispatchEvent(
      asTrusted(
        new MouseEvent('click', { clientX: 20, clientY: 20, bubbles: true, cancelable: true }),
      ),
    );
    expect(onPick).toHaveBeenCalledWith({ x: 20, y: 20 }, { source: 'chain', index: 1 });
    controller.destroy();
  });

  it('invalidates cache on scroll/resize and detaches wheel listener after disable (AC-9)', () => {
    const button = document.createElement('button');
    button.id = 'btn';
    document.body.append(button);
    const rectSpy = mockRect(button, { left: 10, top: 10, width: 50, height: 20 });
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementAt: () => button,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true })),
    );
    frames.flushAll();
    expect(rectSpy).toHaveBeenCalledTimes(1);

    // scroll 시 캐시 무효화 + 마지막 좌표 재계산 예약.
    document.dispatchEvent(new Event('scroll', { bubbles: true }));
    frames.flushAll();
    expect(rectSpy).toHaveBeenCalledTimes(2);

    // resize 시에도 캐시 무효화.
    window.dispatchEvent(new Event('resize'));
    frames.flushAll();
    expect(rectSpy).toHaveBeenCalledTimes(3);

    // Pick 종료 후 Alt+휠이 가로채지지 않아야 한다(AC-9).
    controller.disable();
    const wheelAfterDisable = asTrusted(
      createWheelEvent({ deltaY: -80, altKey: true, bubbles: true, cancelable: true }),
    );
    document.dispatchEvent(wheelAfterDisable);
    expect(wheelAfterDisable.defaultPrevented).toBe(false);

    controller.destroy();
  });

  it('ignores untrusted synthetic pointer/click/keydown/wheel/contextmenu events (AC-6)', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const onCancel = vi.fn();
    const onRequestLayerStack = vi.fn();

    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      onCancel,
      onRequestLayerStack,
      elementsAt: () => [button],
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 10, clientY: 10, bubbles: true }),
    );
    frames.flushAll();
    const wheel = createWheelEvent({
      deltaY: -100,
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(wheel);
    const contextMenu = new MouseEvent('contextmenu', {
      clientX: 10,
      clientY: 10,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(contextMenu);
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    const click = new MouseEvent('click', {
      clientX: 10,
      clientY: 10,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(click);

    expect(highlight.show).not.toHaveBeenCalled();
    expect(wheel.defaultPrevented).toBe(false);
    expect(contextMenu.defaultPrevented).toBe(false);
    expect(click.defaultPrevented).toBe(false);
    expect(onPick).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(onRequestLayerStack).not.toHaveBeenCalled();
    expect(controller.isActive()).toBe(true);
    expect(overlay.shadow.querySelector('[data-cp-layer-menu]')).toBeNull();

    controller.destroy();
  });

  it('opens layer menu on contextmenu, previews on hover, updates names, selects stack item, and closes on Escape/outside click (AC-2·Q3)', () => {
    const parent = document.createElement('div');
    parent.id = 'panel';
    const child = document.createElement('button');
    child.id = 'submit';
    parent.append(child);
    document.body.append(parent);
    mockRect(child, { left: 20, top: 20, width: 90, height: 32 });
    mockRect(parent, { left: 10, top: 10, width: 300, height: 150 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const onCancel = vi.fn();
    const onRequestLayerStack = vi.fn();

    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      onCancel,
      onRequestLayerStack,
      elementsAt: () => [child, parent],
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();

    // 우클릭 → 팝업 오픈 + LAYER_STACK_REQUEST 1회.
    const ctx = asTrusted(
      new MouseEvent('contextmenu', {
        clientX: 25,
        clientY: 25,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.dispatchEvent(ctx);
    expect(ctx.defaultPrevented).toBe(true);
    expect(onRequestLayerStack).toHaveBeenCalledTimes(1);
    const requestId = onRequestLayerStack.mock.calls[0]?.[0] as string;

    // MAIN 응답 도착 → 팝업 라벨 갱신 + componentNameCache 저장.
    controller.applyLayerStackNames(
      requestId,
      new Map([
        [0, 'SubmitButton'],
        [1, 'CheckoutPanel'],
      ]),
    );
    const menuItems = overlay.shadow.querySelectorAll<HTMLButtonElement>('[data-cp-layer-item]');
    expect(menuItems).toHaveLength(2);
    expect(menuItems[0]?.textContent).toBe('SubmitButton · button#submit 90×32');
    expect(menuItems[1]?.textContent).toBe('CheckoutPanel · div#panel 300×150');

    // 팝업 열림 중 ArrowUp은 무시된다(E-8).
    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })),
    );
    expect(highlight.show).not.toHaveBeenCalled();

    // 팝업 항목 호버 → 하이라이트 미리보기.
    menuItems[1]?.dispatchEvent(asTrusted(new MouseEvent('pointerenter', { bubbles: false })));
    expect(highlight.show).toHaveBeenLastCalledWith(
      { x: 10, y: 10, width: 300, height: 150 },
      'CheckoutPanel · div#panel 300×150',
    );

    // Escape → 팝업만 닫히고 Pick 모드는 유지된다(E-8).
    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })),
    );
    expect(overlay.shadow.querySelector('[data-cp-layer-menu]')).toBeNull();
    expect(controller.isActive()).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();

    // 이후 일반 호버/순환 시 캐시된 컴포넌트 이름이 라벨에 병기된다(Q3).
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 25, clientY: 25, bubbles: true })),
    );
    frames.flushAll();
    expect(highlight.show).toHaveBeenLastCalledWith(
      { x: 20, y: 20, width: 90, height: 32 },
      'SubmitButton · button#submit 90×32',
    );

    // 다시 우클릭 → 바깥 클릭으로 팝업만 닫힘(Pick 유지).
    document.dispatchEvent(
      asTrusted(
        new MouseEvent('contextmenu', {
          clientX: 25,
          clientY: 25,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    expect(overlay.shadow.querySelector('[data-cp-layer-menu]')).not.toBeNull();
    const outsideClick = asTrusted(
      new MouseEvent('click', { clientX: 500, clientY: 500, bubbles: true, cancelable: true }),
    );
    document.dispatchEvent(outsideClick);
    expect(outsideClick.defaultPrevented).toBe(true);
    expect(overlay.shadow.querySelector('[data-cp-layer-menu]')).toBeNull();
    expect(controller.isActive()).toBe(true);
    expect(onPick).not.toHaveBeenCalled();

    // 다시 우클릭 → 항목 클릭 시 { source: 'stack', index: 1 } 확정 + Pick 종료.
    document.dispatchEvent(
      asTrusted(
        new MouseEvent('contextmenu', {
          clientX: 25,
          clientY: 25,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    const secondItem =
      overlay.shadow.querySelectorAll<HTMLButtonElement>('[data-cp-layer-item]')[1];
    secondItem?.dispatchEvent(
      asTrusted(new MouseEvent('click', { bubbles: true, cancelable: true })),
    );
    expect(onPick).toHaveBeenCalledWith({ x: 25, y: 25 }, { source: 'stack', index: 1 });
    expect(controller.isActive()).toBe(false);

    controller.destroy();
  });

  it('measures 100 layer-cycling steps across 10 nested DOM layers within 16ms budget (NFR-1·AC-10)', () => {
    let parent: HTMLElement = document.body;
    const layers: HTMLElement[] = [];
    for (let depth = 1; depth <= 10; depth += 1) {
      const node = document.createElement('div');
      node.id = `layer-${depth}`;
      mockRect(node, {
        left: depth * 4,
        top: depth * 4,
        width: 400 - depth * 10,
        height: 300 - depth * 10,
      });
      parent.append(node);
      layers.push(node);
      parent = node;
    }
    const deepest = layers[layers.length - 1] as HTMLElement;

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick: vi.fn(),
      elementsAt: () => [deepest],
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 50, clientY: 50, bubbles: true })),
    );
    frames.flushAll();

    const samples: number[] = [];
    for (let i = 0; i < 100; i += 1) {
      const key = i % 2 === 0 ? 'ArrowUp' : 'ArrowDown';
      const start = performance.now();
      document.dispatchEvent(
        asTrusted(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })),
      );
      samples.push(performance.now() - start);
    }

    const maxMs = Math.max(...samples);
    const avgMs = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    expect(maxMs).toBeLessThanOrEqual(16);
    expect(avgMs).toBeLessThanOrEqual(16);

    controller.destroy();
  });

  it('re-resolves the chain at the click point when hover is not flushed yet (AC-1)', () => {
    const anchor = document.createElement('button');
    anchor.id = 'anchor';
    const far = document.createElement('button');
    far.id = 'far';
    document.body.append(anchor, far);
    mockRect(anchor, { left: 10, top: 10, width: 40, height: 40 });
    mockRect(far, { left: 490, top: 310, width: 40, height: 40 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementsAt: (x: number) => (x < 200 ? [anchor, document.body] : [far, document.body]),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    frames.flushAll();

    // rAF 미실행 상태에서 큰 이동 → 캐시는 이전 hover 좌표에 머문다.
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 500, clientY: 320, bubbles: true })),
    );
    expect(frames.pendingCount()).toBe(1);

    document.dispatchEvent(
      asTrusted(
        new MouseEvent('click', { clientX: 500, clientY: 320, bubbles: true, cancelable: true }),
      ),
    );
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith({ x: 500, y: 320 }, { source: 'chain', index: 0 });
    controller.destroy();
  });

  it('keeps the cached anchor point and index for a click within the move threshold (AC-2)', () => {
    const anchor = document.createElement('button');
    anchor.id = 'anchor';
    const stray = document.createElement('button');
    stray.id = 'stray';
    document.body.append(anchor, stray);
    mockRect(anchor, { left: 10, top: 10, width: 40, height: 40 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const elementsAt = vi.fn((_x: number, y: number) =>
      y === 22 ? [stray, document.body] : [anchor, document.body],
    );
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementsAt,
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    frames.flushAll();
    const callsAfterFlush = elementsAt.mock.calls.length;

    // 클릭 좌표가 다른 요소를 매핑하더라도 4px 미만이면 캐시 체인을 유지한다.
    document.dispatchEvent(
      asTrusted(
        new MouseEvent('click', { clientX: 20, clientY: 22, bubbles: true, cancelable: true }),
      ),
    );
    expect(onPick).toHaveBeenCalledWith({ x: 20, y: 20 }, { source: 'chain', index: 0 });
    expect(elementsAt).toHaveBeenCalledTimes(callsAfterFlush);
    controller.destroy();
  });

  it('preserves the cycled layer index for a click within the move threshold (AC-3)', () => {
    const outer = document.createElement('section');
    outer.id = 'outer';
    const middle = document.createElement('div');
    middle.id = 'middle';
    const leaf = document.createElement('button');
    leaf.id = 'leaf';
    outer.append(middle);
    middle.append(leaf);
    document.body.append(outer);
    mockRect(leaf, { left: 10, top: 10, width: 80, height: 30 });
    mockRect(middle, { left: 5, top: 5, width: 200, height: 120 });
    mockRect(outer, { left: 0, top: 0, width: 400, height: 300 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementsAt: () => [leaf, middle, outer],
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    frames.flushAll();
    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })),
    );

    document.dispatchEvent(
      asTrusted(
        new MouseEvent('click', { clientX: 21, clientY: 21, bubbles: true, cancelable: true }),
      ),
    );
    expect(onPick).toHaveBeenCalledWith({ x: 20, y: 20 }, { source: 'chain', index: 1 });
    controller.destroy();
  });

  it('re-resolves the chain and resets the index when the click moves beyond the threshold (AC-4)', () => {
    const outer = document.createElement('section');
    outer.id = 'outer';
    const middle = document.createElement('div');
    middle.id = 'middle';
    const leaf = document.createElement('button');
    leaf.id = 'leaf';
    outer.append(middle);
    middle.append(leaf);
    document.body.append(outer);
    const far = document.createElement('button');
    far.id = 'far';
    document.body.append(far);
    mockRect(leaf, { left: 10, top: 10, width: 80, height: 30 });
    mockRect(middle, { left: 5, top: 5, width: 200, height: 120 });
    mockRect(outer, { left: 0, top: 0, width: 400, height: 300 });
    mockRect(far, { left: 90, top: 90, width: 60, height: 60 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementsAt: (x: number) => (x >= 100 ? [far, document.body] : [leaf, middle, outer]),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    frames.flushAll();
    document.dispatchEvent(
      asTrusted(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true })),
    );

    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 100, clientY: 100, bubbles: true })),
    );
    expect(frames.pendingCount()).toBe(1);
    document.dispatchEvent(
      asTrusted(
        new MouseEvent('click', { clientX: 100, clientY: 100, bubbles: true, cancelable: true }),
      ),
    );
    expect(onPick).toHaveBeenCalledWith({ x: 100, y: 100 }, { source: 'chain', index: 0 });
    controller.destroy();
  });

  it('treats a click at exactly the threshold distance as beyond it (AC-5 · E-1)', () => {
    const anchor = document.createElement('button');
    anchor.id = 'anchor';
    const boundary = document.createElement('button');
    boundary.id = 'boundary';
    document.body.append(anchor, boundary);
    mockRect(anchor, { left: 10, top: 10, width: 40, height: 40 });
    mockRect(boundary, { left: 24, top: 10, width: 40, height: 40 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementsAt: (x: number) => (x >= 24 ? [boundary, document.body] : [anchor, document.body]),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    frames.flushAll();

    // 정확히 4px — strict `<` 불성립이므로 클릭 좌표로 재해석한다.
    document.dispatchEvent(
      asTrusted(
        new MouseEvent('click', { clientX: 24, clientY: 20, bubbles: true, cancelable: true }),
      ),
    );
    expect(onPick).toHaveBeenCalledWith({ x: 24, y: 20 }, { source: 'chain', index: 0 });
    controller.destroy();
  });

  it('skips the pick but stays active when re-resolving finds no candidate (AC-5 · E-2)', () => {
    const anchor = document.createElement('button');
    anchor.id = 'anchor';
    document.body.append(anchor);
    mockRect(anchor, { left: 10, top: 10, width: 40, height: 40 });

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementsAt: (x: number) => (x < 200 ? [anchor, document.body] : []),
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });

    controller.enable();
    document.dispatchEvent(
      asTrusted(new MouseEvent('pointermove', { clientX: 20, clientY: 20, bubbles: true })),
    );
    frames.flushAll();

    const click = asTrusted(
      new MouseEvent('click', { clientX: 500, clientY: 500, bubbles: true, cancelable: true }),
    );
    document.dispatchEvent(click);
    expect(onPick).not.toHaveBeenCalled();
    expect(controller.isActive()).toBe(true);
    expect(click.defaultPrevented).toBe(true);
    controller.destroy();
  });
});

describe('pick controller — own panel passthrough (INT-20261224-223232)', () => {
  // 단언 실패 시에도 document 리스너가 다음 테스트로 새지 않도록 afterEach 에서 정리한다.
  let destroyController: (() => void) | null = null;
  afterEach(() => {
    destroyController?.();
    destroyController = null;
  });

  const setup = () => {
    const wrapper = document.createElement('div');
    wrapper.id = 'wrapper';
    const pageButton = document.createElement('button');
    pageButton.id = 'page';
    wrapper.append(pageButton);
    const panelHost = document.createElement('div');
    panelHost.setAttribute('data-cp-overlay', '');
    const panelShadow = panelHost.attachShadow({ mode: 'open' });
    const panelButton = document.createElement('button');
    const panelInput = document.createElement('input');
    panelShadow.append(panelButton, panelInput);
    document.body.append(wrapper, panelHost);

    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const frames = createFrameQueue();
    const onPick = vi.fn();
    const onCancel = vi.fn();
    const onRequestLayerStack = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      onCancel,
      onRequestLayerStack,
      // 패널 뒤에 페이지 요소가 있는 상황.
      elementsAt: () => [panelHost, pageButton],
      requestFrame: frames.requestFrame,
      cancelFrame: frames.cancelFrame,
    });
    destroyController = () => controller.destroy();
    controller.enable();
    return {
      pageButton,
      panelHost,
      panelButton,
      panelInput,
      overlay,
      highlight,
      frames,
      onPick,
      onCancel,
      onRequestLayerStack,
      controller,
    };
  };

  const mouse = (type: string, x: number, y: number): MouseEvent =>
    asTrusted(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true }));

  const key = (name: string): KeyboardEvent =>
    asTrusted(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, composed: true }),
    );

  it.each([
    ['U-1 마우스 좌표', 40, 50],
    ['U-2 키보드 합성 좌표', 0, 0],
  ] as const)('lets a panel click through without picking (%s)', (_name, x, y) => {
    const { panelHost, onPick, controller } = setup();
    const onPanelClick = vi.fn();
    panelHost.addEventListener('click', onPanelClick);

    const click = mouse('click', x, y);
    panelHost.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(false);
    expect(onPanelClick).toHaveBeenCalledTimes(1);
    expect(onPick).not.toHaveBeenCalled();
    expect(controller.isActive()).toBe(true);
  });

  it('still intercepts and picks on a page element click (U-3)', () => {
    const { pageButton, onPick } = setup();
    const click = mouse('click', 40, 50);
    pageButton.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('clears the highlight once when the pointer enters the panel (U-4)', () => {
    const { pageButton, panelHost, highlight, frames } = setup();
    pageButton.dispatchEvent(mouse('pointermove', 40, 50));
    frames.flushAll();
    expect(highlight.show).toHaveBeenCalledTimes(1);
    const hideCount = vi.mocked(highlight.hide).mock.calls.length;

    panelHost.dispatchEvent(mouse('pointermove', 60, 70));
    panelHost.dispatchEvent(mouse('pointermove', 80, 90));
    frames.flushAll();
    expect(highlight.hide).toHaveBeenCalledTimes(hideCount + 1);
    expect(highlight.show).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new Event('scroll', { bubbles: true }));
    expect(frames.pendingCount()).toBe(0);
  });

  it('cancels a pending hover frame when the pointer enters the panel (U-5)', () => {
    const { pageButton, panelHost, highlight, frames } = setup();
    pageButton.dispatchEvent(mouse('pointermove', 40, 50));
    expect(frames.pendingCount()).toBe(1);

    panelHost.dispatchEvent(mouse('pointermove', 60, 70));
    expect(frames.pendingCount()).toBe(0);
    frames.flushAll();
    expect(highlight.show).not.toHaveBeenCalled();
  });

  it('does not open the layer menu on panel contextmenu (U-6)', () => {
    const { panelHost, overlay, onRequestLayerStack } = setup();
    const contextMenu = mouse('contextmenu', 40, 50);
    panelHost.dispatchEvent(contextMenu);

    expect(contextMenu.defaultPrevented).toBe(false);
    expect(overlay.shadow.querySelector('[data-cp-layer-menu]')).toBeNull();
    expect(onRequestLayerStack).not.toHaveBeenCalled();
  });

  it('only closes the open layer menu on a panel click (U-7)', () => {
    const { pageButton, panelHost, overlay, onPick, controller } = setup();
    pageButton.dispatchEvent(mouse('contextmenu', 40, 50));
    expect(overlay.shadow.querySelector('[data-cp-layer-menu]')).not.toBeNull();

    const click = mouse('click', 60, 70);
    panelHost.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(overlay.shadow.querySelector('[data-cp-layer-menu]')).toBeNull();
    expect(onPick).not.toHaveBeenCalled();
    expect(controller.isActive()).toBe(true);
  });

  it('keeps arrow keys native in panel inputs (U-8)', () => {
    const { pageButton, panelInput, highlight, frames } = setup();
    pageButton.dispatchEvent(mouse('pointermove', 40, 50));
    frames.flushAll();

    for (const name of ['ArrowUp', 'ArrowDown']) {
      const event = key(name);
      panelInput.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(highlight.show).toHaveBeenCalledTimes(1);
  });

  it('keeps layer cycling while a panel button has focus (U-9)', () => {
    const { pageButton, panelButton, highlight, frames } = setup();
    pageButton.dispatchEvent(mouse('pointermove', 40, 50));
    frames.flushAll();

    const event = key('ArrowUp');
    panelButton.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(highlight.show).toHaveBeenLastCalledWith(expect.any(Object), 'div#wrapper 0×0');
  });

  it('cancels on Escape from a panel input (U-10)', () => {
    const { panelInput, onCancel, controller } = setup();
    panelInput.dispatchEvent(key('Escape'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
  });

  it('ignores Escape during IME composition (INT-20261224-130821 U-7)', () => {
    const { panelInput, onCancel, controller } = setup();
    const event = asTrusted(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
        composed: true,
        isComposing: true,
      }),
    );
    panelInput.dispatchEvent(event);
    expect(onCancel).not.toHaveBeenCalled();
    expect(controller.isActive()).toBe(true);
    expect(event.defaultPrevented).toBe(false);
  });
});
