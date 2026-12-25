import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { RawCssInput } from './RawCssInput';

afterEach(() => {
  cleanupDom();
});

describe('RawCssInput', () => {
  it('always shows the conditional-style context hint', () => {
    const { container } = render(<RawCssInput value="" onChange={() => undefined} />);
    expect(container.textContent).toContain(
      "특정 상태에만 적용하려면 위의 '요소 상태'에서 고르세요",
    );
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('rejects rule-escaping syntax with an inline error', () => {
    const { container } = render(
      <RawCssInput value=".x { color: red; }" onChange={() => undefined} />,
    );
    const alert = container.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain(
      "중괄호({ })는 사용할 수 없습니다 — 특정 상태에만 적용하려면 '요소 상태'에서 고르세요",
    );
  });

  it('accepts brace-free at-rule text and JSX-neutral declarations', () => {
    const atRule = render(
      <RawCssInput value="@import url(theme.css);" onChange={() => undefined} />,
    );
    expect(atRule.container.querySelector('[role="alert"]')).toBeNull();
    atRule.unmount();

    const declarations = render(
      <RawCssInput
        value="letter-spacing: 0.02em; color: var(--primary);"
        onChange={() => undefined}
      />,
    );
    expect(declarations.container.querySelector('[role="alert"]')).toBeNull();
  });

  it('forwards textarea edits', () => {
    const onChange = vi.fn();
    const { container } = render(<RawCssInput value="" onChange={onChange} />);
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, 'opacity: 0.5;');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith('opacity: 0.5;');
  });
});
