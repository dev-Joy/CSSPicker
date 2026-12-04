import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { PickToolbar } from './PickToolbar';

afterEach(() => {
  cleanupDom();
});

describe('PickToolbar', () => {
  it('reflects the active state through aria-pressed', () => {
    const { container, rerender } = render(
      <PickToolbar active={false} onToggle={() => undefined} />,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.textContent).toBe('Pick 시작');

    rerender(<PickToolbar active onToggle={() => undefined} />);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.textContent).toBe('Pick 끄기');
  });

  it('invokes onToggle and respects disabled', () => {
    const onToggle = vi.fn();
    const { container, rerender } = render(<PickToolbar active={false} onToggle={onToggle} />);
    const button = container.querySelector('button') as HTMLButtonElement;
    act(() => {
      button.click();
    });
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<PickToolbar active={false} disabled onToggle={onToggle} />);
    expect(button.disabled).toBe(true);
  });
});
