import type { CssValueUnit } from '@csspicker/shared';

// FR-04·E-12 — 수치형 속성 단위 선택기(px / rem / % / auto).

const UNIT_OPTIONS: readonly CssValueUnit[] = ['px', 'rem', '%', 'auto'];

export type UnitSelectProps = {
  readonly value: CssValueUnit;
  readonly onChange: (unit: CssValueUnit) => void;
  readonly label?: string;
};

export function UnitSelect({ value, onChange, label = '단위' }: UnitSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => {
        const next = event.target.value;
        if (next === 'px' || next === 'rem' || next === '%' || next === 'auto') {
          onChange(next);
        }
      }}
      className="rounded border border-slate-300 bg-white px-1 py-0.5 text-xs"
    >
      {UNIT_OPTIONS.map((unit) => (
        <option key={unit} value={unit}>
          {unit}
        </option>
      ))}
    </select>
  );
}
