import { afterEach, describe, expect, it, vi } from 'vitest';
import { asTrusted } from '../testing/trusted-event';
import { createOverlayHost, OVERLAY_HOST_ID } from './host';
import { createLayerMenu } from './layer-menu';

afterEach(() => {
  document.getElementById(OVERLAY_HOST_ID)?.remove();
  document.body.innerHTML = '';
});

describe('createLayerMenu', () => {
  it('renders inside Shadow DOM without adding page DOM nodes (NFR-9)', () => {
    const host = createOverlayHost(document);
    const bodyChildrenBefore = document.body.children.length;
    const menu = createLayerMenu({
      doc: document,
      shadow: host.shadow,
      onHover: vi.fn(),
      onSelect: vi.fn(),
    });

    menu.open({ x: 40, y: 60 }, [
      { index: 0, label: 'button#cta 100×40' },
      { index: 1, label: 'div.card 300×200', componentName: 'Card' },
    ]);

    expect(menu.isOpen()).toBe(true);
    expect(document.body.children.length).toBe(bodyChildrenBefore);
    expect(document.querySelector('[data-cp-layer-menu]')).toBeNull();
    const items = host.shadow.querySelectorAll('[data-cp-layer-item]');
    expect(items).toHaveLength(2);
    expect(items[0]?.textContent).toBe('button#cta 100×40');
    expect(items[1]?.textContent).toBe('Card · div.card 300×200');

    menu.destroy();
    host.destroy();
  });

  it('sanitizes HTML-like strings via textContent without creating injected elements (AC-8)', () => {
    const host = createOverlayHost(document);
    const menu = createLayerMenu({
      doc: document,
      shadow: host.shadow,
      onHover: vi.fn(),
      onSelect: vi.fn(),
    });
    const xssPayload = '<img src=x onerror=alert(1)>';

    menu.open({ x: 10, y: 10 }, [{ index: 0, label: 'div 10×10', componentName: xssPayload }]);
    expect(host.shadow.querySelectorAll('img')).toHaveLength(0);
    const item = host.shadow.querySelector('[data-cp-layer-item]');
    expect(item?.textContent).toBe(`${xssPayload} · div 10×10`);

    menu.updateNames(new Map([[0, '<script>alert(2)</script>']]));
    expect(host.shadow.querySelectorAll('script')).toHaveLength(0);
    expect(item?.textContent).toBe('<script>alert(2)</script> · div 10×10');

    menu.destroy();
    host.destroy();
  });

  it('ignores untrusted hover/click events and handles trusted interactions (AC-6)', () => {
    const host = createOverlayHost(document);
    const onHover = vi.fn();
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const menu = createLayerMenu({
      doc: document,
      shadow: host.shadow,
      onHover,
      onSelect,
      onClose,
    });

    menu.open({ x: 20, y: 30 }, [
      { index: 0, label: 'span 10×10' },
      { index: 1, label: 'div 50×50' },
    ]);
    const buttons = host.shadow.querySelectorAll<HTMLButtonElement>('[data-cp-layer-item]');
    const second = buttons[1];
    expect(second).toBeDefined();
    if (second === undefined) {
      return;
    }

    // Untrusted synthetic events must be ignored.
    second.dispatchEvent(new MouseEvent('pointerenter', { bubbles: false }));
    second.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(onHover).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();

    // Trusted events trigger hover preview and select callbacks.
    second.dispatchEvent(asTrusted(new MouseEvent('pointerenter', { bubbles: false })));
    expect(onHover).toHaveBeenCalledWith(1);

    const trustedClick = asTrusted(new MouseEvent('click', { bubbles: true, cancelable: true }));
    second.dispatchEvent(trustedClick);
    expect(trustedClick.defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledWith(1);

    menu.close();
    expect(menu.isOpen()).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(host.shadow.querySelector('[data-cp-layer-menu]')).toBeNull();

    host.destroy();
  });

  it('shows a focus outline that coexists with the hover background (U-4)', () => {
    const host = createOverlayHost(document);
    const menu = createLayerMenu({
      doc: document,
      shadow: host.shadow,
      onHover: vi.fn(),
      onSelect: vi.fn(),
    });
    menu.open({ x: 20, y: 30 }, [
      { index: 0, label: 'span 10×10' },
      { index: 1, label: 'div 50×50' },
    ]);
    const [first, second] = Array.from(
      host.shadow.querySelectorAll<HTMLButtonElement>('[data-cp-layer-item]'),
    ) as [HTMLButtonElement, HTMLButtonElement];
    expect(first.style.outline).toContain('none');

    first.dispatchEvent(new FocusEvent('focus'));
    second.dispatchEvent(asTrusted(new MouseEvent('pointerenter')));
    expect(first.style.outline.split(' ').sort()).toEqual(['#93c5fd', '2px', 'solid']);
    expect(first.style.outlineOffset).toBe('-2px');
    expect(second.style.background).toContain('rgba(37, 99, 235, 0.35)');
    expect(second.style.outline).toContain('none');

    first.dispatchEvent(asTrusted(new MouseEvent('pointerenter')));
    first.dispatchEvent(new MouseEvent('pointerleave'));
    expect(first.style.outline.split(' ').sort()).toEqual(['#93c5fd', '2px', 'solid']);

    first.dispatchEvent(new FocusEvent('blur'));
    expect(first.style.outline).toContain('none');
    menu.destroy();
    host.destroy();
  });
});
