import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { UUID_A, UUID_B, createEditItem } from '../lib/testing/edit-item';
import { BatchQueue } from './BatchQueue';

const UUID_C = '7d4e2f10-3b6c-4a8d-9e1f-2a3b4c5d6e7f';

afterEach(() => {
  cleanupDom();
});

const baseProps = {
  onToggleAllTabs: () => undefined,
  onSend: () => undefined,
  onReset: () => undefined,
  onTogglePreview: () => undefined,
  onConfirmInstance: () => undefined,
  onUndo: () => undefined,
  onRemove: () => undefined,
  onForceRelease: () => undefined,
  onResendUnknown: () => undefined,
};

const items = [
  createEditItem({ changeId: UUID_A, tabId: 101, status: 'draft' }),
  createEditItem({ changeId: UUID_B, tabId: 101, status: 'pending', serverId: 's1' }),
  createEditItem({ changeId: UUID_C, tabId: 102, status: 'draft' }),
];

describe('BatchQueue', () => {
  it('filters rows by active tab and switches to all tabs', () => {
    const onToggleAllTabs = vi.fn();
    const filtered = render(
      <BatchQueue
        {...baseProps}
        items={items}
        activeTabId={101}
        showAllTabs={false}
        onToggleAllTabs={onToggleAllTabs}
      />,
    );
    expect(filtered.container.querySelectorAll('[data-change-id]')).toHaveLength(2);
    expect(filtered.container.textContent).not.toContain(UUID_C);

    const allTabs = Array.from(filtered.container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('전체 탭 보기'),
    ) as HTMLButtonElement;
    act(() => allTabs.click());
    expect(onToggleAllTabs).toHaveBeenCalledTimes(1);
    filtered.unmount();

    const showingAll = render(
      <BatchQueue {...baseProps} items={items} activeTabId={101} showAllTabs />,
    );
    expect(showingAll.container.querySelectorAll('[data-change-id]')).toHaveLength(3);
  });

  it('enables send/reset only for sendable drafts of the active tab', () => {
    const onSend = vi.fn();
    const onReset = vi.fn();
    const { container } = render(
      <BatchQueue
        {...baseProps}
        items={items}
        activeTabId={101}
        showAllTabs={false}
        onSend={onSend}
        onReset={onReset}
      />,
    );
    const send = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Pending 일괄 전송'),
    ) as HTMLButtonElement;
    const reset = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('전체 Reset'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(false);
    expect(reset.disabled).toBe(false);

    act(() => send.click());
    expect(onSend).toHaveBeenCalledTimes(1);
    act(() => reset.click());
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  it('disables send/reset when the active tab has no drafts', () => {
    const pendingOnly = [
      createEditItem({ changeId: 'p', tabId: 101, status: 'pending', serverId: 's1' }),
    ];
    const { container } = render(
      <BatchQueue {...baseProps} items={pendingOnly} activeTabId={101} showAllTabs={false} />,
    );
    const send = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Pending 일괄 전송'),
    ) as HTMLButtonElement;
    const reset = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('전체 Reset'),
    ) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    expect(reset.disabled).toBe(true);
  });

  it('disables Reset while sending (FR-09.2)', () => {
    const resetOf = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('전체 Reset'),
      ) as HTMLButtonElement;
    const { container, rerender } = render(
      <BatchQueue {...baseProps} items={items} activeTabId={101} showAllTabs={false} />,
    );
    expect(resetOf(container).disabled).toBe(false);

    rerender(
      <BatchQueue {...baseProps} items={items} activeTabId={101} showAllTabs={false} sending />,
    );
    expect(resetOf(container).disabled).toBe(true);
  });

  it('disables the send button while sending (AC-2)', () => {
    const onSend = vi.fn();
    const sendOf = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('Pending 일괄 전송'),
      ) as HTMLButtonElement;
    const { container, rerender } = render(
      <BatchQueue
        {...baseProps}
        items={items}
        activeTabId={101}
        showAllTabs={false}
        onSend={onSend}
      />,
    );
    expect(sendOf(container).disabled).toBe(false);

    rerender(
      <BatchQueue
        {...baseProps}
        items={items}
        activeTabId={101}
        showAllTabs={false}
        onSend={onSend}
        sending
      />,
    );
    expect(sendOf(container).disabled).toBe(true);
    act(() => sendOf(container).click());
    expect(onSend).not.toHaveBeenCalled();
  });

  it('labels the send button 적용 and allows pending-only apply in headless mode (INT-20261215-140846)', () => {
    const pendingOnly = [
      createEditItem({ changeId: 'p', tabId: 101, status: 'pending', serverId: 's1' }),
    ];
    const view = render(
      <BatchQueue
        {...baseProps}
        items={pendingOnly}
        activeTabId={101}
        showAllTabs={false}
        sendLabel="적용"
        includePendingInSend
      />,
    );
    const apply = Array.from(view.container.querySelectorAll('button')).find(
      (button) => button.textContent === '적용',
    ) as HTMLButtonElement;
    expect(apply.disabled).toBe(false);

    view.rerender(
      <BatchQueue
        {...baseProps}
        items={pendingOnly}
        activeTabId={101}
        showAllTabs={false}
        sendLabel="적용"
        includePendingInSend
        sendDisabled
      />,
    );
    const locked = Array.from(view.container.querySelectorAll('button')).find(
      (button) => button.textContent === '적용',
    ) as HTMLButtonElement;
    expect(locked.disabled).toBe(true);
  });

  it('locks force release for rows claimed by the active headless run', () => {
    const claimed = [
      createEditItem({ changeId: UUID_A, tabId: 101, status: 'claimed', serverId: 's1' }),
      createEditItem({ changeId: UUID_B, tabId: 101, status: 'claimed', serverId: 's2' }),
    ];
    const { container } = render(
      <BatchQueue
        {...baseProps}
        items={claimed}
        activeTabId={101}
        showAllTabs={false}
        lockedServerIds={new Set(['s1'])}
      />,
    );
    const releaseOf = (changeId: string): HTMLButtonElement =>
      Array.from(container.querySelectorAll(`[data-change-id="${changeId}"] button`)).find(
        (button) => button.textContent?.includes('강제 해제'),
      ) as HTMLButtonElement;
    expect(releaseOf(UUID_A).disabled).toBe(true);
    expect(releaseOf(UUID_B).disabled).toBe(false);
  });
});
