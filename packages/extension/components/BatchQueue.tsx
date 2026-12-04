import type { EditItem, EditState } from '../lib/edit-store/types';
import { canResetTab, selectSendable, selectVisibleItems } from '../lib/edit-store/selectors';
import { QueueItemRow } from './QueueItemRow';

// FR-08·A6 — 배치 큐. 활성 탭 필터/전체 탭 보기 전환, 전송·Reset, 행별 부수조작을 묶는다.
// claimed 는 일반 Undo/Reset 에서 잠기고 강제 해제는 행에서 확인 1회를 거친다(E-10).

export type BatchQueueProps = {
  readonly items: readonly EditItem[];
  readonly activeTabId: number | null;
  readonly showAllTabs: boolean;
  readonly onToggleAllTabs: () => void;
  readonly onSend: () => void;
  readonly onReset: () => void;
  readonly onTogglePreview: (changeId: string, enabled: boolean) => void;
  readonly onConfirmInstance: (changeId: string) => void;
  readonly onUndo: (item: EditItem) => void;
  readonly onRemove: (item: EditItem) => void;
  readonly onForceRelease: (item: EditItem) => void;
  readonly onResendUnknown: (item: EditItem) => void;
};

export function BatchQueue({
  items,
  activeTabId,
  showAllTabs,
  onToggleAllTabs,
  onSend,
  onReset,
  onTogglePreview,
  onConfirmInstance,
  onUndo,
  onRemove,
  onForceRelease,
  onResendUnknown,
}: BatchQueueProps) {
  const state: EditState = { items, activeTabId, showAllTabs };
  const visible = selectVisibleItems(state);
  const canSend = activeTabId !== null && selectSendable(state, activeTabId).length > 0;
  const canReset = activeTabId !== null && canResetTab(state, activeTabId);

  return (
    <section className="space-y-2 rounded border border-slate-200 p-2 text-xs" aria-label="배치 큐">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-pressed={!showAllTabs}
            onClick={() => {
              if (showAllTabs) {
                onToggleAllTabs();
              }
            }}
            className={`rounded px-1.5 py-0.5 text-[11px] ${showAllTabs ? 'bg-slate-100 text-slate-600' : 'bg-slate-900 text-white'}`}
          >
            활성 탭
          </button>
          <button
            type="button"
            aria-pressed={showAllTabs}
            onClick={() => {
              if (!showAllTabs) {
                onToggleAllTabs();
              }
            }}
            className={`rounded px-1.5 py-0.5 text-[11px] ${showAllTabs ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}
          >
            전체 탭 보기
          </button>
          <span className="text-[11px] text-slate-500">{visible.length}건</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={!canReset}
            onClick={onReset}
            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            전체 Reset
          </button>
          <button
            type="button"
            disabled={!canSend}
            onClick={onSend}
            className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            Pending 일괄 전송
          </button>
        </div>
      </header>

      {visible.length === 0 ? (
        <p className="text-[11px] text-slate-400">대기열 항목이 없습니다.</p>
      ) : (
        <ul className="space-y-1.5">
          {visible.map((item) => (
            <QueueItemRow
              key={item.changeId}
              item={item}
              onTogglePreview={onTogglePreview}
              onConfirmInstance={onConfirmInstance}
              onUndo={onUndo}
              onRemove={onRemove}
              onForceRelease={onForceRelease}
              onResendUnknown={onResendUnknown}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
