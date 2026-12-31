import { useState } from 'react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import type { ChromeAiOnboardingState } from '../lib/style-request/chrome-ai';
import type { StyleRequestPreviewState } from '../lib/style-request/parse-style-request';
import { StyleRequestInput, type StyleRequestInputProps } from './StyleRequestInput';

const setTextareaValue = (textarea: HTMLTextAreaElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
};

const Controlled = (
  props: Omit<StyleRequestInputProps, 'value' | 'onChange'> & {
    readonly initialValue?: string;
    readonly onChangeSpy?: (value: string) => void;
  },
) => {
  const { initialValue = '', onChangeSpy, ...rest } = props;
  const [value, setValue] = useState(initialValue);
  return (
    <StyleRequestInput
      value={value}
      onChange={(next) => {
        setValue(next);
        onChangeSpy?.(next);
      }}
      {...rest}
    />
  );
};

afterEach(() => {
  cleanupDom();
});

describe('StyleRequestInput', () => {
  it('keeps the legacy contract when preview props are not provided', () => {
    const onChange = vi.fn();
    const { container } = render(<StyleRequestInput value="color: tomato" onChange={onChange} />);
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.getAttribute('maxlength')).toBe('500');
    expect(textarea.value).toBe('color: tomato');
    expect(container.textContent).toContain('스타일 변경 요청(자연어)');
    expect(container.querySelector('[data-style-request-count="true"]')?.textContent).toBe('13/500');
    expect(container.querySelector('[data-style-request-preview-status="true"]')).toBeNull();
    expect(Array.from(container.querySelectorAll('button'))).toHaveLength(0);

    act(() => setTextareaValue(textarea, 'color: white'));
    expect(onChange).toHaveBeenCalledWith('color: white');

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => textarea.dispatchEvent(enter));
    expect(enter.defaultPrevented).toBe(false);
  });

  it('applies on Enter without modifiers and preserves Shift+Enter/IME composition', () => {
    const onPreviewApply = vi.fn();
    const onChangeSpy = vi.fn();
    const { container } = render(
      <Controlled
        initialValue="color: tomato"
        onPreviewApply={onPreviewApply}
        onChangeSpy={onChangeSpy}
      />,
    );
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;

    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => textarea.dispatchEvent(enter));
    expect(enter.defaultPrevented).toBe(true);
    expect(onPreviewApply).toHaveBeenCalledWith('color: tomato');

    onPreviewApply.mockClear();
    const shiftEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => textarea.dispatchEvent(shiftEnter));
    expect(shiftEnter.defaultPrevented).toBe(false);
    expect(onPreviewApply).not.toHaveBeenCalled();

    const composingEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      isComposing: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => textarea.dispatchEvent(composingEnter));
    expect(composingEnter.defaultPrevented).toBe(false);
    expect(onPreviewApply).not.toHaveBeenCalled();
  });

  it('renders preview buttons, failure guides, and ChromeAiStatusChip when chromeAi is passed', () => {
    const onPreviewApply = vi.fn();
    const onPreviewCancel = vi.fn();
    const onPreviewConfirm = vi.fn();
    const chromeAi: ChromeAiOnboardingState = {
      availability: 'no-api',
      checked: true,
      progress: null,
      error: null,
      hidden: false,
      promptDismissed: false,
      prepare: vi.fn(async () => undefined),
      recheck: vi.fn(async () => undefined),
      setHidden: vi.fn(),
      dismissPromptPermanently: vi.fn(),
    };
    const previewState: StyleRequestPreviewState = {
      active: true,
      status: 'partial',
      appliedCount: 1,
      failures: [{ input: '예쁘게', reason: 'unresolved-value', deferredToAgent: true }],
    };
    const { container } = render(
      <Controlled
        initialValue="background-color: tomato, 예쁘게"
        onPreviewApply={onPreviewApply}
        onPreviewCancel={onPreviewCancel}
        onPreviewConfirm={onPreviewConfirm}
        previewState={previewState}
        chromeAi={chromeAi}
      />,
    );

    expect(container.querySelector('[data-chrome-ai-chip="no-api"]')).not.toBeNull();
    const applyButton = container.querySelector(
      'button[data-style-request-preview-action="apply"]',
    ) as HTMLButtonElement;
    const cancelButton = container.querySelector(
      'button[data-style-request-preview-action="cancel"]',
    ) as HTMLButtonElement;
    const confirmButton = container.querySelector(
      'button[data-style-request-preview-action="confirm"]',
    ) as HTMLButtonElement;

    act(() => applyButton.click());
    expect(onPreviewApply).toHaveBeenCalledWith('background-color: tomato, 예쁘게');
    act(() => cancelButton.click());
    expect(onPreviewCancel).toHaveBeenCalledTimes(1);
    act(() => confirmButton.click());
    expect(onPreviewConfirm).toHaveBeenCalledTimes(1);

    const live = container.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(live.textContent).toContain('부분 적용: 1개 속성 적용');
    expect(live.querySelector('[data-agent-handoff]')?.textContent).toBe(
      '전송하면 적은 문장이 에이전트에게 전달돼요',
    );
  });

  it('distinguishes chrome-ai and daemon-llm status copy and AI button visibility', () => {
    const base: StyleRequestPreviewState = {
      active: false,
      status: 'failed',
      appliedCount: 0,
      failures: [],
    };
    const chromeView = render(
      <Controlled
        initialValue="모서리 둥글게"
        onPreviewApply={() => undefined}
        onPreviewAi={() => undefined}
        previewState={{
          ...base,
          active: true,
          status: 'applied',
          appliedCount: 1,
          llm: {
            source: 'chrome-ai',
            phase: 'applied',
            counts: {
              self: 1,
              parent: 0,
              children: 0,
              droppedCount: 0,
              truncatedChildren: 0,
              parentRejected: false,
            },
          },
        }}
      />,
    );
    expect(chromeView.container.textContent).toContain('Chrome AI 미리보기 적용됨: 선택 요소 1개 속성');
    expect(chromeView.container.textContent).not.toContain('요금이 생길 수 있어요');
    expect(
      chromeView.container.querySelector('button[data-style-request-preview-action="ai"]'),
    ).toBeNull();
    chromeView.unmount();

    const onPreviewAi = vi.fn();
    const daemonView = render(
      <Controlled
        initialValue="3*3 배열"
        onPreviewApply={() => undefined}
        onPreviewAi={onPreviewAi}
        previewState={{
          ...base,
          llm: { source: 'daemon-llm', phase: 'available', provider: 'google' },
        }}
      />,
    );
    expect(daemonView.container.textContent).toContain('Google에 보내요(요금이 생길 수 있어요)');
    const aiBtn = daemonView.container.querySelector(
      'button[data-style-request-preview-action="ai"]',
    ) as HTMLButtonElement;
    expect(aiBtn).not.toBeNull();
    act(() => aiBtn.click());
    expect(onPreviewAi).toHaveBeenCalledWith('3*3 배열');
  });

  it('renders LayoutControls choices via StyleRequestChoices', () => {
    const onPreviewChoose = vi.fn();
    const { container } = render(
      <Controlled
        onPreviewChoose={onPreviewChoose}
        previewState={{
          active: false,
          status: 'failed',
          appliedCount: 0,
          failures: [],
          layout: {
            target: null,
            declarations: [],
            parentDeclarations: [],
            affectedCount: 2,
            notes: [],
            failures: [],
            choices: ['target', 'axis'],
          },
        }}
      />,
    );
    const buttons = Array.from(container.querySelectorAll('[data-style-request-choice] button'));
    expect(buttons.map((button) => button.textContent)).toEqual([
      '함께 있는 요소들(부모)',
      '이 요소 안쪽',
      '가로 가운데',
      '세로 가운데',
      '둘 다',
    ]);
    act(() => (buttons[1] as HTMLElement).click());
    expect(onPreviewChoose).toHaveBeenCalledWith({ target: 'self' });
  });
});
