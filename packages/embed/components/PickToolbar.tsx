import { UI_TERMS } from '../lib/ui-terms';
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
    ? '페이지에서 요소를 클릭하세요. ↑/↓ 키로 바깥쪽·안쪽 요소를 고를 수 있습니다 (Escape 취소)'
    : moveActive
      ? '같은 묶음 안에서 요소를 끌어 순서를 바꾸세요 (Escape 종료)'
      : '페이지에서 바꿀 요소를 고릅니다';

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
          {active ? `${UI_TERMS.pick} 끄기` : `${UI_TERMS.pick} 시작`}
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
            {moveActive ? `${UI_TERMS.move} 끄기` : UI_TERMS.move}
          </ToggleButton>
        )}
        <div className="flex gap-2">
          {onUndoMove === undefined ? null : (
            <Button
              variant="secondary"
              size="xs"
              disabled={disabled || moveHistoryDisabled || undoCount <= 0}
              aria-label={`${UI_TERMS.move} ${UI_TERMS.undo}`}
              onClick={onUndoMove}
            >
              {UI_TERMS.undo}
              {undoCount > 0 ? ` (${undoCount})` : ''}
            </Button>
          )}
          {onRedoMove === undefined ? null : (
            <Button
              variant="secondary"
              size="xs"
              disabled={disabled || moveHistoryDisabled || redoCount <= 0}
              aria-label={`${UI_TERMS.move} ${UI_TERMS.redo}`}
              onClick={onRedoMove}
            >
              {UI_TERMS.redo}
              {redoCount > 0 ? ` (${redoCount})` : ''}
            </Button>
          )}
        </div>
        {active ? <span className="cp-live text-xs text-sky-700">선택 중</span> : null}
      </div>
      <span className="block text-[13px] text-slate-600">{hint}</span>
      {onUndoMove !== undefined && (undoCount > 0 || redoCount > 0) ? (
        <span className="block text-xs text-slate-600" data-move-shortcuts="">
          {UI_TERMS.move} 단축키 — 패널의 빈 곳을 누른 뒤 Ctrl/Cmd+Z {UI_TERMS.undo},
          Ctrl/Cmd+Shift+Z 또는 Ctrl+Y {UI_TERMS.redo}
        </span>
      ) : null}
    </div>
  );
}
