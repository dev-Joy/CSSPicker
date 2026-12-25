import type { ChangeEvent } from 'react';
import { parseNumeric } from '../lib/diff/units';
import { RangeInput } from './RangeInput';
import { Badge, Input } from './ui';

// INT-20261209-152451 — FR-2 수치형 컨트롤(숫자 입력 + 슬라이더).
// 클램프·반올림은 Playground 전용 규칙이라 이 컴포넌트에 유지한다(슬라이더 마크업만 공통화).

export type PlaygroundNumberFieldProps = {
  readonly label: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly unit?: string;
  /** FR-4 — 계산값 미수집으로 카탈로그 기본값을 쓰는 경우 "기본값" 배지를 표시한다. */
  readonly fallback?: boolean;
  /** 도출 불가(%·rem·파싱 실패) 컨트롤은 표시만 하고 조작을 막는다. */
  readonly disabled?: boolean;
  readonly onChange: (value: number) => void;
  /** 비활성 사유 문단의 id. */
  readonly describedBy?: string;
};

export function PlaygroundNumberField({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  fallback = false,
  disabled,
  onChange,
  describedBy,
}: PlaygroundNumberFieldProps) {
  const applyNumber = (parsed: number): void => {
    onChange(Math.min(max, Math.max(min, Math.round(parsed))));
  };

  const commit = (raw: string): void => {
    const parsed = parseNumeric(raw);
    if (parsed === null) {
      return; // 비숫자·빈 값은 직전 유효값 유지(spec §7)
    }
    applyNumber(parsed);
  };

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-2.5 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span>{label}</span>
          <Input
            type="number"
            size="xs"
            aria-label={label}
            aria-describedby={describedBy}
            min={min}
            max={max}
            step={step}
            value={value}
            disabled={disabled}
            onChange={(event: ChangeEvent<HTMLInputElement>) => commit(event.currentTarget.value)}
            className="w-16"
          />
          {unit === undefined ? null : <span className="text-slate-500">{unit}</span>}
          {fallback ? (
            <Badge tone="muted" data-fallback-key="">
              기본값
            </Badge>
          ) : null}
        </span>
      </div>
      <RangeInput
        ariaLabel={`${label} 슬라이더`}
        ariaDescribedBy={describedBy}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={applyNumber}
        className="w-full disabled:opacity-40"
      />
    </div>
  );
}
