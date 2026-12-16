import { act } from 'react';
import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { StyleRequestInput } from './StyleRequestInput';

afterEach(() => {
  cleanupDom();
});

describe('StyleRequestInput', () => {
  it('renders label, limit and helper text and forwards edits', () => {
    const onChange = vi.fn();
    const { container } = render(<StyleRequestInput value="토마토" onChange={onChange} />);
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.getAttribute('aria-label')).toBe('스타일 변경 요청');
    expect(textarea.getAttribute('maxlength')).toBe(String(STYLE_REQUEST_MAX_LENGTH));
    expect(textarea.getAttribute('placeholder')).toContain('배경색을 토마토색으로');
    expect(container.textContent).toContain('스타일 변경 요청(자연어)');
    expect(container.textContent).toContain('선택한 요소의 스타일 변경만 요청할 수 있어요');
    expect(container.querySelector('[data-style-request-count="true"]')?.textContent).toBe(
      `3/${STYLE_REQUEST_MAX_LENGTH}`,
    );

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, '배경색 토마토로');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith('배경색 토마토로');
  });
});
