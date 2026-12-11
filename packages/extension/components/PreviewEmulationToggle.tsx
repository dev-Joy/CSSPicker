import type { ColorScheme } from '@csspicker/shared';
import type { PreviewEmulationError, PreviewViewport } from '../lib/messages/types';

// INT-20261210-222227 FR-01 — 사이드패널 미리보기 배경(Light/Dark)·뷰포트(Desktop/Mobile 390) 토글.
// 활성 항목 재클릭: 배경은 페이지 기본(null) 복귀, 뷰포트는 해제 상태가 없어 no-op.
// 실패 사유는 인라인 한글 1줄로 표시하고 편집 흐름은 막지 않는다(FR-06).

export type PreviewEmulationToggleProps = {
  readonly colorScheme: ColorScheme | null;
  readonly viewport: PreviewViewport;
  readonly error?: PreviewEmulationError | null;
  readonly onSelectColorScheme: (next: ColorScheme | null) => void;
  readonly onSelectViewport: (next: PreviewViewport) => void;
};

const COLOR_SCHEME_OPTIONS: readonly { readonly value: ColorScheme; readonly label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const VIEWPORT_OPTIONS: readonly { readonly value: PreviewViewport; readonly label: string }[] = [
  { value: 'desktop', label: 'Desktop' },
  { value: 'mobile-390', label: 'Mobile 390' },
];

const ERROR_TEXT: Readonly<Record<PreviewEmulationError, string>> = {
  'cdp-conflict': '개발자 도구가 열려 있어 미리보기를 바꿀 수 없어요',
  'attach-failed': '이 페이지에서는 미리보기를 바꿀 수 없어요',
  'command-failed': '미리보기를 적용하지 못했어요',
  detached: '미리보기가 해제되었어요 — 다시 선택해 주세요',
};

const buttonClass = (selected: boolean): string =>
  selected
    ? 'bg-slate-900 px-2 py-0.5 text-xs text-white'
    : 'border border-slate-300 px-2 py-0.5 text-xs text-slate-700';

export function PreviewEmulationToggle({
  colorScheme,
  viewport,
  error,
  onSelectColorScheme,
  onSelectViewport,
}: PreviewEmulationToggleProps) {
  return (
    <div className="space-y-1" data-preview-emulation="">
      <div className="flex items-center gap-2">
        <div role="group" aria-label="미리보기 배경" className="flex items-center gap-1">
          {COLOR_SCHEME_OPTIONS.map((option) => {
            const selected = colorScheme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectColorScheme(selected ? null : option.value)}
                className={buttonClass(selected)}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div role="group" aria-label="미리보기 뷰포트" className="flex items-center gap-1">
          {VIEWPORT_OPTIONS.map((option) => {
            const selected = viewport === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  if (!selected) {
                    onSelectViewport(option.value);
                  }
                }}
                className={buttonClass(selected)}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {error === undefined || error === null ? null : (
        <p role="status" className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">
          {ERROR_TEXT[error]}
        </p>
      )}
    </div>
  );
}
