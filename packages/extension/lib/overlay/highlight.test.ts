import { afterEach, describe, expect, it } from 'vitest';
import { createHighlight } from './highlight';
import { createOverlayHost } from './host';

afterEach(() => {
  document.getElementById('__csspicker_overlay_host__')?.remove();
});

describe('highlight', () => {
  it('renders a fixed box and label inside the shadow root', () => {
    const overlay = createOverlayHost(document);
    const highlight = createHighlight(document, overlay.shadow);
    highlight.show({ x: 10, y: 20, width: 100, height: 30 }, 'button.primary');

    const box = overlay.shadow.querySelector('[data-cp-highlight]') as HTMLElement;
    const label = overlay.shadow.querySelector('[data-cp-highlight-label]') as HTMLElement;
    expect(box.style.display).toBe('block');
    expect(box.style.transform).toBe('translate(10px, 20px)');
    expect(box.style.width).toBe('100px');
    expect(label.textContent).toBe('button.primary');

    highlight.hide();
    expect(box.style.display).toBe('none');
    expect(label.style.display).toBe('none');
  });

  it('hides for zero-sized rects', () => {
    const overlay = createOverlayHost(document);
    const highlight = createHighlight(document, overlay.shadow);
    highlight.show({ x: 0, y: 0, width: 0, height: 0 }, 'empty');
    const box = overlay.shadow.querySelector('[data-cp-highlight]') as HTMLElement;
    expect(box.style.display).toBe('none');
  });

  it('removes nodes on destroy', () => {
    const overlay = createOverlayHost(document);
    const highlight = createHighlight(document, overlay.shadow);
    highlight.destroy();
    expect(overlay.shadow.querySelector('[data-cp-highlight]')).toBeNull();
  });
});
