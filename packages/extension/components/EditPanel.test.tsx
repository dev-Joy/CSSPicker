import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { createBaseline } from '../lib/diff/baseline';
import { createEditItem, testStyleContext } from '../lib/testing/edit-item';
import { EditPanel } from './EditPanel';

afterEach(() => {
  cleanupDom();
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

describe('EditPanel', () => {
  it('shows selection summary, token hints and declaration rows', () => {
    const { container } = render(
      <EditPanel
        item={createItem()}
        onChange={() => undefined}
        onPreviewToggle={() => undefined}
        onConfirmInstance={() => undefined}
        onSend={() => undefined}
      />,
    );
    expect(container.textContent).toContain('선택:');
    // FR-11 — 매칭이 없으면 cssVariables 상위 N개를 나열하지 않는다(fallback 제거).
    expect(container.querySelector('[data-token-hint="true"]')).toBeNull();
    expect(container.querySelector('[data-token-match-hint="true"]')).toBeNull();
    expect(container.textContent).toContain('기존 토큰 유지 권장: var(--space)');
    expect(container.querySelector('[data-property="width"]')).not.toBeNull();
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
      button.textContent?.includes('Pending 일괄 전송'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect(container.textContent).toContain(
      '전송 불가: 속성 변경, Raw CSS 또는 스타일 요청이 1개 이상 필요',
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
      button.textContent?.includes('Pending 일괄 전송'),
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

  it('forwards declaration, pseudoState and preview changes', () => {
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

    const input = container.querySelector('input[aria-label="width 값"]') as HTMLInputElement;
    act(() => fireInput(input, '24px'));
    expect(onChange).toHaveBeenCalledWith({
      edits: { width: '24px' },
      units: { width: 'px' },
    });

    const pseudo = container.querySelector(
      'select[aria-label="상태(pseudoState)"]',
    ) as HTMLSelectElement;
    act(() => {
      pseudo.value = 'hover';
      pseudo.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith({ pseudoState: 'hover' });

    const preview = container.querySelector('input[aria-label="프리뷰"]') as HTMLInputElement;
    act(() => preview.click());
    expect(onPreviewToggle).toHaveBeenCalledWith(false);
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
    expect(container.textContent).toContain('영향 인스턴스: 20개');
    const send = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Pending 일괄 전송'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    const checkbox = container.querySelector(
      'input[type="checkbox"]:not([aria-label="프리뷰"])',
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
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      '조건부 스타일은 pseudoState·viewportWidth·colorScheme 컨텍스트로 지정하세요',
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
      button.textContent?.includes('Pending 일괄 전송'),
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
      '타깃 분리됨',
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

    expect(container.querySelector('[aria-label="hover 고정"]')).not.toBeNull();
    expect(container.textContent).toContain('JS hover 미재현 시 debugger 옵션 사용');
    expect(container.querySelector('[data-hover-fallback="true"]')?.textContent).toContain(
      '스타일 복제 모드로 전환',
    );

    const button = container.querySelector(
      'button[aria-label="hover 고정 토글"]',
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
});
