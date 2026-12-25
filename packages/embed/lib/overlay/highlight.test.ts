import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHighlight } from './highlight';
import { createOverlayHost } from './host';

afterEach(() => {
  vi.restoreAllMocks();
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

  const labelStyleOf = (shadow: ShadowRoot): string =>
    shadow.querySelector('[data-cp-highlight-label]')?.getAttribute('style') ?? '';

  it('distinguishes hover and selected by border, outline, attribute and label prefix (U-1)', () => {
    const overlay = createOverlayHost(document);
    const rect = { x: 10, y: 60, width: 100, height: 30 };
    createHighlight(document, overlay.shadow).show(rect, 'div 100×30');
    createHighlight(document, overlay.shadow, 'selected').show(rect, 'div 100×30');

    const boxStyle = (variant: string): string =>
      overlay.shadow.querySelector(`[data-cp-highlight="${variant}"]`)?.getAttribute('style') ?? '';
    const labelText = (variant: string): string | null | undefined =>
      overlay.shadow.querySelector(`[data-cp-highlight-label="${variant}"]`)?.textContent;
    expect(boxStyle('hover')).toContain('2px dashed #2563eb');
    expect(boxStyle('selected')).toContain('3px solid #c2410c');
    for (const variant of ['hover', 'selected']) {
      expect(boxStyle(variant)).toContain('0 0 0 1px rgba(255, 255, 255, 0.85)');
      expect(boxStyle(variant)).toContain('pointer-events: none');
    }
    expect(labelText('hover')).toBe('div 100×30');
    expect(labelText('selected')).toBe('선택됨 · div 100×30');
  });

  it('wraps the 12px label instead of truncating it (U-2)', () => {
    const overlay = createOverlayHost(document);
    createHighlight(document, overlay.shadow);
    const style = labelStyleOf(overlay.shadow);
    expect(style).toContain('12px');
    expect(style).toContain('overflow-wrap: anywhere');
    expect(style).not.toContain('nowrap');
    expect(style).not.toContain('ellipsis');
  });

  it.each([
    ['above', { x: 50, y: 100, width: 100, height: 30 }, 'translate(50px, 76px)'],
    ['below', { x: 50, y: 10, width: 100, height: 30 }, 'translate(50px, 44px)'],
    ['inside', { x: 50, y: -10, width: 100, height: 700 }, 'translate(50px, 4px)'],
    ['clamped right', { x: 780, y: 100, width: 20, height: 30 }, 'translate(596px, 76px)'],
    ['clamped left', { x: -30, y: 100, width: 100, height: 30 }, 'translate(4px, 76px)'],
  ])('keeps the label inside the viewport: %s (U-3)', (_name, rect, expected) => {
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(800);
    vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
    const overlay = createOverlayHost(document);
    const highlight = createHighlight(document, overlay.shadow);
    const label = overlay.shadow.querySelector('[data-cp-highlight-label]') as HTMLElement;
    vi.spyOn(label, 'offsetWidth', 'get').mockReturnValue(200);
    vi.spyOn(label, 'offsetHeight', 'get').mockReturnValue(20);
    highlight.show(rect, 'label');
    expect(label.style.transform).toBe(expected);
  });
});
