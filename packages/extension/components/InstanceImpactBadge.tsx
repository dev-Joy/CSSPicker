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
    <div className="space-y-1 rounded bg-amber-50 p-2 text-[11px] text-amber-800">
      <p className="font-medium" data-instance-badge="true">
        영향 인스턴스: {instanceCount}
        {suffix}
      </p>
      <label className="flex items-start gap-1.5">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => onConfirmChange(event.target.checked)}
          className="mt-0.5"
        />
        <span>
          영향 인스턴스 {instanceCount}
          {suffix}에 반영될 수 있음을 확인
        </span>
      </label>
    </div>
  );
}
