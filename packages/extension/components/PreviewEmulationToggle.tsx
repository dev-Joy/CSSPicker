import type { ColorScheme } from '@csspicker/shared';
import type { PreviewEmulationError, PreviewViewport } from '../lib/messages/types';
import { Banner, ToggleButton } from './ui';

// INT-20261210-222227 FR-01 — 사이드패널 미리보기 배경(Light/Dark)·뷰포트(Desktop/Mobile 390) 토글.
// 활성 항목 재클릭: 배경은 페이지 기본(null) 복귀, 뷰포트는 해제 상태가 없어 no-op.
// 실패 사유는 인라인 한글 1줄로 표시하고 편집 흐름은 막지 않는다(FR-06).

export type PreviewEmulationToggleProps = {
  readonly colorScheme: ColorScheme | null;
  readonly viewport: PreviewViewport;
  readonly error?: PreviewEmulationError | null;
  readonly onSelectColorScheme: (next: ColorScheme | null) => void;
  readonly onSelectViewport: (next: PreviewViewport) => void;
  /** INT-20261215-140847 FR-3 — script embed 모드의 chrome.debugger CDP 미지원 분기. */
  readonly cdpAvailable?: boolean;
};

const CDP_UNSUPPORTED_TITLE =
  '스크립트 삽입 모드에서는 브라우저 확장 CDP 기능을 사용할 수 없습니다';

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

export function PreviewEmulationToggle({
  colorScheme,
  viewport,
  error,
  onSelectColorScheme,
  onSelectViewport,
  cdpAvailable = true,
}: PreviewEmulationToggleProps) {
  const unsupported = !cdpAvailable;
  const unsupportedProps = unsupported
    ? { title: CDP_UNSUPPORTED_TITLE, 'aria-disabled': true as const }
    : {};
  return (
    <div
      className="space-y-1"
      data-preview-emulation=""
      {...(unsupported
        ? { 'data-cdp-unsupported': 'true', title: CDP_UNSUPPORTED_TITLE }
        : {})}
    >
      <div className="flex items-center gap-2">
        <div role="group" aria-label="미리보기 배경" className="flex items-center gap-1">
          {COLOR_SCHEME_OPTIONS.map((option) => {
            const selected = colorScheme === option.value;
            return (
              <ToggleButton
                key={option.value}
                pressed={selected}
                tone="slate-outline"
                size="sm"
                disabled={unsupported}
                {...unsupportedProps}
                onClick={() => {
                  if (!cdpAvailable) {
                    return;
                  }
                  onSelectColorScheme(selected ? null : option.value);
                }}
              >
                {option.label}
              </ToggleButton>
            );
          })}
        </div>

        <div role="group" aria-label="미리보기 뷰포트" className="flex items-center gap-1">
          {VIEWPORT_OPTIONS.map((option) => {
            const selected = viewport === option.value;
            return (
              <ToggleButton
                key={option.value}
                pressed={selected}
                tone="slate-outline"
                size="sm"
                disabled={unsupported}
                {...unsupportedProps}
                onClick={() => {
                  if (!cdpAvailable || selected) {
                    return;
                  }
                  onSelectViewport(option.value);
                }}
              >
                {option.label}
              </ToggleButton>
            );
          })}
        </div>
      </div>

      {unsupported ? (
        <p className="text-[10px] text-slate-400" data-cdp-unsupported-note="true">
          Light/Dark·Mobile 390은 Chrome 확장에서만 지원됩니다
        </p>
      ) : null}

      {error === undefined || error === null ? null : (
        <Banner as="p" tone="warning" density="compact" bordered={false} role="status">
          {ERROR_TEXT[error]}
        </Banner>
      )}
    </div>
  );
}
