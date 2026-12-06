import type { ChangeScope } from '@csspicker/shared';

// FR-03·D-13 — scope 3종 선택과 수정 위치 안내. 기본값은 instance(B-03 확정).
// slot 은 slotSelector 가 비어 있으면 비활성. instanceCount >= 2 면 호출부 전체 영향·note 안내를 표시한다.

export type ScopeSelectorProps = {
  readonly value: ChangeScope;
  readonly onChange: (scope: ChangeScope) => void;
  readonly slotSelector: string;
  readonly instanceCount: number | null;
  readonly instanceCountTruncated?: boolean;
  /** E-15 — React Fiber 미탐지 시 컴포넌트/슬롯 편집을 비활성화한다(instance·Raw CSS 만 허용). */
  readonly fiberMissing?: boolean;
};

type OptionView = {
  readonly scope: ChangeScope;
  readonly label: string;
  readonly place: string;
  readonly description: string;
  readonly disabled: boolean;
};

export function ScopeSelector({
  value,
  onChange,
  slotSelector,
  instanceCount,
  instanceCountTruncated = false,
  fiberMissing = false,
}: ScopeSelectorProps) {
  const slotAvailable = slotSelector.trim().length > 0;
  const affected = instanceCount !== null && instanceCount >= 2;
  const fiberMissingReason = 'React Fiber를 찾지 못해 컴포넌트 편집을 사용할 수 없습니다';

  const options: readonly OptionView[] = [
    {
      scope: 'instance',
      label: 'instance',
      place: 'JSX 호출부',
      description: fiberMissing
        ? 'React Fiber가 없어 instance JSX 위치도 확인할 수 없습니다 — Raw CSS만 사용할 수 있습니다.'
        : '이 호출부(reactTarget.location)의 JSX 위치를 수정합니다.',
      disabled: false,
    },
    {
      scope: 'component',
      label: 'component',
      place: '컴포넌트 정의 파일',
      description: fiberMissing
        ? fiberMissingReason
        : '정의 파일을 수정해 이 컴포넌트의 모든 사용처에 반영됩니다.',
      disabled: fiberMissing,
    },
    {
      scope: 'slot',
      label: 'slot',
      place: 'slotSelector 내부 대상',
      description: fiberMissing
        ? fiberMissingReason
        : slotAvailable
          ? `정의 파일 내부 대상(${slotSelector})을 수정합니다.`
          : '선택한 요소에 내부 슬롯 셀렉터가 없어 사용할 수 없습니다.',
      disabled: fiberMissing || !slotAvailable,
    },
  ];

  return (
    <fieldset className="min-w-0 space-y-2 rounded border border-slate-200 p-2 text-xs">
      <legend className="px-1 text-[11px] font-semibold text-slate-600">적용 범위</legend>
      {options.map((option) => (
        <label
          key={option.scope}
          className={`flex gap-2 rounded p-1 ${option.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-slate-50'}`}
          data-scope-option={option.scope}
          title={option.disabled ? option.description : undefined}
        >
          <input
            type="radio"
            name="csspicker-scope"
            value={option.scope}
            checked={value === option.scope}
            disabled={option.disabled}
            onChange={() => onChange(option.scope)}
            title={option.disabled ? option.description : undefined}
            className="mt-0.5"
          />
          <span className="min-w-0">
            <span className="font-medium text-slate-700">
              {option.label}
              <span className="ml-1 font-normal text-slate-400">· {option.place}</span>
            </span>
            <span className="block text-slate-500 [overflow-wrap:anywhere]">
              {option.description}
            </span>
          </span>
        </label>
      ))}
      {affected ? (
        <div className="rounded bg-amber-50 p-2 text-amber-800" data-instance-impact="true">
          <p className="font-medium">
            영향 인스턴스: {instanceCount}
            {instanceCountTruncated ? '개 이상' : '개'}
          </p>
          <p>
            이 호출부의 모든 반복 인스턴스({instanceCount}
            {instanceCountTruncated ? '개 이상' : '개'})에 반영됩니다 — 특정 행만 바꾸려면
            메모(note)에 의도를 적어 주세요.
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}
