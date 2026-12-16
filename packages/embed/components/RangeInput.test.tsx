import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { RangeInput } from './RangeInput';

afterEach(() => {
  cleanupDom();
  vi.restoreAllMocks();
});

const rangeOf = (container: HTMLElement): HTMLInputElement => {
  const element = container.querySelector<HTMLInputElement>('input[type="range"]');
  if (element === null) {
    throw new Error('range input not found');
  }
  return element;
};

const fireInput = (element: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('RangeInput', () => {
  it('renders the given min/max/step/value and accessible name', () => {
    const { container } = render(
      <RangeInput
        ariaLabel="카드 폭 슬라이더"
        min={10}
        max={90}
        step={5}
        value={35}
        onChange={() => undefined}
        className="w-full accent-slate-700"
      />,
    );
    const range = rangeOf(container);
    expect(range.getAttribute('aria-label')).toBe('카드 폭 슬라이더');
    expect(Number(range.min)).toBe(10);
    expect(Number(range.max)).toBe(90);
    expect(Number(range.step)).toBe(5);
    expect(range.value).toBe('35');
  });

  it('calls back once with the parsed number when the slider moves', () => {
    const onChange = vi.fn();
    const { container } = render(
      <RangeInput
        ariaLabel="값 슬라이더"
        min={0}
        max={50}
        step={1}
        value={10}
        onChange={onChange}
        className="w-full"
      />,
    );
    fireInput(rangeOf(container), '24');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(24);
  });

  it('marks the input as disabled when requested', () => {
    const { container } = render(
      <RangeInput
        ariaLabel="값 슬라이더"
        min={0}
        max={50}
        step={1}
        value={10}
        disabled
        onChange={() => undefined}
        className="w-full"
      />,
    );
    expect(rangeOf(container).disabled).toBe(true);
  });

  it('skips the callback for a non-numeric value', () => {
    const onChange = vi.fn();
    const { container } = render(
      <RangeInput
        ariaLabel="값 슬라이더"
        min={0}
        max={50}
        step={1}
        value={10}
        onChange={onChange}
        className="w-full"
      />,
    );
    const range = rangeOf(container);
    Object.defineProperty(range, 'value', {
      get: () => 'abc',
      set: () => undefined,
      configurable: true,
    });
    act(() => {
      range.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('applies the given className', () => {
    const { container } = render(
      <RangeInput
        ariaLabel="값 슬라이더"
        min={0}
        max={50}
        step={1}
        value={10}
        onChange={() => undefined}
        className="w-full accent-slate-700 disabled:opacity-40"
      />,
    );
    expect(rangeOf(container).className).toBe('w-full accent-slate-700 disabled:opacity-40');
  });
});
