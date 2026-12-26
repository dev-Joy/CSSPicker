import { normalizeOriginKey } from '@csspicker/shared';
import type { ProjectRootBinding } from '@csspicker/shared';
import {
  INITIAL_EDIT_STATE,
  type EditItem,
  type EditState,
  type ProjectRootCandidatesState,
} from '../lib/edit-store/types';
import { canResetTab, selectSendable, selectVisibleItems } from '../lib/edit-store/selectors';
import { UI_TERMS } from '../lib/ui-terms';
import type { VerificationView } from '../lib/verify/use-applied-verification';
import { QueueItemRow } from './QueueItemRow';
import { Button, Panel, ToggleButton } from './ui';
import { VerifySummary } from './VerifySummary';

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
  /** FR-09.2 — 전송 in-flight. Reset·전송 버튼과 dom_move 항목 Undo·삭제를 잠근다. */
  readonly sending?: boolean;
  /** INT-20261215-140846 — 전송 버튼 라벨(Headless 모드 '적용'). 기본 '초안 모두 전송'. */
  readonly sendLabel?: string;
  /** Headless 실행 중 등 전송 버튼만 잠근다. */
  readonly sendDisabled?: boolean;
  /** Headless 모드 — 이미 전송된 활성 탭 pending 항목만 있어도 [적용]을 허용한다. */
  readonly includePendingInSend?: boolean;
  /** 활성 run 이 선점한 데몬 id — 해당 행의 강제 해제를 잠근다. */
  readonly lockedServerIds?: ReadonlySet<string>;
  /** INT-20261217-182318 — 프로젝트 루트 바인딩·후보 상태와 콜백. */
  readonly rootBindings?: readonly ProjectRootBinding[];
  readonly rootCandidatesByOrigin?: Readonly<Record<string, ProjectRootCandidatesState>>;
  readonly onLoadRootCandidates?: (origin: string) => void;
  readonly onBindRoot?: (origin: string, projectRoot: string) => void;
  readonly onReleaseRoot?: (origin: string) => void;
  /** INT-20261224-125449 — 편집 패널이 열린 초안의 changeId. */
  readonly editingChangeId?: string | null;
  /** INT-20261225-011035 — 반영 결과 확인. */
  readonly verification?: VerificationView;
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
  sendLabel = UI_TERMS.sendAll,
  sendDisabled = false,
  includePendingInSend = false,
  lockedServerIds,
  rootBindings,
  rootCandidatesByOrigin,
  onLoadRootCandidates,
  onBindRoot,
  onReleaseRoot,
  editingChangeId = null,
  verification,
}: BatchQueueProps) {
  const state: EditState = { ...INITIAL_EDIT_STATE, items, activeTabId, showAllTabs };
  const visible = selectVisibleItems(state);
  const hasPending =
    includePendingInSend &&
    activeTabId !== null &&
    items.some(
      (item) =>
        item.tabId === activeTabId && item.status === 'pending' && item.serverId !== undefined,
    );
  const canSend =
    activeTabId !== null && (selectSendable(state, activeTabId).length > 0 || hasPending);
  const canReset = activeTabId !== null && canResetTab(state, activeTabId);
  const announcedOrigins = new Set<string>();

  return (
    <Panel as="section" className="space-y-2.5 text-[13px]" aria-label="변경 대기열">
      <header className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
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
          <span className="text-xs text-slate-500">{visible.length}건</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="secondary" size="xs" disabled={!canReset || sending} onClick={onReset}>
            전체 {UI_TERMS.reset}
          </Button>
          <Button
            variant="primary"
            size="xs"
            disabled={!canSend || sendDisabled || sending}
            onClick={onSend}
            className="font-medium"
          >
            {sendLabel}
          </Button>
        </div>
      </header>

      {verification === undefined ? null : <VerifySummary {...verification} />}

      {visible.length === 0 ? (
        <p className="text-slate-600">대기열 항목이 없습니다.</p>
      ) : (
        <ul className="space-y-2">
          {visible.map((item) => {
            const originKey = normalizeOriginKey(item.origin) ?? item.origin;
            const candidateState = rootCandidatesByOrigin?.[originKey];
            const announceRootNotice =
              candidateState?.error !== undefined &&
              item.verification?.rootResolutionSource === 'unresolved' &&
              !announcedOrigins.has(originKey);
            if (announceRootNotice) {
              announcedOrigins.add(originKey);
            }
            return (
              <QueueItemRow
                key={item.changeId}
                item={item}
                editing={item.changeId === editingChangeId}
                verifyResult={
                  item.serverId === undefined ? undefined : verification?.resultOf(item.serverId)
                }
                onRecheck={() => verification?.recheck(item.serverId ?? '')}
                onTogglePreview={onTogglePreview}
                onConfirmInstance={onConfirmInstance}
                onUndo={onUndo}
                onRemove={onRemove}
                onForceRelease={onForceRelease}
                onResendUnknown={onResendUnknown}
                lockDomMove={sending}
                forceReleaseLocked={
                  item.serverId !== undefined && lockedServerIds?.has(item.serverId) === true
                }
                rootCandidates={candidateState?.candidates}
                rootCandidatesLoading={candidateState?.loading}
                rootNotice={candidateState?.error}
                announceRootNotice={announceRootNotice}
                activeRootBinding={rootBindings?.find((binding) => binding.origin === originKey)}
                onLoadRootCandidates={onLoadRootCandidates}
                onBindRoot={onBindRoot}
                onReleaseRoot={onReleaseRoot}
              />
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
