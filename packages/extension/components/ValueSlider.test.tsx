import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { installManualRaf } from '../lib/testing/raf';
import { ValueSlider } from './ValueSlider';

afterEach(() => {
  cleanupDom();
  vi.unstubAllGlobals();
});

const rangeOf = (container: HTMLElement): HTMLInputElement =>
  container.querySelector('input[type="range"]') as HTMLInputElement;

const fireInput = (element: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('ValueSlider', () => {
  it('is disabled for the auto unit (AC-5)', () => {
    const { container } = render(
      <ValueSlider property="padding" value={12} unit="auto" onChange={() => undefined} />,
    );
    expect(rangeOf(container).disabled).toBe(true);
  });

  it('is disabled and ignores input when the value is not numeric (AC-6)', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ValueSlider property="width" value={null} unit="px" onChange={onChange} />,
    );
    const range = rangeOf(container);
    expect(range.disabled).toBe(true);
    act(() => fireInput(range, '24'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('expands the range to keep a value above the default (AC-6)', () => {
    const { container } = render(
      <ValueSlider property="padding" value={350} unit="px" onChange={() => undefined} />,
    );
    const range = rangeOf(container);
    expect(Number(range.max)).toBeGreaterThanOrEqual(350);
    expect(range.value).toBe('350');
  });

  it('forwards the slider value with its unit after one frame (AC-2)', () => {
    const raf = installManualRaf();
    const onChange = vi.fn();
    const { container } = render(
      <ValueSlider property="padding" value={12} unit="px" onChange={onChange} />,
    );
    act(() => fireInput(rangeOf(container), '24'));
    // rAF 합치기(FR-7) — 프레임 실행 전에는 아직 호출되지 않는다.
    expect(onChange).not.toHaveBeenCalled();
    raf.flushFrame();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('24px');
  });

  it('coalesces same-frame input events into one call with the last value (AC-10)', () => {
    const raf = installManualRaf();
    const onChange = vi.fn();
    const { container } = render(
      <ValueSlider property="padding" value={12} unit="px" onChange={onChange} />,
    );
    const range = rangeOf(container);
    act(() => {
      fireInput(range, '13');
      fireInput(range, '14');
      fireInput(range, '15');
      fireInput(range, '16');
      fireInput(range, '17');
    });
    expect(raf.pendingCount()).toBe(1);
    expect(onChange).not.toHaveBeenCalled();
    raf.flushFrame();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('17px');
  });

  it('cancels a pending frame on unmount (AC-10)', () => {
    const raf = installManualRaf();
    const onChange = vi.fn();
    const { container, unmount } = render(
      <ValueSlider property="padding" value={12} unit="px" onChange={onChange} />,
    );
    act(() => fireInput(rangeOf(container), '24'));
    expect(raf.pendingCount()).toBe(1);
    unmount();
    expect(raf.pendingCount()).toBe(0);
    raf.flushFrame();
    expect(onChange).not.toHaveBeenCalled();
  });
});
