// FR-02 — Pick 모드 토글. 활성 상태를 aria-pressed 로 노출한다.

export type PickToolbarProps = {
  readonly active: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
};

export function PickToolbar({ active, disabled = false, onToggle }: PickToolbarProps) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        aria-pressed={active}
        disabled={disabled}
        onClick={onToggle}
        className={
          active
            ? 'rounded bg-sky-600 px-3 py-1 text-xs font-medium text-white disabled:bg-slate-300'
            : 'rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 disabled:opacity-50'
        }
      >
        {active ? 'Pick 끄기' : 'Pick 시작'}
      </button>
      <span className="text-xs text-slate-400">
        {active ? '페이지에서 요소를 클릭하세요 (Escape 취소)' : 'DOM에서 요소를 선택합니다'}
      </span>
    </div>
  );
}
