import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContrastWarning as ContrastWarningResult } from '../lib/contrast/measure-contrast';
import { cleanupDom, render } from '../lib/testing/render';
import { ContrastWarning } from './ContrastWarning';

// INT-20261225-011042 AC-1·AC-3·AC-9·AC-13

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  cleanupDom();
});

const ratio = (value: number, threshold: 3 | 4.5 = 4.5) => ({
  reading: {
    kind: 'ratio',
    ratio: value,
    text: [0, 0, 0],
    background: [0, 0, 0],
  } as const,
  threshold,
});
const low = (
  after: number,
  before: Extract<ContrastWarningResult, { kind: 'low' }>['before'] = ratio(8.69),
  threshold: 3 | 4.5 = 4.5,
): ContrastWarningResult => ({ kind: 'low', after, threshold, before });

const show = (warning: ContrastWarningResult | null) => {
  const view = render(<ContrastWarning warning={warning} />);
  return {
    set: (next: ContrastWarningResult | null) => view.rerender(<ContrastWarning warning={next} />),
    wait: (ms: number) => act(() => vi.advanceTimersByTime(ms)),
    shown: () => view.container.querySelector('[data-contrast-warning]')?.textContent ?? null,
    status: () => view.container.querySelector('[role="status"]') as HTMLElement,
    view,
  };
};

const FIRST = '대비가 낮아 읽기 어려울 수 있습니다: 변경 전 8.6:1 → 변경 후 1.9:1 (기준 4.5:1)';

describe('ContrastWarning', () => {
  it.each([
    [low(1.99), FIRST],
    [low(4.49), '대비가 낮아 읽기 어려울 수 있습니다: 변경 전 8.6:1 → 변경 후 4.4:1 (기준 4.5:1)'],
    [
      low(1, ratio(2.5, 3), 3),
      '대비가 낮아 읽기 어려울 수 있습니다: 변경 전 2.5:1 → 변경 후 1.0:1 (기준 3:1). 변경 전부터 대비가 낮았습니다',
    ],
    [
      // 변경 전에는 큰 글자라 통과였다.
      low(4.48, ratio(4.48, 3)),
      '대비가 낮아 읽기 어려울 수 있습니다: 변경 전 4.4:1 → 변경 후 4.4:1 (기준 4.5:1)',
    ],
    [
      low(1.99, null),
      '대비가 낮아 읽기 어려울 수 있습니다: 변경 전: 확인 불가 → 변경 후 1.9:1 (기준 4.5:1)',
    ],
    [
      low(1.99, { reading: { kind: 'unknown' }, threshold: 4.5 }),
      '대비가 낮아 읽기 어려울 수 있습니다: 변경 전: 확인 불가 → 변경 후 1.9:1 (기준 4.5:1)',
    ],
    [{ kind: 'unknown' } as const, '대비 확인 불가: 실제로 보이는 색을 알 수 없습니다'],
    [null, null],
  ])('shows the text of %j', (warning, text) => {
    const { shown, view } = show(warning);
    expect(shown()).toBe(text);
    expect(view.container.querySelector('button')).toBeNull();
    expect(view.container.querySelectorAll('[role]')).toHaveLength(1);
  });

  it('announces only a text that stayed for a second', () => {
    const { set, wait, status } = show(low(1.99));
    wait(999);
    expect(status().textContent).toBe('');
    set(low(3));
    wait(999);
    expect(status().textContent).toBe('');
    set(low(1.99));
    wait(1000);
    expect(status().textContent).toBe(FIRST);
    set(null);
    wait(0);
    expect(status().textContent).toBe('');
  });

  it('does not touch the announced text while the same warning is measured again', () => {
    const { set, wait, status } = show(low(1.99));
    wait(1000);
    const observer = new MutationObserver(() => undefined);
    observer.observe(status(), { childList: true, characterData: true, subtree: true });
    set(low(1.99));
    // 훅은 입력이 달라지면 새 결과가 나올 때까지 한 번 비운다.
    set(null);
    set(low(1.99));
    wait(5000);
    expect(observer.takeRecords()).toEqual([]);
    expect(status().textContent).toBe(FIRST);
    observer.disconnect();
  });
});
