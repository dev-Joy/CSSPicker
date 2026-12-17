import type { ChangeStatus } from '@csspicker/shared';
import { Badge, type BadgeTone } from './ui';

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

const STATUS_TONE: Readonly<Record<ChangeStatus, BadgeTone>> = {
  draft: 'neutral',
  pending: 'sky',
  claimed: 'warning',
  applied: 'success',
  skipped: 'danger',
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
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px]">
      <Badge tone={STATUS_TONE[status]} size="sm" className="font-medium">
        {STATUS_LABEL[status]}
      </Badge>
      {status === 'skipped' && skipReason !== undefined ? (
        <Badge tone="danger-soft" data-skip-reason="true">
          적용 안 됨: {skipReason}
        </Badge>
      ) : null}
      {definitionLocationUnresolved ? (
        <Badge tone="accent" data-badge="definition-location-unresolved">
          정의 위치 미확정
        </Badge>
      ) : null}
      {protectedArea ? (
        <Badge tone="danger" data-badge="protected-area">
          보호 영역
        </Badge>
      ) : null}
      {unknownAfterSync ? (
        <Badge tone="caution" data-badge="unknown-after-sync">
          동기화 불확실
        </Badge>
      ) : null}
      {detachedTarget ? (
        <Badge tone="muted" data-badge="detached-target">
          타깃 분리됨
        </Badge>
      ) : null}
      {projectRootUnresolved ? (
        <Badge tone="danger" data-badge="project-root-unresolved">
          루트 미확정
        </Badge>
      ) : null}
    </span>
  );
}
