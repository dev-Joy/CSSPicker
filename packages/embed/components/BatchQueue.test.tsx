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
  it('marks the row of editingChangeId only (INT-20261224-125449 U-2)', () => {
    const props = { ...baseProps, items, activeTabId: 101, showAllTabs: false };
    const { container, rerender } = render(<BatchQueue {...props} editingChangeId={UUID_A} />);
    const current = () =>
      Array.from(
        container.querySelectorAll('section[aria-label="변경 대기열"] [aria-current="true"]'),
      ).map((row) => row.getAttribute('data-change-id'));
    expect(current()).toEqual([UUID_A]);

    rerender(<BatchQueue {...props} />);
    expect(current()).toEqual([]);
  });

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
    const send = container.querySelector('[data-action="send-selected"]') as HTMLButtonElement;
    const reset = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('전체 초기화'),
    ) as HTMLButtonElement;
    expect(send.textContent).toBe('선택한 1건 전송');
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
    const send = container.querySelector('[data-action="send-selected"]') as HTMLButtonElement;
    const reset = Array.from(container.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('전체 초기화'),
    ) as HTMLButtonElement;
    expect(send.textContent).toBe('선택한 0건 전송');
    expect(send.disabled).toBe(true);
    expect(reset.disabled).toBe(true);
  });

  it('disables Reset while sending (FR-09.2)', () => {
    const resetOf = (container: HTMLElement) =>
      Array.from(container.querySelectorAll('button')).find((button) =>
        button.textContent?.includes('전체 초기화'),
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
      container.querySelector('[data-action="send-selected"]') as HTMLButtonElement;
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

  it('passes normalized per-origin root candidates, bindings and callbacks to QueueItemRow', () => {
    const unresolved = createEditItem({
      changeId: 'root-1',
      serverId: 'root-1',
      status: 'pending',
      origin: 'http://localhost:5173',
      verification: {
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 0,
      },
    });
    const resolved = createEditItem({
      changeId: 'ok-1',
      serverId: 'ok-1',
      status: 'pending',
      origin: 'http://localhost:5173',
      verification: {
        confidence: 'exact',
        projectRoot: '/repo',
        rootResolutionSource: 'port-process-cwd',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 1,
      },
    });
    const onBindRoot = vi.fn();
    const onReleaseRoot = vi.fn();
    const onLoadRootCandidates = vi.fn();
    const rootBindings = [
      {
        origin: 'http://127.0.0.1:5173',
        projectRoot: '/bound',
        source: 'manual-binding' as const,
        updatedAt: '2026-12-17T00:00:00.000Z',
      },
    ];
    const candidatesState = {
      origin: 'http://127.0.0.1:5173',
      candidates: [
        { projectRoot: '/repo', source: 'page-hint-walkup' as const, hint: '/repo/src/App.tsx' },
      ],
      loading: false,
    };
    const { container, rerender } = render(
      <BatchQueue
        {...baseProps}
        items={[unresolved, resolved]}
        activeTabId={101}
        showAllTabs={false}
        rootBindings={rootBindings}
        rootCandidatesByOrigin={{ 'http://127.0.0.1:5173': candidatesState }}
        onBindRoot={onBindRoot}
        onReleaseRoot={onReleaseRoot}
        onLoadRootCandidates={onLoadRootCandidates}
      />,
    );
    const rootRow = container.querySelector('[data-change-id="root-1"]') as HTMLElement;
    const okRow = container.querySelector('[data-change-id="ok-1"]') as HTMLElement;
    expect(rootRow.querySelector('[data-project-root-binding="/bound"]')).not.toBeNull();
    expect(rootRow.querySelector('[data-project-root-candidate="/repo"]')).not.toBeNull();
    expect(okRow.querySelector('[data-root-controls]')).toBeNull();

    act(() =>
      (rootRow.querySelector('[data-action="bind-root-candidate"]') as HTMLButtonElement).click(),
    );
    expect(onBindRoot).toHaveBeenCalledWith('http://localhost:5173', '/repo');
    act(() =>
      (rootRow.querySelector('[data-action="release-project-root"]') as HTMLButtonElement).click(),
    );
    expect(onReleaseRoot).toHaveBeenCalledWith('http://localhost:5173');

    rerender(
      <BatchQueue
        {...baseProps}
        items={[unresolved, resolved]}
        activeTabId={101}
        showAllTabs={false}
        rootCandidatesByOrigin={{
          'http://127.0.0.1:5173': {
            origin: 'http://127.0.0.1:5173',
            candidates: [],
            loading: false,
            error: '데몬에 연결할 수 없습니다.',
          },
        }}
        onLoadRootCandidates={onLoadRootCandidates}
      />,
    );
    const noticeRow = container.querySelector('[data-change-id="root-1"]') as HTMLElement;
    expect(noticeRow.querySelector('[data-root-controls] [role="alert"]')?.textContent).toBe(
      '데몬에 연결할 수 없습니다.',
    );
    act(() =>
      (
        noticeRow.querySelector('[data-action="load-root-candidates"]') as HTMLButtonElement
      ).click(),
    );
    expect(onLoadRootCandidates).toHaveBeenCalledWith('http://localhost:5173');
  });

  it('announces a shared candidate error once per origin (INT-20261224-130821 U-9)', () => {
    const rowOf = (changeId: string, origin: string) =>
      createEditItem({
        changeId,
        serverId: changeId,
        status: 'pending',
        origin,
        verification: {
          confidence: 'ambiguous',
          rootResolutionSource: 'unresolved',
          originalLine: 1,
          originalColumn: 1,
          matchCount: 0,
        },
      });
    const failed = (origin: string) => ({
      origin,
      candidates: [],
      loading: false,
      error: '데몬에 연결할 수 없습니다.',
    });
    const { container } = render(
      <BatchQueue
        {...baseProps}
        items={[
          rowOf('a-1', 'http://localhost:5173'),
          rowOf('a-2', 'http://127.0.0.1:5173'),
          rowOf('b-1', 'http://localhost:5174'),
        ]}
        activeTabId={101}
        showAllTabs={false}
        rootCandidatesByOrigin={{
          'http://127.0.0.1:5173': failed('http://127.0.0.1:5173'),
          'http://127.0.0.1:5174': failed('http://127.0.0.1:5174'),
        }}
      />,
    );
    const rows = Array.from(container.querySelectorAll('[data-change-id]'));
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row.textContent).toContain('데몬에 연결할 수 없습니다.');
    }
    expect(
      Array.from(container.querySelectorAll('[role="alert"]')).map((alert) =>
        alert.closest('[data-change-id]')?.getAttribute('data-change-id'),
      ),
    ).toEqual(['a-1', 'b-1']);
    expect(
      container.querySelectorAll('[data-warning="project-root-unresolved"][role="status"]'),
    ).toHaveLength(3);
  });

  it('controls header select-all checkbox (including indeterminate) and selected count send label (INT-20261231-135323 AC-4)', () => {
    const draftA = createEditItem({ changeId: UUID_A, tabId: 101, status: 'draft' });
    const draftB = createEditItem({ changeId: UUID_B, tabId: 101, status: 'draft' });
    const onToggleSelectAll = vi.fn();

    const { container, rerender } = render(
      <BatchQueue
        {...baseProps}
        items={[draftA, draftB]}
        activeTabId={101}
        showAllTabs={false}
        onToggleSelectAll={onToggleSelectAll}
      />,
    );

    const selectAll = container.querySelector(
      '[data-action="select-all-drafts"]',
    ) as HTMLInputElement;
    const sendButton = container.querySelector(
      '[data-action="send-selected"]',
    ) as HTMLButtonElement;
    expect(selectAll.checked).toBe(true);
    expect(selectAll.indeterminate).toBe(false);
    expect(sendButton.textContent).toBe('선택한 2건 전송');

    act(() => selectAll.click());
    expect(onToggleSelectAll).toHaveBeenCalledWith(false);

    // Partial selection sets indeterminate = true and updates count + Headless label.
    rerender(
      <BatchQueue
        {...baseProps}
        items={[draftA, draftB]}
        activeTabId={101}
        showAllTabs={false}
        unselectedDraftIds={[UUID_B]}
        sendLabel="적용"
        onToggleSelectAll={onToggleSelectAll}
      />,
    );
    expect(selectAll.checked).toBe(false);
    expect(selectAll.indeterminate).toBe(true);
    expect(sendButton.textContent).toBe('선택한 1건 적용');
    expect(sendButton.disabled).toBe(false);

    // Zero selected disables send button.
    rerender(
      <BatchQueue
        {...baseProps}
        items={[draftA, draftB]}
        activeTabId={101}
        showAllTabs={false}
        unselectedDraftIds={[UUID_A, UUID_B]}
        onToggleSelectAll={onToggleSelectAll}
      />,
    );
    expect(selectAll.checked).toBe(false);
    expect(selectAll.indeterminate).toBe(false);
    expect(sendButton.textContent).toBe('선택한 0건 전송');
    expect(sendButton.disabled).toBe(true);
  });

  it('blocks later same-parent dom_move row controls in BatchQueue (INT-20261231-135323 AC-3)', () => {
    const moveOf = (changeId: string) =>
      createEditItem({
        changeId,
        tabId: 101,
        status: 'draft',
        kind: 'dom_move',
        changes: [],
        domMove: {
          kind: 'dom_move',
          action: 'reorder',
          movedElementSource: null,
          referenceElementSource: null,
          newPosition: 'after',
          parentSelector: '#list',
          movedSelector: `.${changeId}`,
          referenceSelector: '.ref',
          fromIndex: 0,
          toIndex: 1,
        },
      });
    const m1 = moveOf(UUID_A);
    const m2 = moveOf(UUID_B);
    const { container, rerender } = render(
      <BatchQueue
        {...baseProps}
        items={[m1, m2]}
        activeTabId={101}
        showAllTabs={false}
        onToggleSelect={() => undefined}
        onSendSingle={() => undefined}
      />,
    );

    const rowM2 = container.querySelector(`[data-change-id="${UUID_B}"]`) as HTMLElement;
    const m2Select = rowM2.querySelector('[data-action="select-draft"]') as HTMLInputElement;
    const m2Single = rowM2.querySelector('[data-action="send-single"]') as HTMLButtonElement;
    expect(m2Select.disabled).toBe(false);
    expect(m2Single.disabled).toBe(true);
    expect(rowM2.querySelector('[data-send-block="true"]')?.textContent).toContain(
      '같은 위치의 앞선 순서 변경을 먼저 전송해야 합니다',
    );

    rerender(
      <BatchQueue
        {...baseProps}
        items={[m1, m2]}
        activeTabId={101}
        showAllTabs={false}
        unselectedDraftIds={[UUID_A]}
        onToggleSelect={() => undefined}
        onSendSingle={() => undefined}
      />,
    );
    expect(m2Select.disabled).toBe(true);
    expect(m2Select.checked).toBe(false);
    expect(rowM2.querySelector('[data-send-block="true"]')?.textContent).toContain(
      '같은 위치의 앞선 순서 변경을 먼저 선택해야 합니다',
    );
  });
});
