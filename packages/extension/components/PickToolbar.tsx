import { ToggleButton } from './ui';

// FR-02 — Pick 모드 토글. 활성 상태를 aria-pressed 로 노출한다.

export type PickToolbarProps = {
  readonly active: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
};

export function PickToolbar({ active, disabled = false, onToggle }: PickToolbarProps) {
  return (
    <div className="flex items-center gap-2">
      <ToggleButton
        pressed={active}
        tone="sky-outline"
        size="md"
        disabled={disabled}
        onClick={onToggle}
        className="font-medium"
      >
        {active ? 'Pick 끄기' : 'Pick 시작'}
      </ToggleButton>
      <span className="text-xs text-slate-400">
        {active ? '페이지에서 요소를 클릭하세요 (Escape 취소)' : 'DOM에서 요소를 선택합니다'}
      </span>
    </div>
  );
}
