import { INITIAL_EDIT_STATE, type EditItem, type EditState } from '../lib/edit-store/types';
import { canResetTab, selectSendable, selectVisibleItems } from '../lib/edit-store/selectors';
import { QueueItemRow } from './QueueItemRow';
import { Button, Panel, ToggleButton } from './ui';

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
  /** FR-09.2 — 전송 in-flight. Reset 과 dom_move 항목 Undo·삭제를 잠근다. */
  readonly sending?: boolean;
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
  sending = false,
}: BatchQueueProps) {
  const state: EditState = { ...INITIAL_EDIT_STATE, items, activeTabId, showAllTabs };
  const visible = selectVisibleItems(state);
  const canSend = activeTabId !== null && selectSendable(state, activeTabId).length > 0;
  const canReset = activeTabId !== null && canResetTab(state, activeTabId);

  return (
    <Panel as="section" className="space-y-2 text-xs" aria-label="배치 큐">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <ToggleButton
            pressed={!showAllTabs}
            tone="slate"
            size="xs"
            onClick={() => {
              if (showAllTabs) {
                onToggleAllTabs();
              }
            }}
          >
            활성 탭
          </ToggleButton>
          <ToggleButton
            pressed={showAllTabs}
            tone="slate"
            size="xs"
            onClick={() => {
              if (!showAllTabs) {
                onToggleAllTabs();
              }
            }}
          >
            전체 탭 보기
          </ToggleButton>
          <span className="text-[11px] text-slate-500">{visible.length}건</span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="secondary" size="xs" disabled={!canReset || sending} onClick={onReset}>
            전체 Reset
          </Button>
          <Button
            variant="primary"
            size="xs"
            disabled={!canSend}
            onClick={onSend}
            className="font-medium"
          >
            Pending 일괄 전송
          </Button>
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
              lockDomMove={sending}
            />
          ))}
        </ul>
      )}
    </Panel>
  );
}
