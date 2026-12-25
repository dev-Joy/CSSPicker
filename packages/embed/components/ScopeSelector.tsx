import type { ChangeScope } from '@csspicker/shared';
import { SCOPE_LABELS } from './scope-labels';
import { Banner, Panel } from './ui';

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
  const fiberMissingReason =
    '이 화면에서는 컴포넌트 정보를 찾을 수 없어 직접 CSS 입력만 사용할 수 있어요';

  const options: readonly OptionView[] = [
    {
      scope: 'instance',
      label: SCOPE_LABELS.instance,
      place: '현재 선택한 자리',
      description: fiberMissing
        ? '컴포넌트 정보를 찾을 수 없어 이 자리만 따로 수정할 수 없어요 — 직접 CSS 입력만 사용할 수 있어요.'
        : '지금 선택한 이 자리의 스타일만 바꿉니다.',
      disabled: false,
    },
    {
      scope: 'component',
      label: SCOPE_LABELS.component,
      place: '원본 컴포넌트',
      description: fiberMissing
        ? fiberMissingReason
        : '원본 컴포넌트를 수정해 화면의 같은 요소 전체에 반영됩니다.',
      disabled: fiberMissing,
    },
    {
      scope: 'slot',
      label: SCOPE_LABELS.slot,
      place: '내부 요소',
      description: fiberMissing
        ? fiberMissingReason
        : slotAvailable
          ? `원본 컴포넌트 안쪽의 특정 영역(${slotSelector})만 수정합니다.`
          : '선택한 요소에는 따로 지정할 안쪽 영역이 없어 사용할 수 없어요.',
      disabled: fiberMissing || !slotAvailable,
    },
  ];

  return (
    <Panel as="fieldset" className="min-w-0 space-y-2.5 text-[13px]">
      <legend className="px-1.5 text-[15px] font-semibold text-slate-800">
        어디까지 바꿀까요?
      </legend>
      {options.map((option) => (
        <label
          key={option.scope}
          className={`flex gap-2.5 rounded p-1.5 ${option.disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50'}`}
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
            <span
              className={`font-medium ${option.disabled ? 'text-slate-500' : 'text-slate-700'}`}
            >
              {option.label}
              <span className="ml-1 font-normal text-slate-500">· {option.place}</span>
            </span>
            <span
              className={`block [overflow-wrap:anywhere] ${option.disabled ? 'text-amber-700' : 'text-slate-500'}`}
            >
              {option.description}
            </span>
          </span>
        </label>
      ))}
      {affected ? (
        <Banner tone="warning" bordered={false} data-instance-impact="true">
          <p className="font-medium">
            함께 바뀌는 요소: {instanceCount}
            {instanceCountTruncated ? '개 이상' : '개'}
          </p>
          <p>
            같은 자리에서 반복 표시되는 {instanceCount}
            {instanceCountTruncated ? '개 이상' : '개'} 요소에 모두 반영됩니다 — 특정 항목만
            바꾸려면 메모에 의도를 적어 주세요.
          </p>
        </Banner>
      ) : null}
    </Panel>
  );
}
