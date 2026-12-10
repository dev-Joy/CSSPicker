import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanupDom, render } from '../testing/render';
import { useWindowWidth } from './use-window-width';

// INT-20261210-003123 FR-09·AC-09 — 밴드 입력은 창 폭(window.innerWidth)이며 body content 폭이 아니다.

const Probe = ({ fallback }: { readonly fallback: number }) => {
  const width = useWindowWidth(fallback);
  return <div data-probe="" data-width={width} />;
};

const originalInnerWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = originalInnerWidth;
  cleanupDom();
});

describe('useWindowWidth (FR-09·AC-09)', () => {
  it('reads window.innerWidth, not the 16px-smaller body content width', () => {
    window.innerWidth = 1180;
    const { container } = render(<Probe fallback={0} />);
    expect(container.querySelector('[data-probe]')?.getAttribute('data-width')).toBe('1180');
  });

  it('updates on window resize and detaches the listener on unmount', () => {
    window.innerWidth = 1440;
    const mounted = render(<Probe fallback={0} />);
    const probe = mounted.container.querySelector('[data-probe]') as HTMLElement;
    expect(probe.getAttribute('data-width')).toBe('1440');

    act(() => {
      window.innerWidth = 800;
      window.dispatchEvent(new Event('resize'));
    });
    expect(probe.getAttribute('data-width')).toBe('800');

    mounted.unmount();
    act(() => {
      window.innerWidth = 1000;
      window.dispatchEvent(new Event('resize'));
    });
    expect(probe.getAttribute('data-width')).toBe('800');
  });
});
