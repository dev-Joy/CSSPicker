import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { createBaseline } from '../lib/diff/baseline';
import { createEditItem, testStyleContext, UUID_A, UUID_B } from '../lib/testing/edit-item';
import { EditPanel } from './EditPanel';

afterEach(() => {
  cleanupDom();
  vi.unstubAllGlobals();
});

const baseline = createBaseline(
  [{ property: 'width', before: null, beforeComputed: '16px', matchedToken: 'var(--space)' }],
  [],
);

const sampleChange = {
  property: 'width',
  before: null,
  beforeComputed: '16px',
  after: '24px',
};

const createItem = (overrides: Parameters<typeof createEditItem>[0] = {}) =>
  createEditItem({
    baseline,
    edits: {},
    units: {},
    changes: [],
    styleContext: {
      ...testStyleContext,
      cssVariables: [{ name: '--primary', value: '#2563eb', scope: 'root' }],
    },
    ...overrides,
  });

const fireInput = (element: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
};

const advancedToggleOf = (container: HTMLElement): HTMLButtonElement =>
  container.querySelector('[data-advanced-toggle="true"]') as HTMLButtonElement;

const advancedContentOf = (container: HTMLElement): HTMLElement =>
  container.querySelector('#advanced-css-options') as HTMLElement;

// INT-20261206-185956 — 고급 옵션은 기본 접힘이므로 CSS 편집 요소 조작 전에 펼친다.
const openAdvanced = (container: HTMLElement): void => {
  const toggle = advancedToggleOf(container);
  if (toggle.getAttribute('aria-expanded') === 'false') {
    act(() => toggle.click());
  }
};

const sendButtonOf = (container: HTMLElement): HTMLButtonElement =>
  Array.from(container.querySelectorAll('button')).find((button) =>
    button.textContent?.includes('초안 모두 전송'),
  ) as HTMLButtonElement;

const badgesOf = (container: HTMLElement): string[] =>
  Array.from(container.querySelectorAll('[data-advanced-badge="true"]')).map(
    (badge) => badge.textContent ?? '',
  );

describe('EditPanel', () => {
  it('shows selection summary, token hints and plain language controls', () => {
    const { container } = render(
      <EditPanel
        item={createItem({
          edits: { width: '24' },
          units: { width: 'px' },
          changes: [sampleChange],
        })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    openAdvanced(container);
    expect(container.textContent).toContain('선택:');
    // FR-11 — 매칭이 없으면 cssVariables 상위 N개를 나열하지 않는다(fallback 제거).
    expect(container.querySelector('[data-token-hint="true"]')).toBeNull();
    expect(container.querySelector('[data-token-match-hint="true"]')).toBeNull();
    expect(container.textContent).toContain('기존 토큰 유지 권장: var(--space)');
    expect(container.querySelector('[data-property]')).toBeNull();
    expect(container.querySelector('[data-plain-controls]')).not.toBeNull();
    expect(container.querySelector('[data-plain-control="card.widthPx"]')).not.toBeNull();
    const prompt = container.querySelector(
      'textarea[aria-label="생성 프롬프트"]',
    ) as HTMLTextAreaElement;
    expect(prompt.value).toContain('- 폭: `width: 24px`');
  });

  it('passes cdpAvailable=false to HoverPinToggle and locks hover pin to stylesheet-clone (FR-3)', () => {
    const onHoverPinToggle = vi.fn();
    const { container } = render(
      <EditPanel
        item={createItem()}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
        hoverPinActive={false}
        hoverPinMode="stylesheet-clone"
        onHoverPinToggle={onHoverPinToggle}
        cdpAvailable={false}
      />,
    );
    openAdvanced(container);
    expect(container.querySelector('[data-hover-pin-cdp-unsupported="true"]')).not.toBeNull();
    expect(container.querySelector('option[value="chrome-debugger"]')).toBeNull();
    const hoverToggle = container.querySelector(
      'button[aria-label="마우스 올림 상태 고정 토글"]',
    ) as HTMLButtonElement;
    act(() => hoverToggle.click());
    expect(onHoverPinToggle).toHaveBeenCalledWith(true, 'stylesheet-clone');
  });

  it('blocks sending when only a note is present (E-09)', () => {
    const { container } = render(
      <EditPanel
        item={createItem({ note: '메모만' })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    const send = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('초안 모두 전송'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect(container.textContent).toContain(
      '전송 불가: 속성 변경, 직접 CSS 입력, 스타일 요청 중 하나를 입력하세요',
    );
  });

  it('enables sending for a styleRequest-only item and renders the style request input (INT-20261206-005538)', () => {
    const onChange = vi.fn();
    const { container } = render(
      <EditPanel
        item={createItem({ styleRequest: '배경색 토마토로' })}
        onChange={onChange}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    const send = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('초안 모두 전송'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(false);
    expect(container.textContent).not.toContain('전송 불가');

    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    expect(textarea.value).toBe('배경색 토마토로');
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, '글자색 흰색');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith({ styleRequest: '글자색 흰색' });
  });

  it('uses the headless sendLabel and honours sendDisabled (INT-20261215-140846)', () => {
    const onSend = vi.fn();
    const view = render(
      <EditPanel
        item={createItem({ styleRequest: '배경색 토마토로' })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={onSend}
        sendLabel="적용"
      />,
    );
    const apply = Array.from(view.container.querySelectorAll('button')).find(
      (button) => button.textContent === '적용',
    ) as HTMLButtonElement;
    expect(apply.disabled).toBe(false);
    expect(view.container.textContent).not.toContain('초안 모두 전송');
    act(() => apply.click());
    expect(onSend).toHaveBeenCalledTimes(1);

    view.rerender(
      <EditPanel
        item={createItem({ styleRequest: '배경색 토마토로' })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={onSend}
        sendLabel="적용"
        sendDisabled
      />,
    );
    const locked = Array.from(view.container.querySelectorAll('button')).find(
      (button) => button.textContent === '적용',
    ) as HTMLButtonElement;
    expect(locked.disabled).toBe(true);
  });

  it('forwards plain control, pseudoState and preview changes', () => {
    const onChange = vi.fn();
    const onPreviewToggle = vi.fn();
    const { container } = render(
      <EditPanel
        item={createItem()}
        onChange={onChange}
        onPreviewToggle={onPreviewToggle}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );

    const input = container.querySelector('input[aria-label="폭"]') as HTMLInputElement;
    act(() => fireInput(input, '480'));
    expect(onChange).toHaveBeenCalledWith({
      edits: { width: '480' },
      units: { width: 'px' },
    });

    openAdvanced(container);
    const pseudo = container.querySelector('select[aria-label="요소 상태"]') as HTMLSelectElement;
    act(() => {
      pseudo.value = 'hover';
      pseudo.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith({ pseudoState: 'hover' });

    const preview = container.querySelector('input[aria-label="미리보기"]') as HTMLInputElement;
    act(() => preview.click());
    expect(onPreviewToggle).toHaveBeenCalledWith(false);
  });

  it('shows plain state labels while keeping option values (INT-20261224-130819 U-2)', () => {
    const { container } = render(
      <EditPanel
        item={createItem()}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    openAdvanced(container);
    const options = Array.from(
      container.querySelectorAll<HTMLOptionElement>('select[aria-label="요소 상태"] option'),
    );
    expect(options.map((option) => [option.value, option.textContent])).toEqual([
      ['default', '기본'],
      ['hover', '마우스 올림'],
      ['focus', '포커스(입력 중)'],
      ['active', '누르는 중'],
    ]);
  });

  it('names the hover state in the prompt of a hover item (INT-20261225-011034 AC-2)', () => {
    const { container } = render(
      <EditPanel
        item={createItem({
          styleContext: { ...testStyleContext, pseudoState: 'hover' },
          styleRequest: '글자 흰색',
        })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    const prompt = container.querySelector(
      'textarea[aria-label="생성 프롬프트"]',
    ) as HTMLTextAreaElement;
    expect(prompt.value).toContain('요소의 hover 상태 스타일을');
    expect(prompt.value).toContain('- 기본 상태의 값은 바꾸지 말아줘.');
  });

  it('drops the declaration rows and renders a prompt for the item (AC-1·AC-7)', () => {
    const { container } = render(
      <EditPanel
        item={createItem({
          edits: { width: '24' },
          units: { width: 'px' },
          changes: [sampleChange],
        })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    expect(container.querySelector('[data-property]')).toBeNull();
    expect(container.querySelector('code')).toBeNull();

    const prompt = container.querySelector(
      'textarea[aria-label="생성 프롬프트"]',
    ) as HTMLTextAreaElement;
    expect(prompt.readOnly).toBe(true);
    expect(prompt.value).toContain('/repo/src/App.tsx의 `App` 요소 스타일을');
    expect(prompt.value).toContain('■ 카드 — `App` (/repo/src/App.tsx)');
    expect(prompt.value).toContain('- 폭: `width: 24px`');
    expect(prompt.value).toContain('■ 제약');
  });

  it('reflects the style request but never the note in the prompt (INT-20261211-002003 AC-7)', () => {
    const { container } = render(
      <EditPanel
        item={createItem({ styleRequest: '배경색 토마토로', note: '참고용 메모 문구' })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    const prompt = container.querySelector(
      'textarea[aria-label="생성 프롬프트"]',
    ) as HTMLTextAreaElement;
    expect(prompt).not.toBeNull();
    expect(prompt.value).toContain('■ 스타일 변경 요청(자연어)\n- 배경색 토마토로');
    expect(prompt.value).toContain(
      '- 스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘.',
    );
    expect(prompt.value).not.toContain('참고용 메모 문구');
    // 변경 0건 — 미변경 컨트롤 현재값은 나열하지 않는다.
    expect(prompt.value).not.toContain('width:');
  });

  it('hides the prompt when nothing changed and no style request is given', () => {
    const { container } = render(
      <EditPanel
        item={createItem()}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    expect(container.querySelector('[data-plain-controls]')).not.toBeNull();
    expect(container.querySelector('textarea[aria-label="생성 프롬프트"]')).toBeNull();
  });

  it('hides the prompt block when no plain control is exposed', () => {
    const { container } = render(
      <EditPanel
        item={createItem({ baseline: createBaseline([], []) })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    expect(container.querySelector('[data-plain-controls-empty="true"]')).not.toBeNull();
    expect(container.querySelector('textarea[aria-label="생성 프롬프트"]')).toBeNull();
  });

  it('rekeys the plain controls when the changeId switches', () => {
    const onChange = vi.fn();

    const view = render(
      <EditPanel
        item={createItem({ changeId: UUID_A })}
        onChange={onChange}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    const cardTab = view.container.querySelector<HTMLButtonElement>(
      '[data-plain-group-tab="action"]',
    );
    act(() => cardTab?.click());
    expect(
      view.container.querySelector('[data-plain-group-tab="action"]')?.getAttribute('aria-pressed'),
    ).toBe('true');

    // 같은 baseline 이라도 changeId 가 바뀌면 기본 활성 그룹(card)으로 되돌린다.
    view.rerender(
      <EditPanel
        item={createItem({ changeId: UUID_B })}
        onChange={onChange}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    expect(
      view.container.querySelector('[data-plain-group-tab="card"]')?.getAttribute('aria-pressed'),
    ).toBe('true');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('requires the instance impact confirmation before sending', () => {
    const onConfirmInstance = vi.fn();
    const { container } = render(
      <EditPanel
        item={createItem({ changes: [sampleChange], instanceCount: 20, instanceConfirmed: false })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={onConfirmInstance}
        onSend={() => undefined}
      />,
    );
    expect(container.textContent).toContain('함께 바뀌는 요소: 20개');
    expect(container.textContent).toContain('전송 불가: 함께 바뀌는 요소 확인 체크가 필요합니다');
    const send = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('초안 모두 전송'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    const checkbox = container.querySelector(
      'input[type="checkbox"]:not([aria-label="미리보기"])',
    ) as HTMLInputElement;
    act(() => checkbox.click());
    expect(onConfirmInstance).toHaveBeenCalledTimes(1);
  });

  it('surfaces the rawCss escape error inline', () => {
    const { container } = render(
      <EditPanel
        item={createItem({ rawCss: '.x { color: red; }' })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    openAdvanced(container);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "중괄호({ })는 사용할 수 없습니다 — 특정 상태에만 적용하려면 '요소 상태'에서 고르세요",
    );
  });

  it('enables sending when at least one change exists', () => {
    const onSend = vi.fn();
    const { container } = render(
      <EditPanel
        item={createItem({ changes: [sampleChange] })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={onSend}
      />,
    );
    const send = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('초안 모두 전송'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(false);
    act(() => send.click());
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('surfaces authored token hints with the resolved value (FR-11)', () => {
    const authoredBaseline = createBaseline(
      [
        {
          property: 'color',
          before: 'var(--primary)',
          beforeComputed: '#2563eb',
          matchedToken: 'var(--primary)',
          resolvedTokenValue: '#2563eb',
        },
      ],
      [],
    );
    const { container } = render(
      <EditPanel
        item={createItem({ baseline: authoredBaseline })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    openAdvanced(container);

    expect(container.querySelector('[data-authored-token-hint="true"]')?.textContent).toContain(
      '기존 토큰 유지 권장: var(--primary) (#2563eb)',
    );
  });

  it('shows a token hint only when an after value matches a css variable (FR-11)', () => {
    const matching = render(
      <EditPanel
        item={createItem({ changes: [{ ...sampleChange, after: '#2563eb' }] })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    openAdvanced(matching.container);
    expect(
      matching.container.querySelector('[data-token-match-hint="true"]')?.textContent,
    ).toContain('기존 토큰 유지 권장: var(--primary)');
    matching.unmount();

    const mismatch = render(
      <EditPanel
        item={createItem({ changes: [{ ...sampleChange, after: '#ff0000' }] })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    expect(mismatch.container.querySelector('[data-token-match-hint="true"]')).toBeNull();
    expect(mismatch.container.querySelector('[data-token-hint="true"]')).toBeNull();
  });

  it('renders the detached target badge (E-14)', () => {
    const { container } = render(
      <EditPanel
        item={createItem({ detachedTarget: true })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    expect(container.querySelector('[data-detached-target="true"]')?.textContent).toContain(
      '화면에서 찾을 수 없음',
    );
  });

  it('passes the CORS blocked count to the hover pin toggle (E-02)', () => {
    const { container } = render(
      <EditPanel
        item={createItem()}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
        hoverPinBlockedCount={3}
        onHoverPinToggle={() => undefined}
      />,
    );
    openAdvanced(container);
    expect(container.querySelector('[data-hover-blocked="true"]')?.textContent).toContain('(3개)');
  });

  it('wires the hover pin toggle and renders its fallback badge (FR-09)', () => {
    const onHoverPinToggle = vi.fn();
    const { container } = render(
      <EditPanel
        item={createItem()}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
        hoverPinActive
        hoverPinMode="chrome-debugger"
        hoverPinFallback="attach-failed"
        onHoverPinToggle={onHoverPinToggle}
      />,
    );
    openAdvanced(container);

    expect(container.querySelector('[aria-label="마우스 올림 상태 고정"]')).not.toBeNull();
    expect(container.textContent).toContain(
      '마우스 올림 효과가 보이지 않으면 고급 방식을 선택하세요',
    );
    expect(container.querySelector('[data-hover-fallback="true"]')?.textContent).toContain(
      '기본 방식으로 바꿨습니다',
    );

    const button = container.querySelector(
      'button[aria-label="마우스 올림 상태 고정 토글"]',
    ) as HTMLButtonElement;
    act(() => button.click());
    expect(onHoverPinToggle).toHaveBeenCalledWith(false, 'chrome-debugger');
  });

  it('wraps a long source location in the selection summary (FR-2)', () => {
    const longFile = `/Users/dev/${'nested-directory/'.repeat(14)}ZBCButton.tsx`;
    const item = createItem({
      reactTarget: {
        ...createItem().reactTarget,
        location: { file: longFile, line: 125, column: 25, source: 'debugSource' },
      },
    });
    const expected = `${longFile}:125:25`;
    expect(expected.length).toBeGreaterThanOrEqual(200);
    const { container } = render(
      <EditPanel
        item={item}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );

    const summary = container.querySelector('[data-selection-summary="true"]') as HTMLElement;
    const location = Array.from(summary.querySelectorAll('span')).find(
      (element) => element.textContent === expected,
    ) as HTMLElement;
    expect(location).toBeDefined();
    expect(location.classList.contains('[overflow-wrap:anywhere]')).toBe(true);
    expect(location.classList.contains('truncate')).toBe(false);
    expect(container.textContent).toContain(expected);
  });

  describe('advanced options disclosure (INT-20261206-185956)', () => {
    const renderPanel = (
      item: ReturnType<typeof createItem>,
      onChange: (patch: unknown) => void = () => undefined,
    ) => (
      <EditPanel
        item={item}
        onChange={onChange}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
        onHoverPinToggle={() => undefined}
      />
    );

    it('collapses CSS editing controls by default (T1)', () => {
      const { container } = render(renderPanel(createItem()));
      const toggle = advancedToggleOf(container);
      const content = advancedContentOf(container);
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(content.hidden).toBe(true);
      expect(content.querySelector('[data-property]')).toBeNull();
      expect(content.querySelector('#raw-css')).not.toBeNull();
      expect(content.querySelector('select[aria-label="요소 상태"]')).not.toBeNull();
      expect(content.querySelector('[data-authored-token-hint="true"]')).not.toBeNull();
      expect(content.querySelector('[aria-label="마우스 올림 상태 고정"]')).not.toBeNull();
    });

    it('orders header, style request, note, toggle and send button (T2)', () => {
      const { container } = render(renderPanel(createItem()));
      const ordered = [
        container.querySelector('header'),
        container.querySelector('#edit-style-request'),
        container.querySelector('#edit-note'),
        advancedToggleOf(container),
        sendButtonOf(container),
      ] as HTMLElement[];
      ordered.forEach((element) => expect(element).not.toBeNull());
      for (let index = 1; index < ordered.length; index += 1) {
        const previous = ordered[index - 1] as HTMLElement;
        const current = ordered[index] as HTMLElement;
        expect(
          previous.compareDocumentPosition(current) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      }
      const content = advancedContentOf(container);
      expect(content.querySelector('#edit-style-request')).toBeNull();
      expect(content.querySelector('#edit-note')).toBeNull();
    });

    it('toggles open and closed without emitting draft changes (T3)', () => {
      const onChange = vi.fn();
      const { container } = render(renderPanel(createItem(), onChange));
      const toggle = advancedToggleOf(container);
      act(() => toggle.click());
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      expect(advancedContentOf(container).hidden).toBe(false);
      act(() => toggle.click());
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(advancedContentOf(container).hidden).toBe(true);
      expect(onChange).toHaveBeenCalledTimes(0);
    });

    it('uses a native button wired to the content region (T4)', () => {
      const { container } = render(renderPanel(createItem()));
      const toggle = advancedToggleOf(container);
      expect(toggle.tagName).toBe('BUTTON');
      expect(toggle.getAttribute('type')).toBe('button');
      expect(toggle.getAttribute('aria-controls')).toBe(advancedContentOf(container).id);
    });

    it('summarizes collapsed edits as badges (T5)', () => {
      const changed = render(renderPanel(createItem({ changes: [sampleChange] })));
      expect(badgesOf(changed.container)).toEqual(['변경 1건']);
      changed.unmount();

      const raw = render(renderPanel(createItem({ rawCss: 'color: red;' })));
      expect(badgesOf(raw.container)).toEqual(['직접 CSS 입력']);
      raw.unmount();

      const hover = render(
        renderPanel(createItem({ styleContext: { ...testStyleContext, pseudoState: 'hover' } })),
      );
      expect(badgesOf(hover.container)).toEqual(['상태: 마우스 올림']);
      hover.unmount();

      const empty = render(renderPanel(createItem()));
      expect(badgesOf(empty.container)).toEqual([]);
    });

    it('keeps expansion for the same item and collapses on item switch (T6)', () => {
      const view = render(renderPanel(createItem({ rawCss: 'color: red;' })));
      openAdvanced(view.container);

      view.rerender(renderPanel(createItem({ rawCss: 'color: blue;' })));
      expect(advancedToggleOf(view.container).getAttribute('aria-expanded')).toBe('true');
      expect(advancedContentOf(view.container).hidden).toBe(false);
      expect((view.container.querySelector('#raw-css') as HTMLTextAreaElement).value).toBe(
        'color: blue;',
      );

      view.rerender(renderPanel(createItem({ changeId: UUID_B, changes: [sampleChange] })));
      expect(advancedToggleOf(view.container).getAttribute('aria-expanded')).toBe('false');
      expect(advancedContentOf(view.container).hidden).toBe(true);
      expect(badgesOf(view.container)).toContain('변경 1건');

      // A 재선택(B → A) 시에도 이전 펼침이 복원되지 않고 기본 접힘이어야 한다.
      view.rerender(renderPanel(createItem({ rawCss: 'color: blue;' })));
      expect(advancedToggleOf(view.container).getAttribute('aria-expanded')).toBe('false');
      expect(advancedContentOf(view.container).hidden).toBe(true);
    });

    it('keeps send gating outside the collapsed area (T7)', () => {
      const styleOnly = render(renderPanel(createItem({ styleRequest: '버튼을 더 크게' })));
      expect(advancedToggleOf(styleOnly.container).getAttribute('aria-expanded')).toBe('false');
      expect(sendButtonOf(styleOnly.container).disabled).toBe(false);
      styleOnly.unmount();

      const noteOnly = render(renderPanel(createItem({ note: '메모만' })));
      expect(sendButtonOf(noteOnly.container).disabled).toBe(true);
      expect(noteOnly.container.querySelector('[data-send-block="true"]')).not.toBeNull();
      noteOnly.unmount();

      const impact = render(
        renderPanel(
          createItem({ changes: [sampleChange], instanceCount: 20, instanceConfirmed: false }),
        ),
      );
      const content = advancedContentOf(impact.container);
      const checkbox = impact.container.querySelector(
        'input[type="checkbox"]:not([aria-label="미리보기"])',
      ) as HTMLInputElement;
      expect(checkbox).not.toBeNull();
      expect(content.contains(checkbox)).toBe(false);
      expect(sendButtonOf(impact.container).disabled).toBe(true);
    });

    it('explains that the note is not interpreted as an instruction (T8)', () => {
      const { container } = render(renderPanel(createItem()));
      expect(container.querySelector('[data-note-hint="true"]')?.textContent).toContain(
        '지시로 해석되지 않아요',
      );
    });
  });

  describe('natural language inline preview wiring (INT-20261218-123839)', () => {
    it('forwards preview callbacks and state to StyleRequestInput while keeping send gating', () => {
      const onChange = vi.fn();
      const onPreviewApply = vi.fn();
      const onPreviewCancel = vi.fn();
      const onPreviewConfirm = vi.fn();
      const previewState = {
        active: true,
        status: 'partial' as const,
        appliedCount: 1,
        failures: [
          {
            input: '예쁘게',
            reason: 'relative-or-ambiguous' as const,
            deferredToAgent: true,
          },
        ],
      };
      const { container } = render(
        <EditPanel
          item={createItem({ styleRequest: '배경색 토마토, 예쁘게' })}
          onChange={onChange}
          onPreviewToggle={() => undefined}
          onConfirmInstance={() => undefined}
          onSend={() => undefined}
          onStyleRequestPreviewApply={onPreviewApply}
          onStyleRequestPreviewCancel={onPreviewCancel}
          onStyleRequestPreviewConfirm={onPreviewConfirm}
          styleRequestPreview={previewState}
        />,
      );
      const applyButton = container.querySelector(
        'button[data-style-request-preview-action="apply"]',
      ) as HTMLButtonElement;
      expect(applyButton).not.toBeNull();
      act(() => applyButton.click());
      expect(onPreviewApply).toHaveBeenCalledWith('배경색 토마토, 예쁘게');
      act(() =>
        (
          container.querySelector(
            'button[data-style-request-preview-action="cancel"]',
          ) as HTMLButtonElement
        ).click(),
      );
      expect(onPreviewCancel).toHaveBeenCalledTimes(1);
      act(() =>
        (
          container.querySelector(
            'button[data-style-request-preview-action="confirm"]',
          ) as HTMLButtonElement
        ).click(),
      );
      expect(onPreviewConfirm).toHaveBeenCalledTimes(1);
      expect(container.querySelector('[aria-live="polite"] [data-agent-handoff]')).not.toBeNull();
      expect(sendButtonOf(container).disabled).toBe(false);
      expect(container.querySelector('[data-send-block="true"]')).toBeNull();
    });

    it('keeps the legacy no-preview UI when optional preview props are omitted', () => {
      const { container } = render(
        <EditPanel
          item={createItem({ styleRequest: '배경색 토마토' })}
          onChange={() => undefined}
          onPreviewToggle={() => undefined}
          onConfirmInstance={() => undefined}
          onSend={() => undefined}
        />,
      );
      expect(container.querySelector('[data-style-request-preview-action="apply"]')).toBeNull();
      expect(container.querySelector('[data-style-request-preview-status="true"]')).toBeNull();
    });
  });

  it('문장이 같은 다른 요소를 골라도 추천 목록을 닫는다 (INT-20261225-011041 AC-14)', () => {
    const panelFor = (changeId: string, styleRequest: string) => (
      <EditPanel
        item={createItem({ changeId, styleRequest })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
        onStyleRequestPreviewApply={() => undefined}
      />
    );
    const { container, rerender } = render(panelFor(UUID_A, '글'));
    const textarea = container.querySelector('#edit-style-request') as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    act(() => {
      setter?.call(textarea, '글자');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    rerender(panelFor(UUID_A, '글자'));
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(5);
    rerender(panelFor(UUID_B, '글자'));
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(0);
  });

  it('요소를 여러 번 바꿔도 배치와 입력란은 하나씩이다 (INT-20261225-011041)', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const panelFor = (changeId: string) => (
      <EditPanel
        item={createItem({ changeId })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
        onStyleRequestPreviewApply={() => undefined}
        layout={{
          applyLayout: () => undefined,
          resetLayout: () => undefined,
          choose: () => undefined,
          pick: () => undefined,
        }}
      />
    );
    const { container, rerender } = render(panelFor(UUID_A));
    const gaps = 'input[aria-label="요소 사이 간격"]';
    for (const changeId of [UUID_B, 'change-c', UUID_A]) {
      rerender(panelFor(changeId));
      expect(container.querySelectorAll(gaps)).toHaveLength(1);
      expect(container.querySelectorAll('#edit-style-request')).toHaveLength(1);
    }
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it('전송 버튼을 누르면 전송하고 추천 목록을 닫는다 (INT-20261225-011041)', () => {
    const onSend = vi.fn();
    const panelFor = (styleRequest: string) => (
      <EditPanel
        item={createItem({ styleRequest })}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={onSend}
        onStyleRequestPreviewApply={() => undefined}
      />
    );
    const { container, rerender } = render(panelFor('글'));
    const textarea = container.querySelector('#edit-style-request') as HTMLTextAreaElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        textarea,
        '글자',
      );
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    rerender(panelFor('글자'));
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(5);
    act(() => sendButtonOf(container).click());
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(0);
  });
});
