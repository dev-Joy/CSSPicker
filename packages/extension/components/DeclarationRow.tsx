import type { CssValueUnit } from '@csspicker/shared';
import { keywordOptionsOf } from '../lib/diff/keyword-options';
import { parseNumeric } from '../lib/diff/units';
import { KeywordSegment } from './KeywordSegment';
import { UnitSelect } from './UnitSelect';
import { ValueSlider } from './ValueSlider';

// FR-04·FR-05 — 속성 한 행: 현재 authored/computed 값, after 입력, 단위 선택.
// 미수정 값은 changes 에서 제외되므로 그 사실을 행 단위로 표시한다.

export type DeclarationRowProps = {
  readonly property: string;
  readonly before: string | null;
  readonly beforeComputed: string;
  readonly after: string;
  readonly unit: CssValueUnit;
  readonly numeric: boolean;
  readonly modified: boolean;
  readonly matchedToken?: string;
  readonly onChange: (value: string) => void;
  readonly onUnitChange: (unit: CssValueUnit) => void;
};

export function DeclarationRow({
  property,
  before,
  beforeComputed,
  after,
  unit,
  numeric,
  modified,
  matchedToken,
  onChange,
  onUnitChange,
}: DeclarationRowProps) {
  const current = before === null ? `${beforeComputed} (computed)` : `${before} (authored)`;
  const controlValue = after.trim() === '' ? (before ?? beforeComputed) : after;
  const sliderValue = numeric ? parseNumeric(controlValue) : null;
  const keywordOptions = numeric ? null : keywordOptionsOf(property);

  return (
    <div className="space-y-1 rounded border border-slate-200 p-2" data-property={property}>
      <div className="flex items-center justify-between gap-2">
        <code className="text-xs font-medium text-slate-700">{property}</code>
        {modified ? (
          <span className="rounded bg-sky-100 px-1 text-[10px] text-sky-700">변경됨</span>
        ) : (
          <span
            className="rounded bg-slate-100 px-1 text-[10px] text-slate-500"
            data-unmodified="true"
          >
            미변경 · 전송 제외
          </span>
        )}
      </div>
      <p className="text-[11px] text-slate-500" title={beforeComputed}>
        현재: {current}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <input
          type="text"
          aria-label={`${property} 값`}
          value={after}
          placeholder={before ?? beforeComputed}
          onChange={(event) => onChange(event.target.value)}
          className="min-w-0 flex-1 rounded border border-slate-300 px-1.5 py-0.5 text-xs"
        />
        {numeric ? <UnitSelect value={unit} onChange={onUnitChange} /> : null}
        {numeric ? (
          <div className="w-full">
            <ValueSlider property={property} value={sliderValue} unit={unit} onChange={onChange} />
          </div>
        ) : null}
        {keywordOptions !== null ? (
          <div className="w-full">
            <KeywordSegment
              property={property}
              options={keywordOptions}
              value={controlValue}
              onSelect={onChange}
            />
          </div>
        ) : null}
      </div>
      {matchedToken === undefined ? null : (
        <p className="text-[11px] text-emerald-700">기존 토큰 유지 권장: {matchedToken}</p>
      )}
    </div>
  );
}
