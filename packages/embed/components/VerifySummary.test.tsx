import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UUID_A, UUID_B, createEditItem } from '../lib/testing/edit-item';
import { cleanupDom, render } from '../lib/testing/render';
import type { AppliedVerification } from '../lib/verify/use-applied-verification';
import type { VerifyResult } from '../lib/verify/verify-applied';
import { BatchQueue } from './BatchQueue';

// INT-20261225-011035 FR-9·FR-10·FR-13 — 요약·다른 값·다시 확인.

afterEach(() => {
  cleanupDom();
});

const noop = () => undefined;

const queue = (
  results: Readonly<Record<string, VerifyResult>>,
  overrides: Partial<AppliedVerification>,
  items = [
    createEditItem({ changeId: UUID_A, serverId: 'a', status: 'applied' }),
    createEditItem({ changeId: UUID_B, serverId: 'b', status: 'applied' }),
  ],
) => (
  <BatchQueue
    items={items}
    activeTabId={101}
    showAllTabs={false}
    onToggleAllTabs={noop}
    onSend={noop}
    onReset={noop}
    onTogglePreview={noop}
    onConfirmInstance={noop}
    onUndo={noop}
    onRemove={noop}
    onForceRelease={noop}
    onResendUnknown={noop}
    verification={{
      summary: null,
      restored: [],
      resultOf: (id) => results[id],
      recheck: noop,
      ...overrides,
    }}
  />
);

const rowText = (container: HTMLElement, id: string): string =>
  container.querySelector(`[data-change-id="${id}"]`)?.textContent ?? '';

describe('BatchQueue verification', () => {
  it('stays silent while checking and announces the result once', () => {
    const checking: VerifyResult = { kind: 'checking' };
    const { container, rerender } = render(
      queue(
        { a: { kind: 'match' }, b: checking },
        { summary: { done: false, total: 2, matched: 1, unknown: 0 } },
      ),
    );
    const live = container.querySelector('[data-verify-summary]');
    expect(live?.getAttribute('role')).toBe('status');
    expect(live?.textContent).toBe('');
    expect(rowText(container, UUID_A)).not.toContain('확인');
    expect(rowText(container, UUID_B)).toContain('확인 중…');

    rerender(
      queue(
        { a: { kind: 'match' }, b: { kind: 'unknown', reason: 'busy' } },
        { summary: { done: true, total: 2, matched: 1, unknown: 1 } },
      ),
    );
    expect(container.querySelector('[data-verify-summary]')).toBe(live);
    expect(live?.textContent).toBe('2건 중 1건 반영됨 · 1건 확인 불가');
    expect(rowText(container, UUID_B)).toContain('확인 불가 — 마우스를 떼고 다시 확인해 주세요');
  });

  it('shows both values and only rechecks on click', () => {
    const recheck = vi.fn();
    const { container } = render(
      queue(
        {
          a: {
            kind: 'mismatch',
            diffs: [{ property: 'padding', expected: '16px', actual: '12px' }],
          },
          b: { kind: 'unknown', reason: 'state', state: 'hover' },
        },
        { summary: { done: true, total: 2, matched: 0, unknown: 1 }, recheck },
      ),
    );
    expect(rowText(container, UUID_A)).toContain('padding: 요청 16px / 현재 12px');
    expect(rowText(container, UUID_B)).toContain('확인 불가 — hover 상태는 직접 확인해 주세요');
    const buttons = Array.from(container.querySelectorAll('button')).filter(
      (button) => button.textContent === '다시 확인',
    );
    expect(buttons).toHaveLength(2);
    act(() => buttons[0]?.click());
    expect(recheck.mock.calls).toEqual([['a']]);
  });

  it('shows restored differences without queue rows', () => {
    const { container } = render(
      queue(
        {},
        {
          summary: { done: true, total: 2, matched: 1, unknown: 0 },
          restored: [
            { id: 'x', selector: '#cta', result: { kind: 'match' } },
            {
              id: 'y',
              selector: '#title',
              result: {
                kind: 'mismatch',
                diffs: [{ property: 'color', expected: 'red', actual: 'blue' }],
              },
            },
          ],
        },
        [],
      ),
    );
    expect(container.querySelectorAll('[data-change-id]')).toHaveLength(0);
    expect(container.textContent).toContain('2건 중 1건 반영됨');
    expect(container.textContent).toContain('#title');
    expect(container.textContent).toContain('color: 요청 red / 현재 blue');
    expect(container.textContent).not.toContain('#cta');
  });
});
