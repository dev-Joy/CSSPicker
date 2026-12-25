import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBaseline } from '../lib/diff/baseline';
import { createEditItem } from '../lib/testing/edit-item';
import type { AuthoredDeclaration } from '../lib/messages/types';
import { SHADOW_VALUE_OF } from '../lib/playground/catalog';
import { cleanupDom, render } from '../lib/testing/render';
import { PlainControlsSection } from './PlainControlsSection';

// AC-3·AC-4·AC-5 — 그룹 탭·컨트롤 값·DraftPatch 변환.

afterEach(() => {
  cleanupDom();
  vi.restoreAllMocks();
});

const baselineOf = (...declarations: readonly (readonly [string, string])[]) =>
  createBaseline(
    declarations.map(([property, before]): AuthoredDeclaration => ({
      property,
      before,
      beforeComputed: before,
    })),
    [],
  );

const CARD_BASELINE = baselineOf(
  ['padding', '38px'],
  ['border-radius', '20px'],
  ['box-shadow', SHADOW_VALUE_OF.strong],
  ['border', '1px solid rgb(0, 0, 0)'],
);

const renderSection = (baseline: ReturnType<typeof baselineOf>, onChange = vi.fn()) => {
  const view = render(
    <PlainControlsSection item={createEditItem({ baseline })} onChange={onChange} />,
  );
  return { ...view, onChange };
};

const fireInput = (element: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
};

const tabTexts = (container: HTMLElement): string[] =>
  Array.from(container.querySelectorAll('[data-plain-group-tab]')).map(
    (tab) => tab.textContent ?? '',
  );

const activeTab = (container: HTMLElement): string | null | undefined =>
  Array.from(container.querySelectorAll<HTMLButtonElement>('[data-plain-group-tab]'))
    .find((tab) => tab.getAttribute('aria-pressed') === 'true')
    ?.getAttribute('data-plain-group-tab');

describe('PlainControlsSection', () => {
  it('renders the matched groups as tabs with the busiest group active', () => {
    const { container } = renderSection(CARD_BASELINE);

    expect(container.querySelector('[data-plain-controls]')).not.toBeNull();
    expect(container.querySelector('[aria-label="쉬운말 스타일"]')).not.toBeNull();
    expect(tabTexts(container)).toEqual(['카드', '입력 필드', '버튼·링크']);
    expect(activeTab(container)).toBe('card');
    for (const key of ['card.paddingPx', 'card.radiusPx', 'card.shadow', 'card.border']) {
      expect(container.querySelector(`[data-plain-control="${key}"]`)).not.toBeNull();
    }
    // width 미매칭 컨트롤은 렌더하지 않는다(D-02).
    expect(container.querySelector('[data-plain-control="card.widthPx"]')).toBeNull();
    expect(container.querySelector('[aria-label="패딩"]')).not.toBeNull();
    expect(container.querySelector('[aria-label="그림자 선택지"]')).not.toBeNull();
  });

  it('switches the control set when another group tab is selected', () => {
    const { container } = renderSection(CARD_BASELINE);

    const fieldTab = container.querySelector<HTMLButtonElement>('[data-plain-group-tab="field"]');
    act(() => fieldTab?.click());

    expect(activeTab(container)).toBe('field');
    expect(container.querySelector('[data-plain-control="field.inputRadiusPx"]')).not.toBeNull();
    expect(container.querySelector('[data-plain-control="card.paddingPx"]')).toBeNull();
  });

  it('forwards a slider change as a px DraftPatch (AC-4)', () => {
    const { container, onChange } = renderSection(CARD_BASELINE);
    const slider = container.querySelector<HTMLInputElement>('input[aria-label="패딩 슬라이더"]');

    act(() => {
      if (slider !== null) fireInput(slider, '45');
    });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ edits: { padding: '45' }, units: { padding: 'px' } });
  });

  it('forwards a shadow level and a border toggle (AC-5)', () => {
    const { container, onChange } = renderSection(CARD_BASELINE);

    const medium = Array.from(
      container.querySelectorAll<HTMLButtonElement>('[aria-label="그림자 선택지"] button'),
    ).find((button) => button.textContent === '보통');
    act(() => medium?.click());
    expect(onChange).toHaveBeenCalledWith({ edits: { 'box-shadow': SHADOW_VALUE_OF.medium } });

    const border = container.querySelector<HTMLInputElement>('input[aria-label="테두리 표시"]');
    expect(border?.checked).toBe(true);
    act(() => border?.click());
    expect(onChange).toHaveBeenCalledWith({ edits: { border: 'none' } });
  });

  it('marks unsupported units and blocks the control', () => {
    const { container } = renderSection(baselineOf(['padding', '5%']));
    const input = container.querySelector<HTMLInputElement>('input[aria-label="패딩"]');
    const slider = container.querySelector<HTMLInputElement>('input[aria-label="패딩 슬라이더"]');

    expect(input?.disabled).toBe(true);
    expect(slider?.disabled).toBe(true);
    expect(
      container.querySelector('[data-plain-control-reason="card.paddingPx"]')?.textContent,
    ).toBe('% 단위로 지정되어 직접 조정할 수 없습니다');

    // INT-20261224-125449 U-4 — 비활성 입력은 사유 문단을 설명으로 가리킨다.
    const reasonId = container.querySelector('[data-plain-control-reason="card.paddingPx"]')?.id;
    expect(reasonId).toBeTruthy();
    expect(input?.getAttribute('aria-describedby')).toBe(reasonId);
    expect(slider?.getAttribute('aria-describedby')).toBe(reasonId);
  });

  it('leaves supported controls without a reason link (INT-20261224-125449 U-4)', () => {
    const { container } = renderSection(CARD_BASELINE);
    for (const label of ['패딩', '패딩 슬라이더']) {
      const input = container.querySelector(`input[aria-label="${label}"]`);
      expect(input).not.toBeNull();
      expect(input?.hasAttribute('aria-describedby')).toBe(false);
    }
  });

  it('shows the empty state when no catalog property is authored', () => {
    const { container } = renderSection(baselineOf(['display', 'flex'], ['gap', '8px']));

    expect(tabTexts(container)).toEqual([]);
    expect(container.querySelector('[data-plain-controls-empty="true"]')?.textContent).toContain(
      '이 요소에서 쉬운말로 조정할 수 있는 항목이 없습니다',
    );
  });

  it('keeps the active group for the same item and resets on item switch', () => {
    const view = render(
      <PlainControlsSection
        item={createEditItem({ baseline: CARD_BASELINE })}
        onChange={vi.fn()}
      />,
    );
    act(() =>
      view.container.querySelector<HTMLButtonElement>('[data-plain-group-tab="action"]')?.click(),
    );
    expect(activeTab(view.container)).toBe('action');

    view.rerender(
      <PlainControlsSection
        item={createEditItem({ baseline: CARD_BASELINE })}
        onChange={vi.fn()}
      />,
    );
    expect(activeTab(view.container)).toBe('action');

    view.rerender(
      <PlainControlsSection
        item={createEditItem({ changeId: 'another-item', baseline: CARD_BASELINE })}
        onChange={vi.fn()}
      />,
    );
    expect(activeTab(view.container)).toBe('card');
  });

  it('keeps the fallback badge from shrinking (INT-20261224-130822 U-4)', () => {
    const { container } = renderSection(baselineOf(['box-shadow', '0 0 9px red']));
    expect(container.querySelector('[data-fallback-key]')?.classList).toContain('shrink-0');
  });
});
