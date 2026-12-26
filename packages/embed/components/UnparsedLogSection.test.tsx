import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { UnparsedLogSection, type UnparsedLogView } from './UnparsedLogSection';

afterEach(cleanupDom);

const setup = (overrides: Partial<UnparsedLogView> = {}) => {
  const log: UnparsedLogView = {
    enabled: true,
    entries: [
      { text: '예쁘게 해줘', reason: 'relative-or-ambiguous', count: 2 },
      { text: '알수없는말', reason: 'unresolved-value', count: 1 },
    ],
    error: false,
    setEnabled: vi.fn(),
    reload: vi.fn(),
    clear: vi.fn(),
    ...overrides,
  };
  const { container } = render(<UnparsedLogSection log={log} />);
  const buttons = (): string[] =>
    [...container.querySelectorAll('button')].map((button) => button.textContent ?? '');
  const click = (label: string): void => {
    const button = [...container.querySelectorAll('button')].find(
      ({ textContent }) => textContent === label,
    );
    act(() => {
      button?.focus();
      button?.click();
    });
  };
  return { log, container, buttons, click };
};

describe('UnparsedLogSection (INT-20261225-011036 §6.4)', () => {
  it('explains what is stored next to the checkbox and toggles it', () => {
    const { log, container } = setup({ enabled: false });
    const checkbox = container.querySelector('input') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(checkbox.closest('label')?.textContent).toBe('실패한 문장 모으기(이 컴퓨터에만 저장)');
    const hint = container.querySelector(`#${checkbox.getAttribute('aria-describedby')}`);
    expect(hint?.textContent).toBe(
      '바로 미리보기하지 못한 말과 이유만 이 컴퓨터에 저장해요. 다른 곳으로 보내지 않아요. 이름·연락처 같은 개인정보는 적지 마세요',
    );
    act(() => checkbox.click());
    expect(log.setEnabled).toHaveBeenCalledWith(true);
  });

  it('reads and lists phrases with reason and count on request (AC-7)', () => {
    const { log, container, click } = setup();
    expect(container.querySelector('ul')).toBeNull();
    click('모은 문장 보기');
    expect(log.reload).toHaveBeenCalledTimes(1);
    expect([...container.querySelectorAll('li')].map((item) => item.textContent)).toEqual([
      '예쁘게 해줘 — 모호한 표현 · 2회',
      '알수없는말 — 모르는 표현 · 1회',
    ]);
  });

  it('clears only after a confirmation and keeps the focus (AC-8)', () => {
    const { log, container, buttons, click } = setup();
    click('전체 삭제');
    expect(container.textContent).toContain('모두 지울까요?');
    expect(buttons()).toEqual(['모은 문장 보기', '지우기', '취소']);
    expect(document.activeElement?.textContent).toBe('취소');
    click('취소');
    expect(log.clear).not.toHaveBeenCalled();
    expect(buttons()).toEqual(['모은 문장 보기', '전체 삭제']);
    click('전체 삭제');
    click('지우기');
    expect(log.clear).toHaveBeenCalledTimes(1);
    expect(document.activeElement?.textContent).toBe('전체 삭제');
  });

  it('shows an empty list and the connection error', () => {
    const empty = setup({ entries: [] });
    empty.click('모은 문장 보기');
    expect(empty.container.textContent).toContain('모은 문장이 없어요');
    cleanupDom();
    const failed = setup({ entries: [], error: true });
    failed.click('모은 문장 보기');
    expect(failed.container.querySelector('[role="alert"]')?.textContent).toBe(
      '데몬에 연결할 수 없습니다. 연결 상태를 확인하세요',
    );
    expect(failed.container.textContent).not.toContain('모은 문장이 없어요');
  });
});
