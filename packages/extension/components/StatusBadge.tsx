import type { ChangeStatus } from '@csspicker/shared';

// FR-07·§6.6 — 큐 상태 라벨과 실패/경고 배지. skipReason 은 가공 없이 원문을 표시한다.

export type StatusBadgeProps = {
  readonly status: ChangeStatus;
  readonly skipReason?: string;
  readonly definitionLocationUnresolved?: boolean;
  readonly protectedArea?: boolean;
  readonly unknownAfterSync?: boolean;
  readonly detachedTarget?: boolean;
  readonly projectRootUnresolved?: boolean;
};

const STATUS_LABEL: Readonly<Record<ChangeStatus, string>> = {
  draft: '초안',
  pending: '대기',
  claimed: '반영 중',
  applied: '반영 완료',
  skipped: '건너뜀',
};

const STATUS_TONE: Readonly<Record<ChangeStatus, string>> = {
  draft: 'bg-slate-100 text-slate-600',
  pending: 'bg-sky-100 text-sky-700',
  claimed: 'bg-amber-100 text-amber-800',
  applied: 'bg-emerald-100 text-emerald-700',
  skipped: 'bg-rose-100 text-rose-700',
};

export function StatusBadge({
  status,
  skipReason,
  definitionLocationUnresolved = false,
  protectedArea = false,
  unknownAfterSync = false,
  detachedTarget = false,
  projectRootUnresolved = false,
}: StatusBadgeProps) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-[10px]">
      <span className={`rounded px-1.5 py-0.5 font-medium ${STATUS_TONE[status]}`}>
        {STATUS_LABEL[status]}
      </span>
      {status === 'skipped' && skipReason !== undefined ? (
        <span className="rounded bg-rose-50 px-1 text-rose-700" data-skip-reason="true">
          적용 안 됨: {skipReason}
        </span>
      ) : null}
      {definitionLocationUnresolved ? (
        <span
          className="rounded bg-fuchsia-100 px-1 text-fuchsia-700"
          data-badge="definition-location-unresolved"
        >
          정의 위치 미확정
        </span>
      ) : null}
      {protectedArea ? (
        <span className="rounded bg-rose-100 px-1 text-rose-700" data-badge="protected-area">
          보호 영역
        </span>
      ) : null}
      {unknownAfterSync ? (
        <span
          className="rounded bg-orange-100 px-1 text-orange-700"
          data-badge="unknown-after-sync"
        >
          동기화 불확실
        </span>
      ) : null}
      {detachedTarget ? (
        <span className="rounded bg-slate-200 px-1 text-slate-600" data-badge="detached-target">
          타깃 분리됨
        </span>
      ) : null}
      {projectRootUnresolved ? (
        <span
          className="rounded bg-rose-100 px-1 text-rose-700"
          data-badge="project-root-unresolved"
        >
          루트 미확정
        </span>
      ) : null}
    </span>
  );
}
