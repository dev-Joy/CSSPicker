import { Button, ToggleButton } from './ui';

// FR-02·INT-20261215-140844 — Pick 모드·DOM 이동 모드 토글 + 이동 Undo/Redo 컨트롤.

export type PickToolbarProps = {
  readonly active: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
  readonly moveActive?: boolean;
  readonly onToggleMove?: () => void;
  readonly undoCount?: number;
  readonly redoCount?: number;
  /** FR-09.2 — 전송 중 이동 Undo/Redo 잠금. */
  readonly moveHistoryDisabled?: boolean;
  readonly onUndoMove?: () => void;
  readonly onRedoMove?: () => void;
};

export function PickToolbar({
  active,
  disabled = false,
  onToggle,
  moveActive = false,
  onToggleMove,
  undoCount = 0,
  redoCount = 0,
  moveHistoryDisabled = false,
  onUndoMove,
  onRedoMove,
}: PickToolbarProps) {
  const hint = active
    ? '페이지에서 요소를 클릭하세요 (Escape 취소)'
    : moveActive
      ? '같은 부모 안의 요소를 드래그해 순서를 변경하세요 (Escape 종료)'
      : 'DOM에서 요소를 선택합니다';

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="sky"
          size="md"
          aria-pressed={active}
          disabled={disabled}
          onClick={onToggle}
          className="cp-pick gap-1.5 font-medium"
        >
          <svg aria-hidden="true" width={14} height={14} fill="none" stroke="currentColor">
            <path d="M7 0v4m0 6v4M0 7h4m6 0h4M2 7a5 5 0 0 1 10 0A5 5 0 0 1 2 7" />
          </svg>
          {active ? 'Pick 끄기' : 'Pick 시작'}
        </Button>
        {onToggleMove === undefined ? null : (
          <ToggleButton
            pressed={moveActive}
            tone="sky-outline"
            size="md"
            disabled={disabled}
            onClick={onToggleMove}
            className="font-medium"
          >
            {moveActive ? '이동 끄기' : 'DOM 이동'}
          </ToggleButton>
        )}
        {onUndoMove === undefined ? null : (
          <Button
            variant="secondary"
            size="xs"
            disabled={disabled || moveHistoryDisabled || undoCount <= 0}
            aria-label="DOM 이동 실행 취소"
            onClick={onUndoMove}
          >
            Undo{undoCount > 0 ? ` (${undoCount})` : ''}
          </Button>
        )}
        {onRedoMove === undefined ? null : (
          <Button
            variant="secondary"
            size="xs"
            disabled={disabled || moveHistoryDisabled || redoCount <= 0}
            aria-label="DOM 이동 다시 실행"
            onClick={onRedoMove}
          >
            Redo{redoCount > 0 ? ` (${redoCount})` : ''}
          </Button>
        )}
        {active ? <span className="cp-live text-xs text-sky-700">선택 중</span> : null}
      </div>
      <span className="block text-[13px] text-slate-600">{hint}</span>
    </div>
  );
}
