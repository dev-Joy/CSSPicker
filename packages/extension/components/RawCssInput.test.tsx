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
      '조건부 스타일은 pseudoState·viewportWidth·colorScheme 컨텍스트로 지정하세요',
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
      '조건부 스타일은 pseudoState·viewportWidth·colorScheme 컨텍스트로 지정하세요',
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
