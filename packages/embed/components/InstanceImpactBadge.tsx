import { Banner } from './ui';

// FR-05·E-13 — 영향 인스턴스 경고 배지와 전송 전 1회 확인 체크.
// instanceCount null/1 이하면 아무것도 렌더하지 않는다(확인 체크 불요).

export type InstanceImpactBadgeProps = {
  readonly instanceCount: number | null;
  readonly instanceCountTruncated?: boolean;
  readonly confirmed: boolean;
  readonly onConfirmChange: (confirmed: boolean) => void;
};

export function InstanceImpactBadge({
  instanceCount,
  instanceCountTruncated = false,
  confirmed,
  onConfirmChange,
}: InstanceImpactBadgeProps) {
  if (instanceCount === null || instanceCount < 2) {
    return null;
  }
  const suffix = instanceCountTruncated ? '개 이상' : '개';

  return (
    <Banner tone="warning" bordered={false} className="space-y-1.5">
      <p className="font-medium" data-instance-badge="true">
        함께 바뀌는 요소: {instanceCount}
        {suffix}
      </p>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => onConfirmChange(event.target.checked)}
          className="mt-0.5"
        />
        <span>
          같은 요소 {instanceCount}
          {suffix}에 함께 반영될 수 있음을 확인했어요
        </span>
      </label>
    </Banner>
  );
}
