import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { UnitSelect } from './UnitSelect';

afterEach(() => {
  cleanupDom();
});

describe('UnitSelect', () => {
  it('renders px/rem/%/auto and reports the selected unit', () => {
    const onChange = vi.fn();
    const { container } = render(<UnitSelect value="px" onChange={onChange} />);
    const select = container.querySelector('select') as HTMLSelectElement;
    const values = Array.from(select.options).map((option) => option.value);
    expect(values).toEqual(['px', 'rem', '%', 'auto']);

    act(() => {
      select.value = 'rem';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith('rem');
  });

  it('supports a custom accessible label', () => {
    const { container } = render(
      <UnitSelect value="auto" onChange={() => undefined} label="값 단위" />,
    );
    expect(container.querySelector('select')?.getAttribute('aria-label')).toBe('값 단위');
  });
});
