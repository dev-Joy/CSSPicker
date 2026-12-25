import type { ChangeEvent } from 'react';
import { parseNumeric } from '../lib/diff/units';

// INT-20261209-152451 — 숫자 슬라이더 공통 부품(range input).
// 표시·클램프·문자열 포맷은 호출부 책임이고, 여기서는 숫자 파싱 성공 시에만 콜백한다.

export type RangeInputProps = {
  readonly ariaLabel: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly disabled?: boolean;
  readonly onChange: (value: number) => void;
  readonly className: string;
  readonly ariaDescribedBy?: string;
};

export function RangeInput({
  ariaLabel,
  min,
  max,
  step,
  value,
  disabled,
  onChange,
  className,
  ariaDescribedBy,
}: RangeInputProps) {
  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const parsed = parseNumeric(event.currentTarget.value);
    if (parsed === null) {
      return; // 비수치·빈 값은 직전 유효값 유지
    }
    onChange(parsed);
  };

  return (
    <input
      type="range"
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={handleChange}
      className={className}
    />
  );
}
