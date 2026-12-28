import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LayoutState } from '../lib/messages/types';
import { cleanupDom, render } from '../lib/testing/render';
import { LayoutControls } from './LayoutControls';

// INT-20261225-011031 FR-2 — 배치 컨트롤.

afterEach(() => {
  cleanupDom();
});

const setup = (
  props: {
    readonly blocked?: boolean;
    readonly state?: LayoutState;
    readonly onReset?: () => void;
  } = {},
) => {
  const onApply = vi.fn();
  const { container } = render(<LayoutControls blocked={false} onApply={onApply} {...props} />);
  const click = (name: string): void => {
    const button = Array.from(container.querySelectorAll('button')).find(
      (entry) => (entry.getAttribute('aria-label') ?? entry.textContent) === name,
    );
    act(() => button?.click());
  };
  const type = (label: string, value: string): void => {
    const input = container.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    act(() => void input.dispatchEvent(new Event('input', { bubbles: true })));
  };
  return { container, onApply, click, type };
};

describe('LayoutControls', () => {
  it('makes one intent per control', () => {
    const { onApply, click, type } = setup();
    click('세로');
    type('요소 사이 간격', '10');
    type('가로 간격', '0');
    type('세로 간격', '4');
    type('한 줄 개수', '3');
    expect(onApply.mock.calls).toEqual([
      [{ kind: 'direction', value: 'column', source: '세로' }],
      [{ kind: 'gap', axis: 'both', value: '10px', source: '요소 사이 간격 10px' }],
      [{ kind: 'gap', axis: 'horizontal', value: '0px', source: '가로 간격 0px' }],
      [{ kind: 'gap', axis: 'vertical', value: '4px', source: '세로 간격 4px' }],
      [{ kind: 'columns', count: 3, source: '한 줄 개수 3' }],
    ]);
  });

  it('ignores an emptied field but passes wrong numbers on so that they are reported', () => {
    const { onApply, type } = setup();
    type('요소 사이 간격', '-1');
    type('한 줄 개수', '25');
    type('한 줄 개수', '2.5');
    type('한 줄 개수', '');
    expect(onApply.mock.calls).toEqual([
      [{ kind: 'gap', axis: 'both', value: '-1px', source: '요소 사이 간격 -1px' }],
      [{ kind: 'columns', count: 25, source: '한 줄 개수 25' }],
      [{ kind: 'columns', count: 2.5, source: '한 줄 개수 2.5' }],
    ]);
  });

  it('names nine cells that set both axes at once', () => {
    const { container, onApply, click } = setup();
    const cells = Array.from(container.querySelectorAll('[aria-label="정렬"] button'));
    expect(cells.map((cell) => cell.getAttribute('aria-label'))).toEqual([
      '왼쪽 위',
      '가운데 위',
      '오른쪽 위',
      '왼쪽 가운데',
      '가운데',
      '오른쪽 가운데',
      '왼쪽 아래',
      '가운데 아래',
      '오른쪽 아래',
    ]);
    click('오른쪽 아래');
    expect(onApply).toHaveBeenCalledWith(
      { kind: 'align', axis: 'horizontal', value: 'end', source: '오른쪽 아래' },
      { kind: 'align', axis: 'vertical', value: 'end', source: '오른쪽 아래' },
    );
  });

  it('resets only when there is a saved parent change, and is closed in other states', () => {
    expect(setup().container.textContent).not.toContain('처음 값으로');
    const onReset = vi.fn();
    const { click } = setup({ onReset });
    click('처음 값으로');
    expect(onReset).toHaveBeenCalledTimes(1);
    const { container } = setup({ blocked: true });
    expect(container.querySelector('button, input')).toBeNull();
    expect(container.textContent).toContain('배치는 기본 상태에서 바꿔 주세요');
  });

  it('선택 요소 하나만 바꾸는 의도를 만든다 (INT-20261225-011033 FR-12)', () => {
    const { onApply, click, type } = setup();
    for (const name of ['왼쪽', '오른쪽', '위', '아래', '가운데']) {
      click(`이것만 ${name}`);
    }
    click('남는 공간 채우기');
    type('차지할 칸 수', '2');
    click('넘치면 다음 줄로');
    expect(onApply.mock.calls.map(([{ source: _source, ...intent }]) => intent)).toEqual([
      ...['left', 'right', 'top', 'bottom', 'center'].map((to) => ({ kind: 'self-place', to })),
      { kind: 'fill' },
      { kind: 'span', count: 2 },
      { kind: 'wrap', value: 'wrap' },
    ]);
  });

  it('줄바꿈이 켜져 있으면 눌린 상태이고 다시 누르면 끈다', () => {
    const { container, onApply, click } = setup({ state: { isWrapped: true, blocked: {} } });
    expect(container.querySelector('[aria-pressed="true"]')?.textContent).toBe('넘치면 다음 줄로');
    click('넘치면 다음 줄로');
    expect(onApply.mock.calls[0]?.[0]).toMatchObject({ kind: 'wrap', value: 'nowrap' });
  });

  it('쓸 수 없는 컨트롤은 눌러도 적용하지 않고 이유를 읽을 수 있다 (AC-14)', () => {
    const hint = 'grid 배치에서만 됩니다';
    const { container, onApply, click } = setup({
      state: { isWrapped: false, blocked: { fill: hint, span: hint, wrap: '다른 이유' } },
    });
    click('남는 공간 채우기');
    click('넘치면 다음 줄로');
    expect(onApply).not.toHaveBeenCalled();
    const input = container.querySelector<HTMLInputElement>('input[aria-label="차지할 칸 수"]');
    expect(input?.readOnly).toBe(true);
    const disabled = Array.from(container.querySelectorAll('[aria-disabled="true"]'));
    expect(disabled).toHaveLength(3);
    for (const control of disabled) {
      const id = control.getAttribute('aria-describedby') ?? '';
      expect(document.getElementById(id)?.textContent).toMatch(/이유|grid/);
    }
    expect(container.querySelectorAll('[data-layout-reason]')).toHaveLength(2);
    click('이것만 오른쪽');
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
