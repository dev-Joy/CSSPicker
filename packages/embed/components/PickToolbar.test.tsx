import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { PickToolbar } from './PickToolbar';

afterEach(() => {
  cleanupDom();
});

describe('PickToolbar', () => {
  it('reflects the active state through aria-pressed', () => {
    const { container, rerender } = render(
      <PickToolbar active={false} onToggle={() => undefined} />,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.textContent).toBe('요소 선택 시작');

    rerender(<PickToolbar active onToggle={() => undefined} />);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.textContent).toBe('요소 선택 끄기');
  });

  it('emphasizes the Pick toggle with a filled button and a decorative icon', () => {
    const { container, rerender } = render(
      <PickToolbar active={false} onToggle={() => undefined} onToggleMove={() => undefined} />,
    );
    const [pick, move] = Array.from(container.querySelectorAll('button'));
    expect(pick?.className).toContain('cp-pick');
    expect(pick?.className).toContain('text-white');
    expect(pick?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(move?.className).not.toContain('cp-pick');
    expect(move?.className).toContain('bg-white');
    expect(container.querySelector('.cp-live')).toBeNull();

    rerender(<PickToolbar active onToggle={() => undefined} onToggleMove={() => undefined} />);
    const live = container.querySelector('.cp-live');
    expect(live?.textContent).toBe('선택 중');
    expect(live?.closest('button')).toBeNull();
  });

  it('invokes onToggle and respects disabled', () => {
    const onToggle = vi.fn();
    const { container, rerender } = render(<PickToolbar active={false} onToggle={onToggle} />);
    const button = container.querySelector('button') as HTMLButtonElement;
    act(() => {
      button.click();
    });
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<PickToolbar active={false} disabled onToggle={onToggle} />);
    expect(button.disabled).toBe(true);
  });

  it('disables move Undo/Redo while history is locked (FR-09.2)', () => {
    const buttonsOf = (container: HTMLElement) => ({
      undo: container.querySelector('[aria-label="순서 바꾸기 되돌리기"]') as HTMLButtonElement,
      redo: container.querySelector('[aria-label="순서 바꾸기 다시 실행"]') as HTMLButtonElement,
    });
    const props = {
      active: false,
      onToggle: () => undefined,
      undoCount: 1,
      redoCount: 1,
      onUndoMove: () => undefined,
      onRedoMove: () => undefined,
    };
    const { container, rerender } = render(<PickToolbar {...props} />);
    expect(buttonsOf(container).undo.disabled).toBe(false);
    expect(buttonsOf(container).redo.disabled).toBe(false);

    rerender(<PickToolbar {...props} moveHistoryDisabled />);
    expect(buttonsOf(container).undo.disabled).toBe(true);
    expect(buttonsOf(container).redo.disabled).toBe(true);
  });

  it('explains the layer keys while picking (INT-20261224-130821 U-6)', () => {
    const { container, rerender } = render(<PickToolbar active onToggle={() => undefined} />);
    expect(container.textContent).toContain('↑/↓ 키로 바깥쪽·안쪽 요소');
    rerender(<PickToolbar active={false} onToggle={() => undefined} />);
    expect(container.textContent).not.toContain('↑/↓');
  });

  it('shows the move shortcuts only when there is history (INT-20261224-130821 U-6)', () => {
    const props = {
      active: false,
      onToggle: () => undefined,
      onUndoMove: () => undefined,
      onRedoMove: () => undefined,
    };
    const { container, rerender } = render(<PickToolbar {...props} />);
    const guide = () => container.querySelector('[data-move-shortcuts]')?.textContent;
    expect(guide()).toBeUndefined();

    const text =
      '순서 바꾸기 단축키 — 패널의 빈 곳을 누른 뒤 Ctrl/Cmd+Z 되돌리기, Ctrl/Cmd+Shift+Z 또는 Ctrl+Y 다시 실행';
    rerender(<PickToolbar {...props} undoCount={1} />);
    expect(guide()).toBe(text);
    expect(guide()).not.toContain('Cmd+Y');
    rerender(<PickToolbar {...props} redoCount={1} />);
    expect(guide()).toBe(text);
  });

  it('keeps undo and redo in one group apart from Pick (INT-20261224-130822 U-2)', () => {
    const { container } = render(
      <PickToolbar
        active={false}
        onToggle={() => undefined}
        onUndoMove={() => undefined}
        onRedoMove={() => undefined}
      />,
    );
    const parentOf = (selector: string) => container.querySelector(selector)?.parentElement;
    const group = parentOf('[aria-label="순서 바꾸기 되돌리기"]');
    expect(group).toBeInstanceOf(HTMLElement);
    expect(parentOf('[aria-label="순서 바꾸기 다시 실행"]')).toBe(group);
    expect(parentOf('.cp-pick')).not.toBe(group);
  });
});
