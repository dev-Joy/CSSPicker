import { validateRawCss } from '../lib/diff/raw-css';

// FR-04·E-08 — Raw CSS 입력. JSX 전략 여부와 무관하게 입력을 허용하고,
// 규칙 탈출 구문(`{`·`}`·`<`·미종결 주석/문자열)만 인라인 오류로 거부한다.

const CONTEXT_HINT = '조건부 스타일은 pseudoState·viewportWidth·colorScheme 컨텍스트로 지정하세요';

export type RawCssInputProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
};

export function RawCssInput({ value, onChange }: RawCssInputProps) {
  const validation = value.trim().length === 0 ? null : validateRawCss(value);

  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-semibold text-slate-600" htmlFor="raw-css">
        Raw CSS
      </label>
      <textarea
        id="raw-css"
        aria-label="Raw CSS"
        value={value}
        rows={3}
        onChange={(event) => onChange(event.target.value)}
        placeholder="letter-spacing: 0.02em;"
        className="w-full rounded border border-slate-300 px-2 py-1 font-mono text-xs"
      />
      <p className="text-[11px] text-slate-500">{CONTEXT_HINT}</p>
      {validation !== null && !validation.ok ? (
        <p role="alert" className="text-[11px] text-rose-700" data-raw-css-error={validation.issue}>
          {validation.message}
        </p>
      ) : null}
    </div>
  );
}
