import { useState } from 'react';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import type { StyleRequestPreviewState } from '../lib/style-request/parse-style-request';
import { parseStyleRequest } from '../lib/style-request/parse-style-request';
import { SHADOW_VALUE_OF } from '../lib/playground/catalog';
import type { StyleChoicePick, StyleRequestChoice } from '../lib/style-request/style-choice';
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

describe('StyleRequestInput (INT-20261218-123839 AC-04·AC-08)', () => {
  it('keeps the legacy contract when preview props are not provided', () => {
    const onChange = vi.fn();
    const { container } = render(<StyleRequestInput value="배경색 토마토" onChange={onChange} />);
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.getAttribute('aria-label')).toBe('스타일 변경 요청');
    expect(textarea.getAttribute('maxlength')).toBe('500');
    expect(textarea.value).toBe('배경색 토마토');
    expect(textarea.placeholder).toBe('예: 글자색 파란색, 배경색 초록색, 글자 크게');
    expect(textarea.maxLength).toBe(500);
    expect(container.textContent).toContain('스타일 변경 요청(자연어)');
    const hint = container.querySelector(`#${textarea.getAttribute('aria-describedby')}`);
    expect(hint?.textContent).toBe('여러 개는 쉼표(,)로 나눠 적어주세요');
    expect(container.textContent).not.toContain('선택한 요소의 스타일 변경만 요청할 수 있어요');
    expect(container.querySelector('[data-style-request-count="true"]')?.textContent).toBe('7/500');
    expect(container.querySelector('[data-style-request-preview-status="true"]')).toBeNull();
    expect(Array.from(container.querySelectorAll('button'))).toHaveLength(0);

    act(() => setTextareaValue(textarea, '글자색 흰색'));
    expect(onChange).toHaveBeenCalledWith('글자색 흰색');

    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    act(() => textarea.dispatchEvent(enter));
    expect(enter.defaultPrevented).toBe(false);
  });

  it('applies on Enter without modifiers and preserves Shift+Enter/IME composition (AC-04)', () => {
    const onPreviewApply = vi.fn();
    const onChangeSpy = vi.fn();
    const { container } = render(
      <Controlled
        initialValue="배경색 토마토"
        onPreviewApply={onPreviewApply}
        onChangeSpy={onChangeSpy}
      />,
    );
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;

    const enter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    act(() => textarea.dispatchEvent(enter));
    expect(enter.defaultPrevented).toBe(true);
    expect(onPreviewApply).toHaveBeenCalledWith('배경색 토마토');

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

    act(() => setTextareaValue(textarea, '모서리 8px'));
    expect(onChangeSpy).toHaveBeenCalledWith('모서리 8px');
  });

  it('renders preview buttons and triggers apply/cancel/confirm callbacks (AC-04·AC-08)', () => {
    const onPreviewApply = vi.fn();
    const onPreviewCancel = vi.fn();
    const onPreviewConfirm = vi.fn();
    const previewState: StyleRequestPreviewState = {
      active: true,
      status: 'partial',
      appliedCount: 1,
      failures: [
        {
          input: '예쁘게',
          reason: 'relative-or-ambiguous',
          deferredToAgent: true,
        },
      ],
    };
    const { container } = render(
      <Controlled
        initialValue="배경색 토마토, 예쁘게"
        onPreviewApply={onPreviewApply}
        onPreviewCancel={onPreviewCancel}
        onPreviewConfirm={onPreviewConfirm}
        previewState={previewState}
      />,
    );

    const applyButton = container.querySelector(
      'button[data-style-request-preview-action="apply"]',
    ) as HTMLButtonElement;
    const cancelButton = container.querySelector(
      'button[data-style-request-preview-action="cancel"]',
    ) as HTMLButtonElement;
    const confirmButton = container.querySelector(
      'button[data-style-request-preview-action="confirm"]',
    ) as HTMLButtonElement;
    expect(applyButton.textContent).toBe('미리보기 적용');
    expect(cancelButton.textContent).toBe('미리보기 취소');
    expect(confirmButton.textContent).toBe('확정');
    for (const button of [applyButton, cancelButton, confirmButton]) {
      expect(button.getAttribute('type')).toBe('button');
    }
    expect(cancelButton.disabled).toBe(false);
    expect(confirmButton.disabled).toBe(false);

    act(() => applyButton.click());
    expect(onPreviewApply).toHaveBeenCalledWith('배경색 토마토, 예쁘게');
    act(() => cancelButton.click());
    expect(onPreviewCancel).toHaveBeenCalledTimes(1);
    act(() => confirmButton.click());
    expect(onPreviewConfirm).toHaveBeenCalledTimes(1);

    const live = container.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(live).not.toBeNull();
    expect(live.textContent).toContain('부분 적용: 1개 속성 적용');
    expect(live.textContent).toContain('예쁘게');
    expect(live.textContent).toContain('"모서리 둥글게"처럼 바꿀 부분을 적어보세요');
    expect(live.querySelector('[data-agent-handoff]')?.textContent).toBe(
      '전송하면 적은 문장이 에이전트에게 전달돼요',
    );
    const failure = live.querySelector('[data-preview-failure="true"]') as HTMLElement;
    expect(failure.getAttribute('data-failure-reason')).toBe('relative-or-ambiguous');
    expect(failure.getAttribute('data-deferred-to-agent')).toBe('true');
  });

  it('disables cancel/confirm when preview is inactive and shows non-delegated failures', () => {
    const previewState: StyleRequestPreviewState = {
      active: false,
      status: 'failed',
      appliedCount: 0,
      failures: [
        { input: 'color: red !important', reason: 'safety-rejected', deferredToAgent: false },
      ],
    };
    const { container } = render(
      <Controlled
        onPreviewApply={() => undefined}
        onPreviewCancel={() => undefined}
        onPreviewConfirm={() => undefined}
        previewState={previewState}
      />,
    );
    const cancelButton = container.querySelector(
      'button[data-style-request-preview-action="cancel"]',
    ) as HTMLButtonElement;
    const confirmButton = container.querySelector(
      'button[data-style-request-preview-action="confirm"]',
    ) as HTMLButtonElement;
    expect(cancelButton.disabled).toBe(true);
    expect(confirmButton.disabled).toBe(true);
    const live = container.querySelector('[aria-live="polite"]') as HTMLElement;
    expect(live.textContent).toContain('따옴표나 특수 기호를 빼고');
    expect(live.querySelector('[data-agent-handoff]')).toBeNull();
    expect(
      live.querySelector('[data-preview-failure="true"]')?.getAttribute('data-deferred-to-agent'),
    ).toBe('false');
  });

  it('shows detached/ambiguous status messages', () => {
    const detached: StyleRequestPreviewState = {
      active: false,
      status: 'detached',
      appliedCount: 0,
      failures: [],
    };
    const view = render(
      <StyleRequestInput
        value="배경색 토마토"
        onChange={() => undefined}
        previewState={detached}
      />,
    );
    expect(view.container.querySelector('[aria-live="polite"]')?.textContent).toContain(
      '대상 요소를 찾지 못해 미리보기를 적용하지 않았습니다. 요소를 다시 선택하세요',
    );
    view.rerender(
      <StyleRequestInput
        value="배경색 토마토"
        onChange={() => undefined}
        previewState={{ ...detached, status: 'ambiguous' }}
      />,
    );
    expect(view.container.querySelector('[aria-live="polite"]')?.textContent).toContain(
      '대상 요소가 1개가 아니어서 미리보기를 적용하지 않았습니다. 요소를 다시 선택하세요',
    );
  });
});

describe('StyleRequestInput AI preview (INT-20261224-123630 FR-11·FR-18)', () => {
  const textareaOf = (container: HTMLElement): HTMLTextAreaElement =>
    container.querySelector('textarea') as HTMLTextAreaElement;
  const composition = (type: string): Event => new Event(type, { bubbles: true });

  it('schedules every input even while composing and ignores Enter until it ends (AC-3)', () => {
    const onPreviewSchedule = vi.fn();
    const onPreviewApply = vi.fn();
    const { container } = render(
      <Controlled onPreviewSchedule={onPreviewSchedule} onPreviewApply={onPreviewApply} />,
    );
    const textarea = textareaOf(container);
    act(() => textarea.dispatchEvent(composition('compositionstart')));
    act(() => setTextareaValue(textarea, '배경색 토'));
    act(() => setTextareaValue(textarea, '배경색 토마'));
    expect(onPreviewSchedule.mock.calls).toEqual([['배경색 토'], ['배경색 토마']]);
    act(() =>
      textarea.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }),
      ),
    );
    expect(onPreviewApply).not.toHaveBeenCalled();
    act(() => textarea.dispatchEvent(composition('compositionend')));
    expect(onPreviewSchedule).toHaveBeenCalledTimes(2);
  });

  const base: StyleRequestPreviewState = {
    active: false,
    status: 'failed',
    appliedCount: 0,
    failures: [],
  };
  const renderState = (previewState: StyleRequestPreviewState) => {
    const { container } = render(
      <Controlled
        onPreviewCancel={() => undefined}
        onPreviewConfirm={() => undefined}
        previewState={previewState}
      />,
    );
    const button = (action: string): HTMLButtonElement =>
      container.querySelector(
        `button[data-style-request-preview-action="${action}"]`,
      ) as HTMLButtonElement;
    return {
      text: container.querySelector('[aria-live="polite"]')?.textContent ?? '',
      llm: container.querySelector('[data-style-preview-llm]') as HTMLElement,
      cancelDisabled: button('cancel').disabled,
      confirmDisabled: button('confirm').disabled,
    };
  };

  it('shows the provider while generating and allows cancel only (AC-16)', () => {
    const view = renderState({ ...base, llm: { phase: 'generating', provider: 'openai' } });
    expect(view.text).toBe('OpenAI AI로 미리보기를 만드는 중입니다…');
    expect(view.cancelDisabled).toBe(false);
    expect(view.confirmDisabled).toBe(true);
  });

  it('allows confirming a parent-only result and explains the hand-off (AC-17)', () => {
    const view = renderState({
      ...base,
      active: true,
      status: 'applied',
      llm: {
        phase: 'applied',
        provider: 'google',
        counts: {
          self: 0,
          parent: 2,
          children: 50,
          droppedCount: 1,
          truncatedChildren: 3,
          parentRejected: false,
        },
      },
    });
    expect(view.confirmDisabled).toBe(false);
    expect(view.text).toContain(
      'AI 미리보기 적용됨: 부모 2개 속성, 자식 50개 요소 (제외: 자식 3개, 허용되지 않는 값 1개)',
    );
    expect(view.text).toContain('요청 문장으로 에이전트에 전달됩니다');
    expect(view.text).not.toContain('0개 속성');
  });

  it.each([
    [
      'upstream-auth-failed',
      'API 키를 거부했습니다',
      '`pnpm daemon llm set`을 실행해 키를 다시 등록하세요',
    ],
    ['upstream-rate-limited', '사용 한도를 넘었습니다', '잠시 후 다시 시도하세요'],
    ['upstream-timeout', '응답이 늦어', '다시 시도하세요'],
    ['timeout', '응답이 늦어', '다시 시도하세요'],
    ['upstream-error', '서비스 오류', '계속되면 API 키를 확인하세요'],
    ['invalid-model-output', '해석하지 못했습니다', '문장을 바꿔 보세요'],
    ['model-refused', '거절했습니다', '문장을 바꿔 다시 시도하세요'],
    ['no-applicable-declarations', '스타일을 찾지 못했습니다', '더 구체적으로 적어 보세요'],
    ['rate-limited', '요청이 너무 많습니다', '잠시 후 다시 시도하세요'],
    ['invalid-request', '요청을 보내지 못했습니다', '요소를 다시 선택하세요'],
    ['pairing-required', '인증에 실패했습니다', '페이지를 새로고침하세요'],
    ['network', '데몬에 연결할 수 없어', '연결 상태를 확인한 뒤 다시 시도하세요'],
  ] as const)('keeps the local result and explains %s (AC-16)', (reason, expected, action) => {
    const view = renderState({
      ...base,
      active: true,
      status: 'partial',
      appliedCount: 1,
      llm: { phase: 'failed', reason, provider: 'google' },
    });
    expect(view.text).toContain('1개 속성 적용');
    expect(view.llm.textContent).toContain(expected);
    expect(view.llm.textContent).toContain(action);
    expect(view.llm.getAttribute('data-llm-reason')).toBe(reason);
    expect(view.confirmDisabled).toBe(false);
  });

  it('shows the registration command when no provider is configured (AC-16)', () => {
    const view = renderState({ ...base, llm: { phase: 'not-configured' } });
    expect(view.llm.textContent).toContain('CSSPicker 폴더에서 `pnpm daemon llm set`');
    expect(view.llm.textContent).toContain('미리보기 적용을 누르면 AI 버튼이 나타나요');
  });

  it.each([
    ['available', 'false'],
    ['failed', 'false'],
    ['generating', 'true'],
    ['applied', 'true'],
    ['not-configured', null],
  ] as const)('AI 버튼: %s 이면 aria-disabled=%s (INT-20261225-011030)', (phase, expected) => {
    const onPreviewAi = vi.fn();
    const { container } = render(
      <Controlled
        initialValue="3*3 배열"
        onPreviewApply={() => undefined}
        onPreviewConfirm={() => undefined}
        onPreviewAi={onPreviewAi}
        previewState={{ ...base, llm: { phase, provider: 'google' } }}
      />,
    );
    const last = [...container.querySelectorAll('button')].at(-1);
    if (expected === null) {
      expect(last?.textContent).toBe('확정');
      return;
    }
    expect(last?.textContent).toBe('AI로 미리보기');
    expect(last?.getAttribute('aria-disabled')).toBe(expected);
    expect(last?.disabled).toBe(false);
    act(() => last?.click());
    expect(onPreviewAi).toHaveBeenCalledWith('3*3 배열');
  });

  it('AI 를 요청하기 전에 보낼 회사와 요금을 알린다 (INT-20261225-011030)', () => {
    const view = renderState({ ...base, llm: { phase: 'available', provider: 'google' } });
    expect(view.llm.textContent).toBe(
      '바로 미리보기하지 못한 표현이 있어요. AI로 미리보기를 누르면 요청 문장과 요소 정보를 Google에 보내요(요금이 생길 수 있어요)',
    );
  });
});

describe('StyleRequestInput 실패 안내 (INT-20261225-011029)', () => {
  const renderFailures = (failures: StyleRequestPreviewState['failures']) => {
    const { container } = render(
      <Controlled
        initialValue="입력한 문장"
        previewState={{ active: true, status: 'partial', appliedCount: 1, failures }}
      />,
    );
    return {
      container,
      groups: [...container.querySelectorAll('[data-failure-group]')].map((group) => ({
        reason: group.getAttribute('data-failure-group'),
        inputs: [...group.querySelectorAll('[data-preview-failure]')].map((el) => el.textContent),
        text: group.textContent ?? '',
      })),
      handoffs: container.querySelectorAll('[data-agent-handoff]').length,
    };
  };

  it('같은 이유는 묶고 안내를 한 번만 보인다 (AC-6)', () => {
    const { container, groups, handoffs } = renderFailures([
      { input: '예쁘게', reason: 'relative-or-ambiguous', deferredToAgent: true },
      { input: '투명도 50', reason: 'invalid-value', deferredToAgent: false },
      { input: '멋지게', reason: 'relative-or-ambiguous', deferredToAgent: true },
    ]);
    expect(groups.map(({ reason, inputs }) => [reason, inputs])).toEqual([
      ['relative-or-ambiguous', ['예쁘게', '멋지게']],
      ['invalid-value', ['투명도 50']],
    ]);
    expect(groups[0]?.text.split('적어보세요')).toHaveLength(2);
    expect(handoffs).toBe(1);
    expect(container.textContent).toContain('1개 속성 적용, 3개 항목 미적용');
    // 실패 안내는 알림 영역 1곳에만 있고, 쉼표 안내는 입력한 뒤에도 남는다(AC-1·AC-9).
    expect(container.querySelectorAll('[aria-live], [role="alert"], [role="status"]')).toHaveLength(
      1,
    );
    expect(container.querySelector('[aria-live] [data-agent-handoff]')).not.toBeNull();
    expect(container.querySelector('#edit-style-request-hint')).not.toBeNull();
  });

  it.each([
    [
      '왼쪽으로 이동하고 3×3배열에 글자 좀 크게하고 글자색은 파랗고 버튼색 초록색이고',
      ['쉼표로 나눠 "글자 크게"처럼 짧게'],
      1,
    ],
    ['예쁘게 해줘', ['처럼'], 1],
    ['투명도 150', ['"투명도 0.5"나 "모서리 8px"처럼'], 1],
    ['글자색 "파란색', ['따옴표나 특수 기호를 빼고'], 0],
    ['position: fixed, 예쁘게', ['따옴표나 특수 기호를 빼고', '바꿀 부분을 적어보세요'], 1],
  ])('%s: 고쳐 쓰는 방법과 전달 여부를 알린다 (AC-3~5)', (input, guides, handoffCount) => {
    const { groups, handoffs } = renderFailures(parseStyleRequest(input).failures);
    expect(groups).toHaveLength(guides.length);
    guides.forEach((guide, index) => expect(groups[index]?.text).toContain(guide));
    expect(handoffs).toBe(handoffCount);
  });

  it('테두리가 없는 요소의 안내도 묶어서 보인다 (AC-11)', () => {
    const { groups, handoffs } = renderFailures([
      { input: '테두리 빨간색', reason: 'no-border', deferredToAgent: false },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.reason).toBe('no-border');
    expect(groups[0]?.text).toContain(
      '테두리가 없는 부분이 있어요. "테두리 1px 실선 빨강"처럼 두께와 모양을 함께 적어보세요',
    );
    expect(handoffs).toBe(1);
  });
});

describe('배치 결과 (INT-20261225-011031 FR-3·FR-4·FR-8)', () => {
  const layout: NonNullable<StyleRequestPreviewState['layout']> = {
    target: 'parent',
    declarations: [],
    parentDeclarations: [{ property: 'gap', value: '10px', source: '간격 10px' }],
    affectedCount: 3,
    notes: [],
    failures: [],
    choices: [],
  };
  const show = (state: Partial<StyleRequestPreviewState>, onPreviewChoose = vi.fn()) => {
    const { container } = render(
      <Controlled
        onPreviewChoose={onPreviewChoose}
        previewState={{ active: false, status: 'failed', appliedCount: 0, failures: [], ...state }}
      />,
    );
    return { container, text: container.textContent ?? '', onPreviewChoose };
  };

  it('tells what changes and how many are affected', () => {
    const applied = { active: true, status: 'applied', appliedCount: 1 } as const;
    expect(show({ ...applied, layout, parentChildCount: 3 }).text).toContain(
      '부모가 바뀝니다 · 함께 있는 요소 3개',
    );
    expect(
      show({
        ...applied,
        layout: {
          ...layout,
          target: 'self',
          parentDeclarations: [],
          declarations: layout.parentDeclarations,
        },
      }).text,
    ).toContain('이 요소 안쪽이 바뀝니다 · 안쪽 요소 3개');
  });

  it('offers the choices as buttons instead of a failure', () => {
    const { container, text, onPreviewChoose } = show({
      layout: { ...layout, target: null, choices: ['target', 'axis'] },
    });
    expect(text).not.toContain('미리보기 실패');
    const buttons = Array.from(container.querySelectorAll('[data-style-request-choice] button'));
    expect(buttons.map((button) => button.textContent)).toEqual([
      '함께 있는 요소들(부모)',
      '이 요소 안쪽',
      '가로 가운데',
      '세로 가운데',
      '둘 다',
    ]);
    act(() => (buttons[1] as HTMLElement).click());
    act(() => (buttons[4] as HTMLElement).click());
    expect(onPreviewChoose.mock.calls).toEqual([[{ target: 'self' }], [{ axis: 'both' }]]);
  });

  it('offers only the inside when the parent cannot change', () => {
    const { container } = show({ layout: { ...layout, target: null, choices: ['inside'] } });
    expect(container.querySelector('[data-style-request-choice]')?.textContent).toBe(
      '이 요소 안쪽',
    );
  });

  it('shows notes and hints without the agent handoff for controls', () => {
    const { text } = show({ layout: { ...layout, notes: ['이미 그렇게 되어 있습니다'] } });
    expect(text).toContain('이미 그렇게 되어 있습니다');
    expect(text).not.toContain('미리보기 실패');
    const failed = show({
      layout,
      failures: [
        {
          input: '요소 사이 간격 10px',
          reason: 'relative-or-ambiguous',
          deferredToAgent: false,
          hint: '먼저 가로 또는 세로를 고르세요',
        },
      ],
    });
    expect(failed.text).toContain('요소 사이 간격 10px — 먼저 가로 또는 세로를 고르세요');
    expect(failed.text).not.toContain('어떻게 바꿀지 정하기 어려워요');
    expect(failed.text).not.toContain('에이전트에게 전달돼요');
  });

  it('says only children are not saved', () => {
    const counts = { self: 0, droppedCount: 0, truncatedChildren: 0, parentRejected: false };
    const llmOf = (parent: number, children: number) => ({
      active: true,
      llm: {
        phase: 'applied',
        provider: 'openai',
        counts: { ...counts, parent, children },
      } as const,
    });
    expect(show(llmOf(2, 0)).text).not.toContain('저장되지 않고');
    expect(show(llmOf(2, 1)).text).toContain('자식 변경은 확정해도 저장되지 않고');
  });
});

describe('고르기 버튼 (INT-20261225-011032)', () => {
  const show = (
    choice: StyleRequestChoice,
    pick: StyleChoicePick = {},
    state: Partial<StyleRequestPreviewState> = {},
  ) => {
    const onPreviewPick = vi.fn();
    const { container } = render(
      <Controlled
        onPreviewPick={onPreviewPick}
        previewState={{
          active: false,
          status: 'failed',
          appliedCount: 0,
          failures: [],
          choices: [{ choice, pick }],
          ...state,
        }}
      />,
    );
    const group = container.querySelector('[data-style-request-choice]') as HTMLElement;
    const buttons = Array.from(group.querySelectorAll('button'));
    return { container, group, buttons, onPreviewPick };
  };
  const textOf = (buttons: readonly HTMLElement[]) => buttons.map((button) => button.textContent);
  const pressedOf = (buttons: readonly HTMLElement[]) =>
    buttons.map((button) => button.getAttribute('aria-pressed'));

  it('실패 대신 값이 적힌 정도 버튼을 보이고 고른 것을 알린다', () => {
    const choice: StyleRequestChoice = { kind: 'level', target: 'shadow', source: '그림자 넣어줘' };
    const { container, group, buttons, onPreviewPick } = show(choice, { level: '1' });
    expect(container.textContent).not.toContain('미리보기 실패');
    expect(group.getAttribute('aria-label')).toContain('그림자 넣어줘');
    expect(textOf(buttons)).toEqual([
      `약하게 ${SHADOW_VALUE_OF.soft}`,
      `보통 ${SHADOW_VALUE_OF.medium}`,
      `강하게 ${SHADOW_VALUE_OF.strong}`,
    ]);
    expect(pressedOf(buttons)).toEqual(['false', 'true', 'false']);
    act(() => buttons[2]?.click());
    expect(onPreviewPick.mock.calls).toEqual([[choice, { level: '2' }]]);
  });

  it('둥글게는 적용된 보통이 눌려 있다', () => {
    const { buttons } = show({ kind: 'level', target: 'radius', source: '둥글게' });
    expect(textOf(buttons)).toEqual(['약하게 4px', '보통 8px', '강하게 16px']);
    expect(pressedOf(buttons)).toEqual(['false', 'true', 'false']);
  });

  it('여백은 안쪽·바깥쪽을 먼저 묻는다', () => {
    const space = { kind: 'level', target: 'space', source: '여백 넓게' } as const;
    const sides = ['안쪽 여백', '바깥쪽 여백'];
    expect(textOf(show(space).buttons)).toEqual(sides);
    expect(textOf(show(space, { side: 'margin' }).buttons)).toEqual([
      ...sides,
      '약하게 8px',
      '보통 16px',
      '강하게 24px',
    ]);
    expect(show({ ...space, property: 'padding' }).buttons).toHaveLength(3);
    const side = show({ kind: 'space-side', sides: ['top'], value: '10px', source: '위쪽 여백' });
    expect(textOf(side.buttons)).toEqual(sides);
  });

  it('이미지 맞춤은 차이를 글로 보인다', () => {
    const { buttons } = show({ kind: 'object-fit', source: '사진' });
    expect(textOf(buttons)).toEqual(['꽉 채우기(일부 잘림)', '전체 보이기(빈 곳 생김)']);
  });

  it('그라데이션은 빠진 것만 묻는다 (FR-11)', () => {
    const all = show({ kind: 'gradient', colors: ['', ''], source: '그라데이션' });
    expect(textOf(all.buttons)).toEqual([
      '위아래',
      '좌우',
      '대각선',
      '첫째 색 검정',
      '둘째 색 검정',
    ]);
    expect(all.group.querySelectorAll('input[type="color"]')).toHaveLength(2);
    const one = show({
      kind: 'gradient',
      direction: 'to right',
      colors: ['blue', ''],
      source: '그라데이션',
    });
    expect(textOf(one.buttons)).toEqual(['둘째 색 검정']);
    const inputs = one.group.querySelectorAll<HTMLInputElement>('input[type="color"]');
    expect(Array.from(inputs, (input) => input.getAttribute('aria-label'))).toEqual(['둘째 색']);
  });

  it('색을 고르지 않았음을 보이고 검정도 고를 수 있다 (FR-11)', () => {
    const choice: StyleRequestChoice = {
      kind: 'gradient',
      direction: 'to right',
      colors: ['', 'blue'],
      source: '그라데이션',
    };
    const open = show(choice);
    expect(open.group.textContent).toContain('첫째 색(미선택)');
    expect(pressedOf(open.buttons)).toEqual(['false']);
    act(() => open.buttons[0]?.click());
    expect(open.onPreviewPick.mock.calls).toEqual([[choice, { from: '#000000' }]]);
    const picked = show(choice, { from: '#000000' });
    expect(picked.group.textContent).not.toContain('미선택');
    expect(pressedOf(picked.buttons)).toEqual(['true']);
  });

  it('안내를 보인다', () => {
    const { container } = show({ kind: 'object-fit', source: '사진' }, {}, { notes: ['안내문'] });
    expect(container.textContent).toContain('안내문');
  });
});

describe('StyleRequestInput 자동완성 (INT-20261225-011041)', () => {
  const setup = (props: Partial<Parameters<typeof Controlled>[0]> = {}) => {
    const onPreviewApply = vi.fn();
    const onPreviewSchedule = vi.fn();
    const onChangeSpy = vi.fn();
    const { container } = render(
      <Controlled
        onPreviewApply={onPreviewApply}
        onPreviewSchedule={onPreviewSchedule}
        onChangeSpy={onChangeSpy}
        {...props}
      />,
    );
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    const options = () => Array.from(container.querySelectorAll<HTMLElement>('[role="option"]'));
    return {
      container,
      textarea,
      onPreviewApply,
      onPreviewSchedule,
      onChangeSpy,
      options,
      names: () => options().map((option) => option.textContent),
      selected: () =>
        options()
          .filter((option) => option.getAttribute('aria-selected') === 'true')
          .map((option) => option.textContent),
      notice: () => container.querySelector('[role="status"]')?.textContent,
      type: (value: string) => act(() => setTextareaValue(textarea, value)),
      press: (key: string, init: KeyboardEventInit = {}): boolean => {
        const event = new KeyboardEvent('keydown', {
          key,
          bubbles: true,
          cancelable: true,
          ...init,
        });
        act(() => textarea.dispatchEvent(event));
        return event.defaultPrevented;
      },
    };
  };

  it('입력하면 추천과 역할·개수 안내를 보이고 고른 항목을 가리킨다 (AC-1·AC-12)', () => {
    const view = setup();
    expect(view.names()).toEqual([]);
    expect(view.notice()).toBe('');
    expect(view.textarea.getAttribute('aria-autocomplete')).toBe('list');
    expect(view.textarea.hasAttribute('aria-controls')).toBe(false);

    view.type('글자');
    expect(view.names()).toHaveLength(5);
    expect(view.selected()).toEqual([]);
    expect(view.notice()).toBe('추천 5개. 위아래 화살표로 고르고 Enter로 넣으세요');
    const list = view.container.querySelector('[role="listbox"]');
    expect(list?.getAttribute('aria-label')).toBe('스타일 요청 추천');
    expect(view.textarea.getAttribute('aria-controls')).toBe(list?.id);
    expect(view.textarea.hasAttribute('aria-activedescendant')).toBe(false);

    expect(view.press('ArrowDown')).toBe(true);
    expect(view.textarea.getAttribute('aria-activedescendant')).toBe(view.options()[0]?.id);
    expect(view.selected()).toEqual(['글자 크게']);

    view.type('글자 크');
    expect(view.selected()).toEqual([]);
    expect(view.notice()).toContain('추천 2개');
  });

  it('↓는 끝에서 멈추고 ↑는 첫 항목에서 선택을 푼다 (FR-6)', () => {
    const view = setup();
    view.type('글자 크');
    expect(view.press('ArrowUp')).toBe(false);
    for (const expected of ['글자 크게', '글자 크기 16px', '글자 크기 16px']) {
      expect(view.press('ArrowDown')).toBe(true);
      expect(view.selected()).toEqual([expected]);
    }
    expect(view.press('ArrowUp')).toBe(true);
    expect(view.selected()).toEqual(['글자 크게']);
    expect(view.press('ArrowUp')).toBe(true);
    expect(view.selected()).toEqual([]);
    expect(view.names()).toHaveLength(2);
    expect(view.press('Tab')).toBe(false);
    expect(view.press('ArrowDown', { shiftKey: true })).toBe(false);
    expect(view.selected()).toEqual([]);
  });

  it('고르고 Enter 를 누르면 마지막 구절에 넣고 한 번 적용한다 (AC-3·AC-6)', () => {
    const view = setup();
    view.type('글자색 흰색, 배');
    view.onPreviewSchedule.mockClear();
    view.press('ArrowDown');
    expect(view.press('Enter')).toBe(true);
    expect(view.textarea.value).toBe('글자색 흰색, 배경색 초록색');
    expect(view.onPreviewApply.mock.calls).toEqual([['글자색 흰색, 배경색 초록색']]);
    expect(view.onPreviewSchedule).not.toHaveBeenCalled();
    expect(view.names()).toEqual([]);
    expect(view.notice()).toBe('');
  });

  it('클릭하면 넣고 한 번 적용한 뒤 입력란에 포커스를 둔다 (AC-2)', () => {
    const view = setup();
    view.type('글자');
    view.onPreviewSchedule.mockClear();
    const mouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    act(() => view.options()[3]?.dispatchEvent(mouseDown));
    // 막으면 조합이 끝나지 않은 채 값을 쓰게 된다.
    expect(mouseDown.defaultPrevented).toBe(false);
    act(() => view.options()[3]?.click());
    expect(view.textarea.value).toBe('글자색 파란색');
    expect(view.onPreviewApply.mock.calls).toEqual([['글자색 파란색']]);
    expect(view.onPreviewSchedule).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(view.textarea);
    expect(view.names()).toEqual([]);
  });

  it('고르지 않은 Enter 는 입력한 문장을 적용하고 Shift+Enter 는 막지 않는다 (AC-7)', () => {
    const view = setup();
    view.type('글자');
    view.press('ArrowDown');
    expect(view.press('Enter', { shiftKey: true })).toBe(false);
    expect(view.onPreviewApply).not.toHaveBeenCalled();
    view.press('ArrowUp');
    expect(view.press('Enter')).toBe(true);
    expect(view.onPreviewApply.mock.calls).toEqual([['글자']]);
    expect(view.textarea.value).toBe('글자');
    expect(view.names()).toEqual([]);
  });

  it('Escape 는 목록이 있을 때만 막고 다시 입력하면 다시 추천한다 (AC-8)', () => {
    const view = setup();
    view.type('글자');
    expect(view.press('Escape')).toBe(true);
    expect(view.names()).toEqual([]);
    expect(view.textarea.value).toBe('글자');
    expect(view.press('Escape')).toBe(false);
    expect(view.press('ArrowDown')).toBe(false);
    view.type('글');
    expect(view.names()).toHaveLength(5);
  });

  it.each([{ isComposing: true }, { keyCode: 229 }])(
    '조합 중(%j)에는 키를 가로채거나 값을 쓰지 않는다 (AC-5)',
    (init) => {
      const view = setup();
      act(() => view.textarea.dispatchEvent(new Event('compositionstart', { bubbles: true })));
      const writes: string[] = [];
      for (const value of ['글', '글ㅈ', '글잣']) {
        view.type(value);
        const spy = vi.spyOn(view.textarea, 'value', 'set');
        expect(view.names()).toContain('글자색 파란색');
        for (const key of ['ArrowDown', 'ArrowUp', 'Escape', 'Enter']) {
          expect(view.press(key, init)).toBe(false);
        }
        expect(view.selected()).toEqual([]);
        writes.push(...spy.mock.calls.map(([written]) => String(written)));
        spy.mockRestore();
      }
      expect(writes).toEqual([]);
      expect(view.onPreviewApply).not.toHaveBeenCalled();
      expect(view.textarea.value).toBe('글잣');
    },
  );

  it('조합 중에는 커서가 조합 글자 앞으로 보고되어도 목록을 유지한다 (FR-7)', () => {
    const view = setup();
    act(() => view.textarea.dispatchEvent(new Event('compositionstart', { bubbles: true })));
    view.type('글자');
    act(() => {
      view.textarea.setSelectionRange(1, 1);
      view.textarea.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
    });
    expect(view.names()).toHaveLength(5);
  });

  it.each(['keyup', 'click'])('커서가 문장 끝을 벗어나면 닫는다: %s (AC-4)', (type) => {
    const view = setup();
    view.type('글자');
    const fire = () => act(() => view.textarea.dispatchEvent(new Event(type, { bubbles: true })));
    fire();
    expect(view.names()).toHaveLength(5);
    view.textarea.setSelectionRange(1, 1);
    fire();
    expect(view.names()).toEqual([]);
  });

  it('입력마다 목록을 한 번만 바꾸고 타이머를 만들지 않는다 (AC-10)', () => {
    vi.useFakeTimers();
    const view = setup();
    for (const value of ['글', '글자', '글자 크']) {
      view.type(value);
      expect(view.names().length).toBeGreaterThan(0);
      expect(vi.getTimerCount()).toBe(0);
    }
    vi.useRealTimers();
  });

  it('버튼을 누르거나 값이 밖에서 바뀌면 닫는다', () => {
    const view = setup();
    view.type('글자');
    act(() =>
      view.container
        .querySelector<HTMLButtonElement>('[data-style-request-preview-action="apply"]')
        ?.click(),
    );
    expect(view.onPreviewApply.mock.calls).toEqual([['글자']]);
    expect(view.names()).toEqual([]);

    // 값을 받지 않는 부모: 입력란의 값이 마지막으로 친 값과 다르다.
    const { container } = render(
      <StyleRequestInput value="" onChange={() => undefined} onPreviewApply={() => undefined} />,
    );
    act(() => setTextareaValue(container.querySelector('textarea') as HTMLTextAreaElement, '글자'));
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(0);
  });

  it('편집 명령으로 넣어도 값은 한 번 바꾸고 예약 없이 한 번 적용한다 (AC-6)', () => {
    const execCommand = vi.fn((_command: string, _showUi: boolean, text: string) => {
      const textarea = document.activeElement as HTMLTextAreaElement;
      const { value, selectionStart, selectionEnd } = textarea;
      setTextareaValue(textarea, value.slice(0, selectionStart) + text + value.slice(selectionEnd));
      return true;
    });
    Object.defineProperty(document, 'execCommand', { value: execCommand, configurable: true });
    try {
      const view = setup();
      view.type('글자색 흰색, 백');
      view.onChangeSpy.mockClear();
      view.onPreviewSchedule.mockClear();
      act(() => view.options()[0]?.click());
      expect(execCommand.mock.calls).toEqual([['insertText', false, '배경색 초록색']]);
      expect(view.textarea.value).toBe('글자색 흰색, 배경색 초록색');
      expect(view.onChangeSpy.mock.calls).toEqual([['글자색 흰색, 배경색 초록색']]);
      expect(view.onPreviewApply.mock.calls).toEqual([['글자색 흰색, 배경색 초록색']]);
      expect(view.onPreviewSchedule).not.toHaveBeenCalled();
      expect(view.names()).toEqual([]);
    } finally {
      Reflect.deleteProperty(document, 'execCommand');
    }
  });

  it('고르기 버튼을 누르면 고르고 목록을 닫는다', () => {
    const onPreviewPick = vi.fn();
    const view = setup({
      onPreviewPick,
      previewState: {
        active: false,
        status: 'failed',
        appliedCount: 0,
        failures: [],
        choices: [{ choice: { kind: 'object-fit', source: '사진' }, pick: {} }],
      },
    });
    view.type('글자');
    expect(view.names()).toHaveLength(5);
    act(() =>
      view.container.querySelector<HTMLElement>('[data-style-request-choice] button')?.click(),
    );
    expect(onPreviewPick).toHaveBeenCalledTimes(1);
    expect(view.names()).toEqual([]);
  });

  it('미리보기 콜백이 없으면 추천하지 않는다', () => {
    const { container } = render(<Controlled />);
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    act(() => setTextareaValue(textarea, '글자'));
    expect(container.querySelector('[role="listbox"], [role="status"]')).toBeNull();
    expect(textarea.hasAttribute('aria-autocomplete')).toBe(false);
  });
});
