import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { installManualRaf } from '../lib/testing/raf';
import { DeclarationRow } from './DeclarationRow';

afterEach(() => {
  cleanupDom();
  vi.unstubAllGlobals();
});

const setValue = (element: HTMLInputElement | HTMLTextAreaElement, value: string): void => {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  if (setter !== undefined) {
    setter.call(element, value);
  } else {
    element.value = value;
  }
};

const fireInput = (element: HTMLInputElement, value: string): void => {
  setValue(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
};

const rangeOf = (container: HTMLElement): HTMLInputElement =>
  container.querySelector('input[type="range"]') as HTMLInputElement;

describe('DeclarationRow', () => {
  it('shows authored/computed current value and marks unmodified rows', () => {
    const { container } = render(
      <DeclarationRow
        property="color"
        before={null}
        beforeComputed="rgb(0, 0, 0)"
        after=""
        unit="px"
        numeric={false}
        modified={false}
        onChange={() => undefined}
        onUnitChange={() => undefined}
      />,
    );
    expect(container.textContent).toContain('color');
    expect(container.textContent).toContain('rgb(0, 0, 0) (computed)');
    expect(container.textContent).toContain('미변경 · 전송 제외');
  });

  it('shows the authored value and a modified badge', () => {
    const { container } = render(
      <DeclarationRow
        property="width"
        before="16px"
        beforeComputed="16px"
        after="24px"
        unit="rem"
        numeric
        modified
        matchedToken="var(--space)"
        onChange={() => undefined}
        onUnitChange={() => undefined}
      />,
    );
    expect(container.textContent).toContain('16px (authored)');
    expect(container.textContent).toContain('변경됨');
    expect(container.textContent).toContain('기존 토큰 유지 권장: var(--space)');
    expect(container.querySelector('select')).not.toBeNull();
  });

  it('forwards input and unit changes', () => {
    const onChange = vi.fn();
    const onUnitChange = vi.fn();
    const { container } = render(
      <DeclarationRow
        property="width"
        before={null}
        beforeComputed="16px"
        after=""
        unit="px"
        numeric
        modified={false}
        onChange={onChange}
        onUnitChange={onUnitChange}
      />,
    );
    const input = container.querySelector('input[aria-label="width 값"]') as HTMLInputElement;
    act(() => fireInput(input, '32px'));
    expect(onChange).toHaveBeenCalledWith('32px');

    const select = container.querySelector('select') as HTMLSelectElement;
    act(() => {
      select.value = 'rem';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onUnitChange).toHaveBeenCalledWith('rem');
  });

  it('renders an inline slider for numeric declarations (AC-1)', () => {
    const { container } = render(
      <DeclarationRow
        property="padding"
        before="12px"
        beforeComputed="12px"
        after=""
        unit="px"
        numeric
        modified={false}
        onChange={() => undefined}
        onUnitChange={() => undefined}
      />,
    );
    const range = container.querySelector(
      'input[type="range"][aria-label="padding 슬라이더"]',
    ) as HTMLInputElement;
    expect(range).not.toBeNull();
    expect(range.value).toBe('12');
  });

  it('forwards slider input as a unit-suffixed value after one frame (AC-2)', () => {
    const raf = installManualRaf();
    const onChange = vi.fn();
    const { container } = render(
      <DeclarationRow
        property="padding"
        before="12px"
        beforeComputed="12px"
        after=""
        unit="px"
        numeric
        modified={false}
        onChange={onChange}
        onUnitChange={() => undefined}
      />,
    );
    act(() => fireInput(rangeOf(container), '24'));
    raf.flushFrame();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('24px');
  });

  it('resets the slider range per unit and forwards rem values (AC-3)', () => {
    const raf = installManualRaf();
    const onChange = vi.fn();
    const props = {
      property: 'width',
      before: '1rem',
      beforeComputed: '1rem',
      after: '1rem',
      unit: 'rem' as const,
      numeric: true,
      modified: false,
      onChange,
      onUnitChange: () => undefined,
    };
    const { container, rerender } = render(<DeclarationRow {...props} />);
    const range = rangeOf(container);
    expect(range.min).toBe('0');
    expect(range.max).toBe('10');
    expect(range.step).toBe('0.125');

    act(() => fireInput(range, '1.5'));
    raf.flushFrame();
    expect(onChange).toHaveBeenCalledWith('1.5rem');

    rerender(<DeclarationRow {...props} unit="px" />);
    const pxRange = rangeOf(container);
    expect(pxRange.max).toBe('200');
    expect(pxRange.step).toBe('1');
  });

  it('syncs the slider from the text value on rerender (AC-4)', () => {
    const props = {
      property: 'width',
      before: '16px',
      beforeComputed: '16px',
      unit: 'px' as const,
      numeric: true,
      modified: false,
      onChange: () => undefined,
      onUnitChange: () => undefined,
    };
    const { container, rerender } = render(<DeclarationRow {...props} after="" />);
    expect(rangeOf(container).value).toBe('16');
    rerender(<DeclarationRow {...props} after="40px" />);
    expect(rangeOf(container).value).toBe('40');
  });

  it('disables the slider for the auto unit (AC-5)', () => {
    const { container } = render(
      <DeclarationRow
        property="padding"
        before="12px"
        beforeComputed="12px"
        after=""
        unit="auto"
        numeric
        modified={false}
        onChange={() => undefined}
        onUnitChange={() => undefined}
      />,
    );
    expect(rangeOf(container).disabled).toBe(true);
  });

  it('expands the range for out-of-range values and disables non-numeric text (AC-6)', () => {
    const onChange = vi.fn();
    const props = {
      property: 'padding',
      before: '12px',
      beforeComputed: '12px',
      unit: 'px' as const,
      numeric: true,
      modified: false,
      onChange,
      onUnitChange: () => undefined,
    };
    const { container, rerender } = render(<DeclarationRow {...props} after="350px" />);
    const range = rangeOf(container);
    expect(Number(range.max)).toBeGreaterThanOrEqual(350);
    expect(range.value).toBe('350');

    rerender(<DeclarationRow {...props} after="calc(1px + 2px)" />);
    const calcRange = rangeOf(container);
    expect(calcRange.disabled).toBe(true);
    act(() => fireInput(calcRange, '24'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('renders keyword segments and forwards clicks (AC-7)', () => {
    const onChange = vi.fn();
    const { container } = render(
      <DeclarationRow
        property="display"
        before="block"
        beforeComputed="block"
        after=""
        unit="px"
        numeric={false}
        modified={false}
        onChange={onChange}
        onUnitChange={() => undefined}
      />,
    );
    const group = container.querySelector('[role="group"]') as HTMLElement;
    expect(group.getAttribute('aria-label')).toBe('display 선택지');
    const buttons = Array.from(group.querySelectorAll('button'));
    expect(buttons).toHaveLength(6);
    expect(
      buttons
        .filter((button) => button.getAttribute('aria-pressed') === 'true')
        .map((button) => button.textContent),
    ).toEqual(['block']);

    act(() => buttons.find((button) => button.textContent === 'flex')?.click());
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('flex');
  });

  it('renders no inline controls for non-numeric non-keyword declarations (AC-8)', () => {
    const { container } = render(
      <DeclarationRow
        property="color"
        before="red"
        beforeComputed="rgb(0, 0, 0)"
        after=""
        unit="px"
        numeric={false}
        modified={false}
        onChange={() => undefined}
        onUnitChange={() => undefined}
      />,
    );
    expect(container.querySelector('input[type="range"]')).toBeNull();
    expect(container.querySelector('[role="group"]')).toBeNull();
  });
});
