import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPickController } from './controller';
import { createOverlayHost } from './host';
import type { Highlight } from './highlight';

const createHighlightDouble = (): Highlight => ({
  show: vi.fn(),
  hide: vi.fn(),
  restore: vi.fn(),
  isVisible: vi.fn(() => false),
  destroy: vi.fn(),
});

afterEach(() => {
  document.getElementById('__csspicker_overlay_host__')?.remove();
  document.body.innerHTML = '';
});

describe('pick controller', () => {
  it('shows a highlight on pointermove and blocks + resolves clicks', () => {
    const button = document.createElement('button');
    document.body.append(button);
    const overlay = createOverlayHost(document);
    const highlight = createHighlightDouble();
    const onPick = vi.fn();
    const controller = createPickController({
      doc: document,
      overlay,
      highlight,
      onPick,
      elementAt: () => button,
    });

    controller.enable();
    document.dispatchEvent(
      new MouseEvent('pointermove', { clientX: 5, clientY: 7, bubbles: true }),
    );
    expect(highlight.show).toHaveBeenCalledTimes(1);

    const click = new MouseEvent('click', {
      clientX: 5,
      clientY: 7,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(onPick).toHaveBeenCalledWith({ x: 5, y: 7 });
    expect(controller.isActive()).toBe(false);

    // 비활성 상태에서는 페이지 클릭을 막지 않는다.
    const after = new MouseEvent('click', {
      clientX: 5,
      clientY: 7,
      bubbles: true,
      cancelable: true,
    });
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
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);
    expect(highlight.hide).toHaveBeenCalled();
  });

  it('never picks its own elements', () => {
    const stage = document.createElement('div');
    stage.setAttribute('data-cp-3d-stage', '');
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
    const click = new MouseEvent('click', {
      clientX: 1,
      clientY: 1,
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(onPick).not.toHaveBeenCalled();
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

    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.dispatchEvent(click);
    expect(onPick).not.toHaveBeenCalled();
  });
});
