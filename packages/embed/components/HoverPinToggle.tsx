import { useState } from 'react';
import type { HoverPinMode } from '@csspicker/shared';
import type { HoverPinFallbackReason } from '../lib/hover-pin/chrome-debugger';
import { fallbackBadgeText } from '../lib/hover-pin/mode';
import { Banner, Panel, Select, ToggleButton } from './ui';

// FR-09·E-03·E-05 — `:hover` 고정 토글. 기본 stylesheet-clone, 고급 chrome-debugger.
// C-8 안내(`JS hover 미재현 시 debugger 옵션 사용`)와 폴백·권한 안내 배지는 비차단으로 표시한다.
// debugger 권한은 설치 시 필수 부여이므로 권한 요청 UI/코드를 두지 않는다.

export type HoverPinToggleProps = {
  readonly active: boolean;
  readonly mode?: HoverPinMode;
  readonly fallbackReason?: HoverPinFallbackReason;
  /** CORS 등으로 복제하지 못한 시트 수(E-02 안내, 선택). */
  readonly blockedCount?: number;
  readonly onToggle: (enabled: boolean, mode: HoverPinMode) => void;
  /** INT-20261215-140847 FR-3 — script embed 모드의 chrome-debugger CDP 미지원 분기. */
  readonly debuggerAvailable?: boolean;
};

export function HoverPinToggle({
  active,
  mode = 'stylesheet-clone',
  fallbackReason,
  blockedCount = 0,
  onToggle,
  debuggerAvailable = true,
}: HoverPinToggleProps) {
  const [selected, setSelected] = useState<HoverPinMode>(mode);
  const [lastMode, setLastMode] = useState<HoverPinMode>(mode);

  // prop 이 바뀌면 effect 없이 렌더 중 동기화한다(React 권장 패턴).
  if (mode !== lastMode) {
    setLastMode(mode);
    setSelected(mode);
  }

  const effectiveMode: HoverPinMode = debuggerAvailable ? selected : 'stylesheet-clone';

  const selectMode = (next: HoverPinMode): void => {
    if (!debuggerAvailable) {
      setSelected('stylesheet-clone');
      if (active) {
        onToggle(true, 'stylesheet-clone');
      }
      return;
    }
    setSelected(next);
    if (active) {
      onToggle(true, next); // 켜진 상태에서 모드를 바꾸면 즉시 재적용한다.
    }
  };

  return (
    <Panel
      as="section"
      className="space-y-1 text-[11px]"
      aria-label="hover 고정"
      {...(debuggerAvailable ? {} : { 'data-hover-pin-cdp-unsupported': 'true' })}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ToggleButton
            pressed={active}
            tone="sky"
            size="sm"
            aria-label="hover 고정 토글"
            onClick={() => onToggle(!active, effectiveMode)}
            className="font-medium"
          >
            {active ? 'hover 고정 해제' : 'hover 고정'}
          </ToggleButton>
          <Select
            size="xs"
            aria-label="hover 고정 모드"
            value={effectiveMode}
            disabled={!debuggerAvailable}
            onChange={(event) => {
              const next = event.target.value;
              if (next === 'stylesheet-clone' || next === 'chrome-debugger') {
                selectMode(next);
              }
            }}
          >
            <option value="stylesheet-clone">stylesheet-clone (기본)</option>
            {debuggerAvailable ? (
              <option value="chrome-debugger">chrome-debugger (고급)</option>
            ) : null}
          </Select>
        </div>
        <span className="text-[10px] text-slate-400" data-hover-pin-mode={effectiveMode}>
          {active ? '고정 중' : '꺼짐'}
        </span>
      </div>

      {debuggerAvailable ? (
        <p className="text-slate-500" data-hover-pin-c8="true">
          JS hover 미재현 시 debugger 옵션 사용
        </p>
      ) : (
        <p className="text-slate-500" data-hover-pin-cdp-unsupported-note="true">
          스크립트 모드에서는 stylesheet-clone만 사용합니다
        </p>
      )}

      {fallbackReason === undefined ? null : (
        <Banner
          as="p"
          tone="warning"
          density="compact"
          bordered={false}
          role="status"
          data-hover-fallback="true"
        >
          {fallbackBadgeText(fallbackReason)}
        </Banner>
      )}

      {blockedCount > 0 ? (
        <p className="text-amber-700" data-hover-blocked="true" role="status">
          일부 스타일시트(:hover)를 복제할 수 없습니다 ({blockedCount}개)
        </p>
      ) : null}

      {debuggerAvailable ? (
        <p className="text-[10px] text-slate-400" data-hover-permission-note="true">
          debugger 모드는 설치 시 부여된 권한을 사용합니다.
        </p>
      ) : null}
    </Panel>
  );
}
