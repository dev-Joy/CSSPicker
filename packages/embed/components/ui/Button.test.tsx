import { act, createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../../lib/testing/render';
import { Button } from './Button';

afterEach(() => {
  cleanupDom();
});

describe('Button', () => {
  it('defaults to type="button", secondary variant, and sm size', () => {
    const { container } = render(<Button>Click</Button>);
    const button = container.querySelector('button') as HTMLButtonElement;

    expect(button).not.toBeNull();
    expect(button.type).toBe('button');
    expect(button.className).toContain('cp-btn');
    expect(button.className).toContain('border border-slate-300');
    expect(button.className).toContain('bg-slate-100');
    expect(button.className).toContain('text-slate-700');
    expect(button.className).toContain('px-2.5');
    expect(button.className).toContain('py-1.5');
    expect(button.className).toContain('text-xs');
    expect(button.className).toContain('min-h-[32px]');
  });

  it('applies explicit type, variant, size, and custom className', () => {
    const { container } = render(
      <Button type="submit" variant="primary" size="md" className="w-full">
        Save
      </Button>,
    );
    const button = container.querySelector('button') as HTMLButtonElement;

    expect(button.type).toBe('submit');
    expect(button.className).toContain('bg-slate-900');
    expect(button.className).toContain('text-white');
    expect(button.className).toContain('px-3.5');
    expect(button.className).toContain('text-[13px]');
    expect(button.className).toContain('min-h-[32px]');
    expect(button.className).toContain('w-full');
  });

  it('omits size utilities when size="none"', () => {
    const { container } = render(
      <Button variant="ghost" size="none" className="flex w-full justify-between px-2 py-1.5">
        Toggle
      </Button>,
    );
    const button = container.querySelector('button') as HTMLButtonElement;

    expect(button.className).toContain('bg-transparent');
    expect(button.className).toContain('px-2 py-1.5');
    expect(button.className).not.toContain('inline-flex');
  });

  it('keeps cp-btn on borderless variants and preserves disabled utilities', () => {
    const { container, rerender } = render(
      <Button variant="primary" disabled>
        Save
      </Button>,
    );
    const button = container.querySelector('button') as HTMLButtonElement;

    expect(button.disabled).toBe(true);
    expect(button.className).toContain('cp-btn');
    expect(button.className).not.toContain('border-slate-300');
    expect(button.className).toContain('disabled:cursor-not-allowed');
    expect(button.className).toContain('disabled:opacity-40');

    rerender(<Button variant="ghost">Save</Button>);
    expect(button.className).toContain('cp-btn');
    expect(button.className).toContain('bg-transparent');
    expect(button.className).not.toContain('border-slate-300');
  });

  it('forwards ref, native attributes, and click handlers', () => {
    const ref = createRef<HTMLButtonElement>();
    const onClick = vi.fn();
    const { container } = render(
      <Button ref={ref} data-test="action" aria-label="Run action" onClick={onClick}>
        Run
      </Button>,
    );
    const button = container.querySelector('button') as HTMLButtonElement;

    expect(ref.current).toBe(button);
    expect(button.getAttribute('data-test')).toBe('action');
    expect(button.getAttribute('aria-label')).toBe('Run action');

    act(() => {
      button.click();
    });
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
