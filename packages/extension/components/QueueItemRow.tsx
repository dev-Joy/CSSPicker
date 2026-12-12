import { useState } from 'react';
import { formatSourceLocation, isTerminal, normalizeStyleRequest } from '@csspicker/shared';
import type { EditItem } from '../lib/edit-store/types';
import { InstanceImpactBadge } from './InstanceImpactBadge';
import { SCOPE_LABELS } from './scope-labels';
import { StatusBadge } from './StatusBadge';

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
};

/** 스타일 요청 단독 항목 요약의 최대 표시 길이(초과 시 말줄임). */
const STYLE_REQUEST_SUMMARY_MAX = 40;

const summaryOf = (item: EditItem): string => {
  if (item.changes.length === 0) {
    if (item.rawCss !== undefined && item.rawCss.trim().length > 0) {
      return 'Raw CSS';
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
  const parts = item.changes.slice(0, 2).map((change) => `${change.property}: ${change.after}`);
  const rest = item.changes.length - parts.length;
  return rest > 0 ? `${parts.join(', ')} 외 ${rest}` : parts.join(', ');
};

export function QueueItemRow({
  item,
  onTogglePreview,
  onConfirmInstance,
  onUndo,
  onRemove,
  onForceRelease,
  onResendUnknown,
}: QueueItemRowProps) {
  const [confirmingRelease, setConfirmingRelease] = useState(false);
  const claimed = item.status === 'claimed';
  const terminal = isTerminal(item.status);
  const unresolved =
    item.warnings?.some((warning) => warning.code === 'definition-location-unresolved') ?? false;
  const protectedArea =
    item.warnings?.some((warning) => warning.code === 'protected-area') ?? false;
  const outsideProjectRoot = item.verification?.reason === 'path-outside-project-root';
  const rootUnresolved = item.verification?.rootResolutionSource === 'unresolved';

  return (
    <li
      className="space-y-1 rounded border border-slate-200 p-2 text-xs"
      data-change-id={item.changeId}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="truncate font-mono text-[11px] text-slate-700">
            {formatSourceLocation(item.reactTarget.location)}
          </p>
          <p className="truncate text-[11px] text-slate-500">{summaryOf(item)}</p>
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

      <p className="text-[11px] text-slate-500">
        범위: {SCOPE_LABELS[item.reactTarget.scope]}
        {item.definitionLocationText === undefined ? null : (
          <span className="ml-1 text-slate-600">
            · 정의 위치:{' '}
            <code className="[overflow-wrap:anywhere]">{item.definitionLocationText}</code>
          </span>
        )}
      </p>

      {unresolved ? (
        <p className="text-[11px] text-fuchsia-700">
          위치를 확인하지 못해 적용이 건너뛰어질 수 있어요 — '{SCOPE_LABELS.instance}' 범위로 다시
          보내는 것을 권장합니다.
        </p>
      ) : null}

      {outsideProjectRoot ? (
        <p
          className="text-[11px] text-rose-700"
          data-warning="path-outside-project-root"
          role="status"
        >
          루트 밖 경로 — MCP 전달 차단됨(Undo로 즉시 정리하거나 10분 후 자동 정리됩니다)
        </p>
      ) : null}

      {rootUnresolved ? (
        <p
          className="text-[11px] text-rose-700"
          data-warning="project-root-unresolved"
          role="status"
        >
          이 항목의 프로젝트 루트를 확정하지 못했습니다. 폴더에 git init 또는 package.json(또는
          pnpm-workspace.yaml)을 두면 워크스페이스 조회에 포함됩니다.
        </p>
      ) : null}

      <div className="flex items-center gap-2">
        <label className="flex items-center gap-1 text-[11px] text-slate-600">
          <input
            type="checkbox"
            aria-label={`${item.changeId} 프리뷰`}
            checked={item.previewEnabled}
            disabled={terminal}
            onChange={(event) => onTogglePreview(item.changeId, event.target.checked)}
          />
          <span>프리뷰</span>
        </label>
      </div>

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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onResendUnknown(item)}
            className="rounded bg-slate-900 px-1.5 py-0.5 text-[11px] text-white"
          >
            재전송
          </button>
          <button
            type="button"
            onClick={() => onRemove(item)}
            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700"
          >
            삭제
          </button>
        </div>
      ) : null}

      <div className="flex items-center gap-2 border-t border-slate-100 pt-1">
        {terminal ? (
          <button
            type="button"
            onClick={() => onRemove(item)}
            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700"
          >
            닫기
          </button>
        ) : (
          <button
            type="button"
            disabled={claimed}
            title={claimed ? '에이전트 반영 중' : undefined}
            onClick={() => onUndo(item)}
            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Undo
          </button>
        )}
        {claimed ? <span className="text-[11px] text-amber-700">에이전트 반영 중</span> : null}
        {claimed ? (
          confirmingRelease ? (
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setConfirmingRelease(false);
                  onForceRelease(item);
                }}
                className="rounded bg-rose-600 px-1.5 py-0.5 text-[11px] text-white"
              >
                해제 확인
              </button>
              <button
                type="button"
                onClick={() => setConfirmingRelease(false)}
                className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700"
              >
                취소
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmingRelease(true)}
              className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-800"
            >
              강제 해제
            </button>
          )
        ) : null}
      </div>
    </li>
  );
}
