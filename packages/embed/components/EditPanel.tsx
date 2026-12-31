import { useState } from 'react';
import { formatSourceLocation } from '@csspicker/shared';
import type { HoverPinMode, PseudoState } from '@csspicker/shared';
import type { ContrastWarning as ContrastWarningResult } from '../lib/contrast/measure-contrast';
import { EMPTY_DRAFT_MESSAGE } from '../lib/diff/draft';
import { tokenHintOf } from '../lib/diff/token-hint';
import type { HoverPinFallbackReason } from '../lib/hover-pin/chrome-debugger';
import type { EditItem, DraftPatch } from '../lib/edit-store/types';
import type { ChromeAiOnboardingState } from '../lib/style-request/chrome-ai';
import type { StyleRequestPreviewState } from '../lib/style-request/parse-style-request';
import type { LayoutState } from '../lib/messages/types';
import type { StyleRequestPreviewController } from '../lib/style-request/use-style-request-preview';
import type { TextRequestPreviewState } from '../lib/text-request/use-text-request';
import { selectSendBlockReason } from '../lib/edit-store/selectors';
import { editPromptOf } from '../lib/plain-controls/generate-edit-prompt';
import { styleReferenceOf } from '../lib/style-copy/compose-reference-edits';
import type { StyleReferenceController } from '../lib/style-copy/use-style-reference';
import { UI_TERMS } from '../lib/ui-terms';
import { AdvancedOptions } from './AdvancedOptions';
import { ContrastWarning } from './ContrastWarning';
import { EditPromptPreview } from './EditPromptPreview';
import { HoverPinToggle } from './HoverPinToggle';
import { InstanceImpactBadge } from './InstanceImpactBadge';
import { LayoutControls } from './LayoutControls';
import { NoteInput } from './NoteInput';
import { PlainControlsSection } from './PlainControlsSection';
import { RawCssInput } from './RawCssInput';
import { StyleReferencePicker } from './StyleReferencePicker';
import { StyleRequestInput } from './StyleRequestInput';
import { Badge, Button, Panel, Select } from './ui';

// FR-03·FR-04·FR-05·FR-09·FR-11 — 선택 요약·pseudoState·토큰 힌트·선언 편집·Raw CSS·스타일 변경 요청·메모.
// 전송 가능 조건은 selectSendBlockReason 으로 UI에서 선검증하고 버튼을 비활성화한다(E-08·E-09 —
// 메모 단독 불가, 스타일 변경 요청 단독 가능: INT-20261206-005538).
// INT-20261206-185956 — 스타일 변경 요청·참고 메모를 주 입력으로 상단에 두고, pseudoState·토큰 힌트·
// hover 고정·CSS 선언·Raw CSS 는 "고급 옵션"(기본 접힘, 항목 전환·재선택 시 다시 접힘)으로 묶는다.
// 접힌 상태에서도 편집 요약 배지(변경 N건·Raw CSS·상태)를 토글 헤더에 표시한다.
// INT-20261210-222226 — CSS 속성명 행을 쉬운말 묶음 컨트롤(PlainControlsSection)로 대체하고,
// 조정값을 실제 CSS 속성명·값으로 담은 생성 프롬프트(복사 제공)를 패널 끝에 둔다.

const PSEUDO_STATES: readonly PseudoState[] = ['default', 'hover', 'focus', 'active'];

const PSEUDO_STATE_LABELS: Readonly<Record<PseudoState, string>> = {
  default: '기본',
  hover: '마우스 올림',
  focus: '포커스(입력 중)',
  active: '누르는 중',
};

export type EditPanelProps = {
  readonly item: EditItem;
  readonly selectionLabel?: string;
  readonly onChange: (patch: DraftPatch) => void;
  readonly onPreviewToggle: (enabled: boolean) => void;
  readonly onConfirmInstance: () => void;
  readonly onSend: () => void;
  readonly sendDisabled?: boolean;
  /** INT-20261215-140846 · INT-20261231-135323 — 전송 버튼 라벨(기본 '이 항목만 전송'). */
  readonly sendLabel?: string;
  /** INT-20261231-135323 — 파생 초안 미확정·선행 dom_move 순서 등 추가 차단 사유. */
  readonly sendBlockReasonOverride?: string | null;
  readonly hoverPinActive?: boolean;
  readonly hoverPinMode?: HoverPinMode;
  readonly hoverPinFallback?: HoverPinFallbackReason;
  /** E-02 — CORS 로 복제하지 못한 `:hover` 시트 수. */
  readonly hoverPinBlockedCount?: number;
  readonly onHoverPinToggle?: (enabled: boolean, mode: HoverPinMode) => void;
  /** INT-20261215-140847 FR-3 — script embed 모드의 chrome.debugger CDP 미지원 분기. */
  readonly cdpAvailable?: boolean;
  /** INT-20261218-123839 — 자연어 스타일 요청 인라인 미리보기 콜백·상태(선택적, 하위 호환). */
  readonly onStyleRequestPreviewApply?: (value: string) => void;
  readonly onStyleRequestPreviewSchedule?: (value: string) => void;
  readonly onStyleRequestPreviewAi?: (value: string) => void;
  readonly onStyleRequestPreviewCancel?: () => void;
  readonly onStyleRequestPreviewConfirm?: () => void;
  /** INT-20261225-011031 — 배치 컨트롤과 되묻기. */
  readonly layout?: Pick<StyleRequestPreviewController, 'applyLayout' | 'choose' | 'resetLayout'>;
  /** INT-20261225-011033 — 지금 배치에서 쓸 수 있는 컨트롤. */
  readonly layoutState?: LayoutState | null;
  readonly styleRequestPreview?: StyleRequestPreviewState;
  readonly textPreviewState?: TextRequestPreviewState;
  /** 기본 초안이 비어도 다른 전송 가능한 초안(예: 확정한 글자 변경)이 있으면 전송을 허용한다(FR-26). */
  readonly hasSendableDrafts?: boolean;
  readonly chromeAi?: ChromeAiOnboardingState;
  /** INT-20261225-011037 — 다른 요소 스타일 가져오기. */
  readonly styleReference?: StyleReferenceController;
  /** INT-20261225-011042 — 글자와 배경의 대비가 낮거나 확인할 수 없을 때만 있다. */
  readonly contrast?: ContrastWarningResult | null;
};

export function EditPanel({
  item,
  selectionLabel,
  onChange,
  onPreviewToggle,
  onConfirmInstance,
  onSend,
  sendDisabled = false,
  sendLabel = UI_TERMS.sendSingle,
  sendBlockReasonOverride = null,
  hoverPinActive = false,
  hoverPinMode = 'stylesheet-clone',
  hoverPinFallback,
  hoverPinBlockedCount = 0,
  onHoverPinToggle,
  cdpAvailable = true,
  onStyleRequestPreviewApply,
  onStyleRequestPreviewSchedule,
  onStyleRequestPreviewAi,
  onStyleRequestPreviewCancel,
  onStyleRequestPreviewConfirm,
  layout,
  layoutState = null,
  styleRequestPreview,
  textPreviewState,
  hasSendableDrafts = false,
  chromeAi,
  styleReference,
  contrast = null,
}: EditPanelProps) {
  // 같은 항목 rerender 시 펼침 유지, 항목(changeId) 전환 시(재선택 포함) 렌더 중 기본 접힘으로 초기화한다.
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [openFor, setOpenFor] = useState(item.changeId);
  if (openFor !== item.changeId) {
    setOpenFor(item.changeId);
    setAdvancedOpen(false);
  }
  const pseudoState = item.styleContext.pseudoState ?? 'default';
  const rawBlockReason = selectSendBlockReason(item);
  const baseBlockReason =
    rawBlockReason === EMPTY_DRAFT_MESSAGE &&
    hasSendableDrafts &&
    (item.textPhrase === undefined || item.textPhrase.trim().length === 0)
      ? null
      : rawBlockReason;
  const blockReason = sendBlockReasonOverride ?? baseBlockReason;

  if (item.kind === 'dom_move' && item.domMove !== undefined) {
    const posLabel = item.domMove.newPosition === 'before' ? '앞' : '뒤';
    return (
      <Panel as="section" className="space-y-2.5 text-[13px]" aria-label="편집 패널">
        <header className="space-y-0.5">
          <h2 className="text-[15px] font-semibold text-slate-800">{UI_TERMS.move} 편집</h2>
          <p className="font-mono text-xs text-slate-700 [overflow-wrap:anywhere]">
            {item.domMove.movedSelector} → {item.domMove.referenceSelector} {posLabel} (
            {item.domMove.fromIndex + 1}번째 → {item.domMove.toIndex + 1}번째)
          </p>
          <p className="text-xs text-slate-500">
            감싸는 요소:{' '}
            <code className="[overflow-wrap:anywhere]">{item.domMove.parentSelector}</code>
          </p>
          {item.domMove.listKeyHint === undefined ? null : (
            <p className="text-xs text-slate-500">
              목록 항목 구분값: <code>{item.domMove.listKeyHint}</code>
            </p>
          )}
        </header>

        <NoteInput value={item.note ?? ''} onChange={(note) => onChange({ note })} />

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-2.5">
          <Button
            variant="primary"
            size="sm"
            disabled={blockReason !== null || sendDisabled}
            onClick={onSend}
            className="font-medium"
          >
            {sendLabel}
          </Button>
        </div>
        {blockReason === null ? null : (
          <p className="text-xs text-slate-500" data-send-block="true">
            전송 불가: {blockReason}
          </p>
        )}
      </Panel>
    );
  }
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
    ...((item.rawCss?.trim() ?? '') === '' ? [] : [UI_TERMS.rawCss]),
    ...(pseudoState === 'default' ? [] : [`상태: ${PSEUDO_STATE_LABELS[pseudoState]}`]),
  ];
  const prompt = editPromptOf(
    {
      fileName: item.reactTarget.location.file,
      screenLabel: selectionLabel ?? null,
      componentName: item.reactTarget.componentChain[0]?.name ?? null,
    },
    item.baseline,
    item.edits,
    {
      changedProperties: new Set(item.changes.map((change) => change.property)),
      styleRequest: item.styleRequest ?? null,
      copied: styleReferenceOf(item),
      parentChange: item.parentChange ?? null,
      ...(item.structuredRequests === undefined
        ? {}
        : { structured: item.structuredRequests, structuredParent: item.structuredParent }),
      pseudoState,
    },
  );

  return (
    <Panel as="section" className="space-y-2.5 text-[13px]" aria-label="편집 패널">
      <header className="space-y-0.5">
        <h2 className="text-[15px] font-semibold text-slate-800">편집</h2>
        <p className="text-slate-600" data-selection-summary="true">
          선택: {selectionLabel ?? chain}
          <span className="ml-1 text-slate-500 [overflow-wrap:anywhere]">
            {formatSourceLocation(item.reactTarget.location)}
          </span>
        </p>
        {item.detachedTarget === true ? (
          <Badge tone="muted" data-detached-target="true">
            화면에서 찾을 수 없음
          </Badge>
        ) : null}
      </header>

      <PlainControlsSection item={item} onChange={onChange} />
      {layout === undefined ? null : (
        <LayoutControls
          key={item.changeId}
          blocked={pseudoState !== 'default'}
          state={layoutState}
          onApply={layout.applyLayout}
          {...(item.parentChange === undefined
            ? {}
            : {
                onReset: () => {
                  onChange({ parent: null });
                  layout.resetLayout();
                },
              })}
        />
      )}
      {styleReference === undefined ? null : <StyleReferencePicker view={styleReference} />}

      <StyleRequestInput
        key={`request-${item.changeId}`}
        value={item.styleRequest ?? ''}
        onChange={(styleRequest) => onChange({ styleRequest })}
        {...(onStyleRequestPreviewApply === undefined
          ? {}
          : { onPreviewApply: onStyleRequestPreviewApply })}
        {...(onStyleRequestPreviewSchedule === undefined
          ? {}
          : { onPreviewSchedule: onStyleRequestPreviewSchedule })}
        {...(onStyleRequestPreviewAi === undefined ? {} : { onPreviewAi: onStyleRequestPreviewAi })}
        {...(onStyleRequestPreviewCancel === undefined
          ? {}
          : { onPreviewCancel: onStyleRequestPreviewCancel })}
        {...(onStyleRequestPreviewConfirm === undefined
          ? {}
          : { onPreviewConfirm: onStyleRequestPreviewConfirm })}
        {...(layout === undefined ? {} : { onPreviewChoose: layout.choose })}
        {...(styleRequestPreview === undefined ? {} : { previewState: styleRequestPreview })}
        {...(textPreviewState === undefined ? {} : { textPreviewState })}
        {...(chromeAi === undefined ? {} : { chromeAi })}
      />
      <ContrastWarning key={`contrast-${item.changeId}`} warning={contrast} />
      <NoteInput value={item.note ?? ''} onChange={(note) => onChange({ note })} />

      <AdvancedOptions open={advancedOpen} onOpenChange={setAdvancedOpen} badges={advancedBadges}>
        <label className="flex items-center gap-2.5 text-xs text-slate-600">
          <span>요소 상태</span>
          <Select
            aria-label="요소 상태"
            value={pseudoState}
            onChange={(event) => {
              const next = event.target.value;
              if (next === 'default' || next === 'hover' || next === 'focus' || next === 'active') {
                onChange({ pseudoState: next });
              }
            }}
          >
            {PSEUDO_STATES.map((state) => (
              <option key={state} value={state}>
                {PSEUDO_STATE_LABELS[state]}
              </option>
            ))}
          </Select>
        </label>

        {matchedTokenHints.length === 0 ? null : (
          <p className="text-xs text-emerald-700" data-token-match-hint="true">
            기존 토큰 유지 권장: {matchedTokenHints.join(', ')}
          </p>
        )}

        {authoredTokens.length === 0 ? null : (
          <p className="text-xs text-emerald-700" data-authored-token-hint="true">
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
            debuggerAvailable={cdpAvailable}
          />
        )}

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

      <div className="flex items-center justify-between gap-2.5 border-t border-slate-200 pt-2.5">
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            aria-label={UI_TERMS.preview}
            checked={item.previewEnabled}
            onChange={(event) => onPreviewToggle(event.target.checked)}
          />
          <span>{UI_TERMS.preview}</span>
        </label>
        <Button
          variant="primary"
          size="sm"
          disabled={blockReason !== null || sendDisabled}
          onClick={onSend}
          className="font-medium"
        >
          {sendLabel}
        </Button>
      </div>
      {blockReason === null ? null : (
        <p className="text-xs text-slate-500" data-send-block="true">
          전송 불가: {blockReason}
        </p>
      )}

      <EditPromptPreview value={prompt} />
    </Panel>
  );
}
