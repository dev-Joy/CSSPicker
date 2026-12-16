import { afterEach, describe, expect, it } from 'vitest';
import { createDropIndicator } from './drop-indicator';
import { createOverlayHost, OVERLAY_HOST_ID } from './host';

afterEach(() => {
  document.getElementById(OVERLAY_HOST_ID)?.remove();
});

describe('drop-indicator', () => {
  it('renders horizontal and vertical insertion lines inside the shadow root', () => {
    const overlay = createOverlayHost(document);
    const indicator = createDropIndicator(document, overlay.shadow);

    const el = overlay.shadow.querySelector('[data-cp-drop-indicator]') as HTMLElement | null;
    expect(el).not.toBeNull();
    expect(el?.style.display).toBe('none');

    indicator.show({ x: 10, y: 40, length: 200, orientation: 'horizontal' });
    expect(el?.style.display).toBe('block');
    expect(el?.style.width).toBe('200px');
    expect(el?.style.height).toBe('3px');

    indicator.show({ x: 50, y: 20, length: 80, orientation: 'vertical' });
    expect(el?.style.display).toBe('block');
    expect(el?.style.width).toBe('3px');
    expect(el?.style.height).toBe('80px');

    indicator.hide();
    expect(el?.style.display).toBe('none');

    indicator.destroy();
    expect(overlay.shadow.querySelector('[data-cp-drop-indicator]')).toBeNull();
  });

  it('hides when given zero or non-finite line lengths', () => {
    const overlay = createOverlayHost(document);
    const indicator = createDropIndicator(document, overlay.shadow);
    const el = overlay.shadow.querySelector('[data-cp-drop-indicator]') as HTMLElement;

    indicator.show({ x: 10, y: 20, length: 0, orientation: 'horizontal' });
    expect(el.style.display).toBe('none');

    indicator.show({ x: Number.NaN, y: 20, length: 100, orientation: 'horizontal' });
    expect(el.style.display).toBe('none');
  });
});
