import { afterEach, describe, expect, it } from 'vitest';
import { cleanupDom, render } from '../../lib/testing/render';
import { ToggleButton } from './ToggleButton';

afterEach(() => {
  cleanupDom();
});

describe('ToggleButton', () => {
  it('sets aria-pressed and switches slate tone variants', () => {
    const { container, rerender } = render(<ToggleButton pressed={false}>Off</ToggleButton>);
    const button = container.querySelector('button') as HTMLButtonElement;

    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.className).toContain('cp-btn');
    expect(button.className).toContain('bg-slate-100');

    rerender(<ToggleButton pressed>On</ToggleButton>);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toContain('cp-btn');
    expect(button.className).toContain('bg-slate-900');
    expect(button.className).toContain('text-white');
  });

  it('supports sky-soft tone preserving bg-sky-50 and bg-slate-100', () => {
    const { container, rerender } = render(
      <ToggleButton pressed tone="sky-soft" size="xs">
        Active
      </ToggleButton>,
    );
    const button = container.querySelector('button') as HTMLButtonElement;

    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.className).toContain('bg-sky-50');
    expect(button.className).toContain('text-sky-700');

    rerender(
      <ToggleButton pressed={false} tone="sky-soft" size="xs">
        Inactive
      </ToggleButton>,
    );
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.className).toContain('bg-slate-100');
  });

  it('supports sky-outline and slate-outline tones', () => {
    const { container, rerender } = render(
      <ToggleButton pressed={false} tone="sky-outline">
        Outline
      </ToggleButton>,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.className).toContain('border-slate-300');
    expect(button.className).toContain('bg-white');

    rerender(
      <ToggleButton pressed tone="sky-outline">
        Outline
      </ToggleButton>,
    );
    expect(button.className).toContain('bg-sky-600');
    expect(button.className).toContain('text-white');
  });
});
