import { useState } from 'react';
import { formatSourceLocation, isTerminal, normalizeStyleRequest } from '@csspicker/shared';
import type { ProjectRootBinding, ProjectRootCandidate } from '@csspicker/shared';
import type { EditItem } from '../lib/edit-store/types';
import { UI_TERMS } from '../lib/ui-terms';
import type { VerifyResult } from '../lib/verify/verify-applied';
import { InstanceImpactBadge } from './InstanceImpactBadge';
import { SCOPE_LABELS } from './scope-labels';
import { StatusBadge } from './StatusBadge';
import { Button, Input, Panel } from './ui';
import { VerifyOutcome } from './VerifySummary';

// FR-08·§6.6·E-04·E-10·E-22 — 큐 한 행. 미리보기 On/Off·Undo·강제 해제 2단계·
// unknown 재전송/삭제·definitionLocation 표시를 담당한다.

export type QueueItemRowProps = {
  readonly item: EditItem;
  readonly onTogglePreview: (changeId: string, enabled: boolean) => void;
  readonly onConfirmInstance: (changeId: string) => void;
  readonly onUndo: (item: EditItem) => void;
  readonly onRemove: (item: EditItem) => void;
  readonly onForceRelease: (item: EditItem) => void;
  readonly onResendUnknown: (item: EditItem) => void;
  /** FR-09.2 — 전송 중 dom_move 항목의 Undo·삭제를 잠근다(스타일 항목 무영향). */
  readonly lockDomMove?: boolean;
  /** INT-20261215-140846 — Headless 실행기가 선점 중인 항목의 강제 해제를 잠근다. */
  readonly forceReleaseLocked?: boolean;
  /** INT-20261217-182318 — 루트 미확정 항목의 후보·바인딩 UI. */
  readonly rootCandidates?: readonly ProjectRootCandidate[];
  readonly rootCandidatesLoading?: boolean;
  readonly rootNotice?: string;
  /** 같은 origin 의 여러 행이 같은 rootNotice 를 그릴 때 한 행만 낭독한다. */
  readonly announceRootNotice?: boolean;
  readonly activeRootBinding?: ProjectRootBinding;
  readonly onLoadRootCandidates?: (origin: string) => void;
  readonly onBindRoot?: (origin: string, projectRoot: string) => void;
  readonly onReleaseRoot?: (origin: string) => void;
  /** INT-20261224-125449 — 편집 패널이 열린 초안의 행 표시. */
  readonly editing?: boolean;
  /** INT-20261225-011035 — 화면 값 확인 결과. */
  readonly verifyResult?: VerifyResult | undefined;
  readonly onRecheck?: () => void;
  /** INT-20261231-135323 — 초안 선택 전송 체크박스 및 단건 전송 제어(draft 전용). */
  readonly selected?: boolean;
  readonly selectDisabled?: boolean;
  readonly selectBlockReason?: string | null;
  readonly onToggleSelect?: (changeId: string, selected: boolean) => void;
  readonly onSendSingle?: (changeId: string) => void;
  readonly singleSendDisabled?: boolean;
  readonly singleSendBlockReason?: string | null;
};

/** 스타일 요청 단독 항목 요약의 최대 표시 길이(초과 시 말줄임). */
const STYLE_REQUEST_SUMMARY_MAX = 40;

const declarationsOf = (changes: EditItem['changes']): string => {
  const parts = changes.slice(0, 2).map((change) => `${change.property}: ${change.after}`);
  const rest = changes.length - parts.length;
  return rest > 0 ? `${parts.join(', ')} 외 ${rest}` : parts.join(', ');
};

const STATE_LABELS = { hover: '마우스 올림', focus: '포커스', active: '누르는 중' } as const;

const summaryOf = (item: EditItem): string => {
  const { pseudoState = 'default' } = item.styleContext;
  const count = item.structuredRequests?.length ?? 0;
  const summary = changeSummaryOf(item);
  return [
    ...(pseudoState === 'default' || item.kind === 'dom_move' || item.kind === 'text_change'
      ? [summary]
      : [`${STATE_LABELS[pseudoState]}: ${summary}`]),
    ...(count === 0 ? [] : [`화면 크기·위치 요청 ${count}건`]),
  ].join(' · ');
};

const changeSummaryOf = (item: EditItem): string => {
  if (item.kind === 'dom_move' && item.domMove !== undefined) {
    const posLabel = item.domMove.newPosition === 'before' ? '앞' : '뒤';
    return `[${UI_TERMS.move}] ${item.domMove.movedSelector} → ${item.domMove.referenceSelector} ${posLabel} (${item.domMove.fromIndex + 1}번째 → ${item.domMove.toIndex + 1}번째)`;
  }
  if (item.kind === 'text_change' && item.textChange !== undefined) {
    return `글자: "${item.textChange.before}" → "${item.textChange.after}"`;
  }
  const { changes } = item;
  const parentChanges = item.parentChange?.changes ?? [];
  if (parentChanges.length > 0) {
    const parent = `부모: ${declarationsOf(parentChanges)}`;
    return changes.length === 0 ? parent : `${declarationsOf(changes)}, ${parent}`;
  }
  if (changes.length === 0) {
    if (item.rawCss !== undefined && item.rawCss.trim().length > 0) {
      return UI_TERMS.rawCss;
    }
    const styleRequest = normalizeStyleRequest(item.styleRequest) ?? '';
    if (styleRequest.length > 0) {
      const text =
        styleRequest.length > STYLE_REQUEST_SUMMARY_MAX
          ? `${styleRequest.slice(0, STYLE_REQUEST_SUMMARY_MAX)}…`
          : styleRequest;
      return `스타일 요청: ${text}`;
    }
    return '변경 없음';
  }
  return declarationsOf(changes);
};

export function QueueItemRow({
  item,
  onTogglePreview,
  onConfirmInstance,
  onUndo,
  onRemove,
  onForceRelease,
  onResendUnknown,
  lockDomMove = false,
  forceReleaseLocked = false,
  rootCandidates,
  rootCandidatesLoading = false,
  rootNotice,
  announceRootNotice = true,
  activeRootBinding,
  onLoadRootCandidates,
  onBindRoot,
  onReleaseRoot,
  editing = false,
  verifyResult,
  onRecheck,
  selected,
  selectDisabled = false,
  selectBlockReason = null,
  onToggleSelect,
  onSendSingle,
  singleSendDisabled = false,
  singleSendBlockReason = null,
}: QueueItemRowProps) {
  const [confirmingRelease, setConfirmingRelease] = useState(false);
  const [rootPathInput, setRootPathInput] = useState('');
  const domMoveLocked = lockDomMove && item.kind === 'dom_move';
  const isDraft = item.status === 'draft';
  const showSelectCheckbox = isDraft && (onToggleSelect !== undefined || selected !== undefined);
  const summaryText = summaryOf(item);
  const rowBlockReason = isDraft ? (selectBlockReason ?? singleSendBlockReason) : null;
  const blockReasonId = rowBlockReason === null ? undefined : `send-block-${item.changeId}`;
  const claimed = item.status === 'claimed';
  const terminal = isTerminal(item.status);
  const unresolved =
    item.warnings?.some((warning) => warning.code === 'definition-location-unresolved') ?? false;
  const protectedArea =
    item.warnings?.some((warning) => warning.code === 'protected-area') ?? false;
  const outsideProjectRoot = item.verification?.reason === 'path-outside-project-root';
  const rootUnresolved = item.verification?.rootResolutionSource === 'unresolved';

  return (
    <Panel
      as="li"
      className="space-y-1.5 text-[13px]"
      data-change-id={item.changeId}
      aria-current={editing ? 'true' : undefined}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2">
          {showSelectCheckbox ? (
            <input
              type="checkbox"
              className="mt-0.5 shrink-0"
              data-action="select-draft"
              aria-label={`전송 선택: ${summaryText}`}
              aria-describedby={selectBlockReason !== null ? blockReasonId : undefined}
              title={selectBlockReason ?? undefined}
              checked={selected === true && !selectDisabled}
              disabled={selectDisabled}
              onChange={(event) => onToggleSelect?.(item.changeId, event.target.checked)}
            />
          ) : null}
          <div className="min-w-0 space-y-0.5">
            {editing ? <p className="text-xs font-semibold text-sky-700">편집 중</p> : null}
            <p className="truncate font-mono text-xs text-slate-700">
              {formatSourceLocation(item.reactTarget.location)}
            </p>
            <p className="truncate text-xs text-slate-500">{summaryText}</p>
          </div>
        </div>
        <StatusBadge
          status={item.status}
          {...(item.skipReason === undefined ? {} : { skipReason: item.skipReason })}
          definitionLocationUnresolved={unresolved}
          protectedArea={protectedArea}
          unknownAfterSync={item.unknownAfterSync ?? false}
          detachedTarget={item.detachedTarget ?? false}
          projectRootUnresolved={rootUnresolved}
        />
      </div>

      <VerifyOutcome result={verifyResult} onRecheck={() => onRecheck?.()} />

      <p className="text-xs text-slate-500">
        범위: {SCOPE_LABELS[item.reactTarget.scope]}
        {item.definitionLocationText === undefined ? null : (
          <span className="ml-1 text-slate-600">
            · 정의 위치:{' '}
            <code className="[overflow-wrap:anywhere]">{item.definitionLocationText}</code>
          </span>
        )}
      </p>

      {unresolved ? (
        <p className="text-xs text-fuchsia-700">
          위치를 확인하지 못해 적용이 건너뛰어질 수 있어요 — '{SCOPE_LABELS.instance}' 범위로 다시
          보내는 것을 권장합니다.
        </p>
      ) : null}

      {outsideProjectRoot ? (
        <p className="text-xs text-rose-700" data-warning="path-outside-project-root" role="status">
          {UI_TERMS.projectFolder} 밖 파일 — 에이전트에 전달되지 않습니다({UI_TERMS.undo}로 바로
          정리하거나 10분 후 자동 정리됩니다)
        </p>
      ) : null}

      {rootUnresolved ? (
        <p className="text-xs text-rose-700" data-warning="project-root-unresolved" role="status">
          이 항목의 {UI_TERMS.projectFolder}를 확정하지 못했습니다. 폴더에 git init 또는
          package.json(또는 pnpm-workspace.yaml)을 두면 프로젝트로 찾을 수 있습니다.
        </p>
      ) : null}

      {rootUnresolved ? (
        <div
          className="space-y-1.5 rounded border border-slate-200 bg-slate-50 p-2 text-xs"
          data-root-controls="project-root"
          aria-busy={rootCandidatesLoading || undefined}
        >
          {activeRootBinding === undefined ? null : (
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="min-w-0 [overflow-wrap:anywhere]"
                data-project-root-binding={activeRootBinding.projectRoot}
              >
                고정 경로: <code>{activeRootBinding.projectRoot}</code>
              </span>
              <Button
                variant="secondary"
                size="xs"
                data-action="release-project-root"
                onClick={() => onReleaseRoot?.(item.origin)}
              >
                고정 해제
              </Button>
            </div>
          )}

          {rootCandidatesLoading ? (
            <p className="cp-live text-slate-600">후보 경로를 찾는 중…</p>
          ) : null}

          {rootNotice === undefined ? null : (
            <div className="space-y-1.5">
              <p className="text-rose-700" role={announceRootNotice ? 'alert' : undefined}>
                {rootNotice}
              </p>
              <Button
                variant="secondary"
                size="xs"
                data-action="load-root-candidates"
                onClick={() => onLoadRootCandidates?.(item.origin)}
              >
                후보 다시 찾기
              </Button>
            </div>
          )}

          {rootCandidates !== undefined && rootCandidates.length > 0 ? (
            <ul className="space-y-1.5">
              {rootCandidates.map((candidate) => (
                <li
                  key={candidate.projectRoot}
                  className="flex flex-wrap items-center justify-between gap-1.5"
                  data-project-root-candidate={candidate.projectRoot}
                >
                  <span className="min-w-0">
                    <code className="[overflow-wrap:anywhere]">{candidate.projectRoot}</code>
                    {candidate.hint === undefined ? null : (
                      <span className="ml-1 text-slate-500">({candidate.hint})</span>
                    )}
                  </span>
                  <Button
                    variant="primary"
                    size="xs"
                    data-action="bind-root-candidate"
                    onClick={() => onBindRoot?.(item.origin, candidate.projectRoot)}
                  >
                    이 폴더로 고정
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}

          {rootCandidates !== undefined &&
          rootCandidates.length === 0 &&
          !rootCandidatesLoading &&
          rootNotice === undefined ? (
            <div className="space-y-1.5">
              <p className="text-slate-500">
                자동으로 찾은 후보가 없습니다. 직접 경로를 입력하세요.
              </p>
              <Button
                variant="secondary"
                size="xs"
                data-action="load-root-candidates"
                onClick={() => onLoadRootCandidates?.(item.origin)}
              >
                후보 다시 찾기
              </Button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5">
            <Input
              aria-label={`${UI_TERMS.projectFolder} 직접 입력`}
              size="xs"
              mono
              value={rootPathInput}
              onChange={(event) => setRootPathInput(event.target.value)}
              placeholder="/path/to/project"
            />
            <Button
              variant="secondary"
              size="xs"
              data-action="bind-root-path"
              disabled={rootPathInput.trim().length === 0}
              onClick={() => onBindRoot?.(item.origin, rootPathInput.trim())}
            >
              경로로 고정
            </Button>
          </div>
        </div>
      ) : null}

      {item.kind === 'dom_move' || item.kind === 'text_change' ? null : (
        <div className="flex items-center gap-2.5">
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input
              type="checkbox"
              aria-label={`${UI_TERMS.preview}: ${summaryOf(item)}`}
              checked={item.previewEnabled}
              disabled={terminal}
              onChange={(event) => onTogglePreview(item.changeId, event.target.checked)}
            />
            <span>{UI_TERMS.preview}</span>
          </label>
        </div>
      )}

      <InstanceImpactBadge
        instanceCount={item.instanceCount}
        instanceCountTruncated={item.instanceCountTruncated ?? false}
        confirmed={item.instanceConfirmed}
        onConfirmChange={(confirmed) => {
          if (confirmed) {
            onConfirmInstance(item.changeId);
          }
        }}
      />

      {item.unknownAfterSync ? (
        <div className="flex items-center gap-2.5">
          <Button variant="primary" size="xs" onClick={() => onResendUnknown(item)}>
            재전송
          </Button>
          <Button
            variant="secondary"
            size="xs"
            disabled={domMoveLocked}
            onClick={() => onRemove(item)}
          >
            삭제
          </Button>
        </div>
      ) : null}

      {rowBlockReason === null ? null : (
        <p id={blockReasonId} className="text-xs text-slate-500" data-send-block="true">
          전송 불가: {rowBlockReason}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-1.5">
        {isDraft && onSendSingle !== undefined ? (
          <Button
            variant="primary"
            size="xs"
            data-action="send-single"
            aria-label={`${UI_TERMS.sendSingle}: ${summaryText}`}
            aria-describedby={singleSendBlockReason !== null ? blockReasonId : undefined}
            title={singleSendBlockReason ?? undefined}
            disabled={singleSendDisabled}
            onClick={() => onSendSingle(item.changeId)}
          >
            {UI_TERMS.sendSingle}
          </Button>
        ) : null}
        {terminal ? (
          <Button
            variant="secondary"
            size="xs"
            disabled={domMoveLocked}
            onClick={() => onRemove(item)}
          >
            닫기
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="xs"
            disabled={claimed || domMoveLocked}
            title={claimed ? '에이전트 반영 중' : domMoveLocked ? '전송 중' : undefined}
            onClick={() => onUndo(item)}
          >
            {UI_TERMS.undo}
          </Button>
        )}
        {claimed ? <span className="text-xs text-amber-700">에이전트 반영 중</span> : null}
        {claimed ? (
          confirmingRelease ? (
            <span className="flex items-center gap-1.5">
              <Button
                variant="danger"
                size="xs"
                onClick={() => {
                  setConfirmingRelease(false);
                  onForceRelease(item);
                }}
              >
                해제 확인
              </Button>
              <Button variant="secondary" size="xs" onClick={() => setConfirmingRelease(false)}>
                취소
              </Button>
            </span>
          ) : (
            <Button
              variant="subtle"
              size="xs"
              disabled={forceReleaseLocked}
              title={forceReleaseLocked ? '코딩 에이전트 실행 중 — [취소]를 사용하세요' : undefined}
              onClick={() => setConfirmingRelease(true)}
            >
              강제 해제
            </Button>
          )
        ) : null}
      </div>
    </Panel>
  );
}
