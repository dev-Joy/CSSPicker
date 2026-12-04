import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { DeclarationRow } from './DeclarationRow';

afterEach(() => {
  cleanupDom();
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
});
