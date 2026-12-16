import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { NoteInput } from './NoteInput';

afterEach(() => {
  cleanupDom();
});

describe('NoteInput', () => {
  it('forwards natural-language note edits', () => {
    const onChange = vi.fn();
    const { container } = render(<NoteInput value="" onChange={onChange} />);
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.getAttribute('aria-label')).toBe('메모');
    expect(textarea.getAttribute('placeholder')).toContain('디자인 시안 v2 기준');
    expect(container.querySelector('[data-note-hint="true"]')?.textContent).toContain(
      '지시로 해석되지 않아요',
    );

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, '모바일에서만 세로 배치');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith('모바일에서만 세로 배치');
  });
});
