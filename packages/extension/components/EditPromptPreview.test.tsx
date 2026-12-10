import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { EditPromptPreview } from './EditPromptPreview';

// AC-7 — 프롬프트 textarea 접근성 이름·행 수·복사 성공/실패 폴백.

afterEach(() => {
  cleanupDom();
  vi.restoreAllMocks();
  delete (navigator as { clipboard?: unknown }).clipboard;
});

const previewOf = (container: HTMLElement): HTMLTextAreaElement =>
  container.querySelector('textarea[aria-label="생성 프롬프트"]') as HTMLTextAreaElement;

const copyButtonOf = (container: HTMLElement): HTMLButtonElement => {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === '프롬프트 복사',
  );
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error('copy button not found');
  }
  return button;
};

describe('EditPromptPreview', () => {
  it('renders a read-only prompt textarea with 14 rows', () => {
    const { container } = render(<EditPromptPreview value={'■ 카드\n- 폭: `width: 430px`'} />);
    const preview = previewOf(container);

    expect(preview).not.toBeNull();
    expect(preview.readOnly).toBe(true);
    expect(preview.getAttribute('rows')).toBe('14');
    expect(preview.value).toBe('■ 카드\n- 폭: `width: 430px`');
  });

  it('renders nothing when the prompt is empty', () => {
    const { container } = render(<EditPromptPreview value="" />);
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.textContent).toBe('');
  });

  it('copies once and reports success on the internal status', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const value = '■ 카드\n- 폭: `width: 430px`';
    const { container } = render(<EditPromptPreview value={value} />);

    await act(async () => {
      copyButtonOf(container).click();
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(value);
    expect(container.querySelector('[data-copy-notice="true"]')?.textContent).toBe(
      '프롬프트를 클립보드에 복사했습니다.',
    );
  });

  it('selects the textarea and reports a manual-copy fallback when clipboard fails', async () => {
    const writeText = vi.fn(async () => Promise.reject(new Error('denied')));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const { container } = render(<EditPromptPreview value="■ 카드" />);

    await act(async () => {
      copyButtonOf(container).click();
      await Promise.resolve();
    });

    const preview = previewOf(container);
    expect(preview.selectionStart).toBe(0);
    expect(preview.selectionEnd).toBe(preview.value.length);
    expect(container.querySelector('[data-copy-notice="true"]')?.textContent).toBe(
      '클립보드 복사에 실패했습니다 — 미리보기 텍스트를 선택했습니다. 직접 복사(Cmd/Ctrl+C)하세요.',
    );
  });

  it('forwards the notice to the parent and renders no internal status when onNotice is given', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const onNotice = vi.fn();
    const { container } = render(<EditPromptPreview value="■ 카드" onNotice={onNotice} />);

    await act(async () => {
      copyButtonOf(container).click();
      await Promise.resolve();
    });

    expect(onNotice).toHaveBeenCalledWith('프롬프트를 클립보드에 복사했습니다.');
    expect(container.querySelector('[data-copy-notice="true"]')).toBeNull();
  });
});
