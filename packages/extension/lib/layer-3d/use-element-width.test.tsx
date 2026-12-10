import { act, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../testing/render';
import { useElementWidth } from './use-element-width';

afterEach(() => {
  vi.unstubAllGlobals();
  cleanupDom();
});

const Probe = ({ fallback }: { readonly fallback: number }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(ref, fallback);
  return <div ref={ref} data-probe="" data-width={width} />;
};

describe('useElementWidth (FR-09)', () => {
  it('falls back to the given width when ResizeObserver is unavailable', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const { container } = render(<Probe fallback={1280} />);
    expect(container.querySelector('[data-probe]')?.getAttribute('data-width')).toBe('1280');
  });

  it('tracks the observed content width and disconnects on unmount', () => {
    let observed: ((entries: readonly { contentRect: { width: number } }[]) => void) | null = null;
    const disconnect = vi.fn();
    const observe = vi.fn();

    class FakeResizeObserver {
      observe = observe;
      unobserve = vi.fn();
      disconnect = disconnect;

      constructor(callback: (entries: readonly { contentRect: { width: number } }[]) => void) {
        observed = callback;
      }
    }

    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    const mounted = render(<Probe fallback={1440} />);
    const probe = mounted.container.querySelector('[data-probe]') as HTMLElement;
    expect(probe.getAttribute('data-width')).toBe('1440');
    expect(observe).toHaveBeenCalledTimes(1);

    act(() => {
      observed?.([{ contentRect: { width: 900 } }]);
    });
    expect(probe.getAttribute('data-width')).toBe('900');

    mounted.unmount();
    expect(disconnect).toHaveBeenCalledTimes(1);
  });
});
