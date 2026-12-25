import { validateRawCss } from '../lib/diff/raw-css';
import { UI_TERMS } from '../lib/ui-terms';
import { Textarea } from './ui';

// FR-04·E-08 — Raw CSS 입력. JSX 전략 여부와 무관하게 입력을 허용하고,
// 규칙 탈출 구문(`{`·`}`·`<`·미종결 주석/문자열)만 인라인 오류로 거부한다.

const CONTEXT_HINT = "특정 상태에만 적용하려면 위의 '요소 상태'에서 고르세요";

export type RawCssInputProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
};

export function RawCssInput({ value, onChange }: RawCssInputProps) {
  const validation = value.trim().length === 0 ? null : validateRawCss(value);

  return (
    <div className="space-y-1.5">
      <label className="block text-[13px] font-semibold text-slate-700" htmlFor="raw-css">
        {UI_TERMS.rawCss}
      </label>
      <Textarea
        id="raw-css"
        aria-label={UI_TERMS.rawCss}
        value={value}
        rows={3}
        mono
        onChange={(event) => onChange(event.target.value)}
        placeholder="letter-spacing: 0.02em;"
      />
      <p className="text-xs text-slate-500">{CONTEXT_HINT}</p>
      {validation !== null && !validation.ok ? (
        <p role="alert" className="text-xs text-rose-700" data-raw-css-error={validation.issue}>
          {validation.message}
        </p>
      ) : null}
    </div>
  );
}
