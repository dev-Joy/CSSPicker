import { useState } from 'react';
import { formatSourceLocation } from '@csspicker/shared';
import type { CssValueUnit, HoverPinMode, PseudoState } from '@csspicker/shared';
import { tokenHintOf } from '../lib/diff/token-hint';
import { parseNumeric, parseNumericWithUnit } from '../lib/diff/units';
import type { HoverPinFallbackReason } from '../lib/hover-pin/chrome-debugger';
import type { EditItem, DraftPatch } from '../lib/edit-store/types';
import { selectSendBlockReason } from '../lib/edit-store/selectors';
import { AdvancedOptions } from './AdvancedOptions';
import { DeclarationRow } from './DeclarationRow';
import { HoverPinToggle } from './HoverPinToggle';
import { InstanceImpactBadge } from './InstanceImpactBadge';
import { NoteInput } from './NoteInput';
import { RawCssInput } from './RawCssInput';
import { StyleRequestInput } from './StyleRequestInput';

// FR-03·FR-04·FR-05·FR-09·FR-11 — 선택 요약·pseudoState·토큰 힌트·선언 편집·Raw CSS·스타일 변경 요청·메모.
// 전송 가능 조건은 selectSendBlockReason 으로 UI에서 선검증하고 버튼을 비활성화한다(E-08·E-09 —
// 메모 단독 불가, 스타일 변경 요청 단독 가능: INT-20261206-005538).
// INT-20261206-185956 — 스타일 변경 요청·참고 메모를 주 입력으로 상단에 두고, pseudoState·토큰 힌트·
// hover 고정·CSS 선언·Raw CSS 는 "고급 옵션"(기본 접힘, 항목 전환·재선택 시 다시 접힘)으로 묶는다.
// 접힌 상태에서도 편집 요약 배지(변경 N건·Raw CSS·상태)를 토글 헤더에 표시한다.

const PSEUDO_STATES: readonly PseudoState[] = ['default', 'hover', 'focus', 'active'];

const unitOf = (item: EditItem, property: string, value: string): CssValueUnit =>
  item.units[property] ?? parseNumericWithUnit(value)?.unit ?? 'px';

export type EditPanelProps = {
  readonly item: EditItem;
  readonly selectionLabel?: string;
  readonly onChange: (patch: DraftPatch) => void;
  readonly onPreviewToggle: (enabled: boolean) => void;
  readonly onConfirmInstance: () => void;
  readonly onSend: () => void;
  readonly sendDisabled?: boolean;
  readonly hoverPinActive?: boolean;
  readonly hoverPinMode?: HoverPinMode;
  readonly hoverPinFallback?: HoverPinFallbackReason;
  /** E-02 — CORS 로 복제하지 못한 `:hover` 시트 수. */
  readonly hoverPinBlockedCount?: number;
  readonly onHoverPinToggle?: (enabled: boolean, mode: HoverPinMode) => void;
};

export function EditPanel({
  item,
  selectionLabel,
  onChange,
  onPreviewToggle,
  onConfirmInstance,
  onSend,
  sendDisabled = false,
  hoverPinActive = false,
  hoverPinMode = 'stylesheet-clone',
  hoverPinFallback,
  hoverPinBlockedCount = 0,
  onHoverPinToggle,
}: EditPanelProps) {
  // 같은 항목 rerender 시 펼침 유지, 항목(changeId) 전환 시(재선택 포함) 렌더 중 기본 접힘으로 초기화한다.
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [openFor, setOpenFor] = useState(item.changeId);
  if (openFor !== item.changeId) {
    setOpenFor(item.changeId);
    setAdvancedOpen(false);
  }
  const pseudoState = item.styleContext.pseudoState ?? 'default';
  const blockReason = selectSendBlockReason(item);
  const matchedTokenHints = tokenHintOf(item.changes, item.styleContext.cssVariables ?? []);
  const authoredTokens = Array.from(item.baseline.values())
    .filter((entry) => entry.matchedToken !== undefined)
    .map((entry) => ({
      token: entry.matchedToken as string,
      resolved: entry.resolvedTokenValue,
    }));
  const chain = item.reactTarget.componentChain
    .map((node) => node.name)
    .reverse()
    .join(' > ');
  const advancedBadges = [
    ...(item.changes.length > 0 ? [`변경 ${item.changes.length}건`] : []),
    ...((item.rawCss?.trim() ?? '') === '' ? [] : ['Raw CSS']),
    ...(pseudoState === 'default' ? [] : [`상태: ${pseudoState}`]),
  ];

  return (
    <section
      className="space-y-2 rounded border border-slate-200 p-2 text-xs"
      aria-label="편집 패널"
    >
      <header className="space-y-0.5">
        <h2 className="text-[11px] font-semibold text-slate-600">편집</h2>
        <p className="text-slate-600" data-selection-summary="true">
          선택: {selectionLabel ?? chain}
          <span className="ml-1 text-slate-400 [overflow-wrap:anywhere]">
            {formatSourceLocation(item.reactTarget.location)}
          </span>
        </p>
        {item.detachedTarget === true ? (
          <span
            className="inline-block rounded bg-slate-200 px-1 text-[10px] text-slate-600"
            data-detached-target="true"
          >
            타깃 분리됨
          </span>
        ) : null}
      </header>

      <StyleRequestInput
        value={item.styleRequest ?? ''}
        onChange={(styleRequest) => onChange({ styleRequest })}
      />
      <NoteInput value={item.note ?? ''} onChange={(note) => onChange({ note })} />

      <AdvancedOptions open={advancedOpen} onOpenChange={setAdvancedOpen} badges={advancedBadges}>
        <label className="flex items-center gap-2 text-[11px] text-slate-600">
          <span>상태(pseudoState)</span>
          <select
            aria-label="상태(pseudoState)"
            value={pseudoState}
            onChange={(event) => {
              const next = event.target.value;
              if (next === 'default' || next === 'hover' || next === 'focus' || next === 'active') {
                onChange({ pseudoState: next });
              }
            }}
            className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs"
          >
            {PSEUDO_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </label>

        {matchedTokenHints.length === 0 ? null : (
          <p className="text-[11px] text-emerald-700" data-token-match-hint="true">
            기존 토큰 유지 권장: {matchedTokenHints.join(', ')}
          </p>
        )}

        {authoredTokens.length === 0 ? null : (
          <p className="text-[11px] text-emerald-700" data-authored-token-hint="true">
            기존 토큰 유지 권장:{' '}
            {authoredTokens
              .map(({ token, resolved }) =>
                resolved === undefined ? token : `${token} (${resolved})`,
              )
              .join(', ')}
          </p>
        )}

        {onHoverPinToggle === undefined ? null : (
          <HoverPinToggle
            active={hoverPinActive}
            mode={hoverPinMode}
            {...(hoverPinFallback === undefined ? {} : { fallbackReason: hoverPinFallback })}
            blockedCount={hoverPinBlockedCount}
            onToggle={onHoverPinToggle}
          />
        )}

        <div className="space-y-1.5">
          {Array.from(item.baseline.entries()).map(([property, entry]) => {
            const current = entry.before ?? entry.beforeComputed;
            const numeric = parseNumeric(current) !== null;
            return (
              <DeclarationRow
                key={`${item.changeId}:${property}`}
                property={property}
                before={entry.before}
                beforeComputed={entry.beforeComputed}
                after={item.edits[property] ?? ''}
                unit={unitOf(item, property, current)}
                numeric={numeric}
                modified={item.changes.some((change) => change.property === property)}
                {...(entry.matchedToken === undefined ? {} : { matchedToken: entry.matchedToken })}
                onChange={(value) =>
                  onChange({
                    edits: { [property]: value },
                    ...(numeric ? { units: { [property]: unitOf(item, property, current) } } : {}),
                  })
                }
                onUnitChange={(unit) =>
                  onChange({
                    units: { [property]: unit },
                    edits: { [property]: item.edits[property] ?? '' },
                  })
                }
              />
            );
          })}
        </div>

        <RawCssInput value={item.rawCss ?? ''} onChange={(rawCss) => onChange({ rawCss })} />
      </AdvancedOptions>

      <InstanceImpactBadge
        instanceCount={item.instanceCount}
        instanceCountTruncated={item.instanceCountTruncated ?? false}
        confirmed={item.instanceConfirmed}
        onConfirmChange={(confirmed) => {
          if (confirmed) {
            onConfirmInstance();
          }
        }}
      />

      <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
        <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
          <input
            type="checkbox"
            aria-label="프리뷰"
            checked={item.previewEnabled}
            onChange={(event) => onPreviewToggle(event.target.checked)}
          />
          <span>프리뷰</span>
        </label>
        <button
          type="button"
          disabled={blockReason !== null || sendDisabled}
          onClick={onSend}
          className="rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          Pending 일괄 전송
        </button>
      </div>
      {blockReason === null ? null : (
        <p className="text-[11px] text-slate-500" data-send-block="true">
          전송 불가: {blockReason}
        </p>
      )}
    </section>
  );
}
