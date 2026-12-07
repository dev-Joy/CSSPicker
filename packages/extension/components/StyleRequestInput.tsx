import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';

// INT-20261206-005538 FR — 자연어 스타일 변경 요청(styleRequest). 예: "배경색을 토마토색으로".
// 메모(note)와 달리 단독 전송이 가능하며, 에이전트는 선택 요소의 스타일 변경으로만 해석한다(D-04·D-06).

export type StyleRequestInputProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
};

export function StyleRequestInput({ value, onChange }: StyleRequestInputProps) {
  return (
    <div className="space-y-1">
      <label
        className="block text-[11px] font-semibold text-slate-600"
        htmlFor="edit-style-request"
      >
        스타일 변경 요청(자연어)
      </label>
      <textarea
        id="edit-style-request"
        aria-label="스타일 변경 요청"
        value={value}
        rows={2}
        maxLength={STYLE_REQUEST_MAX_LENGTH}
        onChange={(event) => onChange(event.target.value)}
        placeholder="예: 배경색을 토마토색으로"
        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
      />
      <div className="flex items-center justify-between">
        <p className="text-[11px] text-slate-500">선택한 요소의 스타일 변경만 요청할 수 있어요</p>
        <span className="text-[11px] text-slate-500" data-style-request-count="true">
          {value.length}/{STYLE_REQUEST_MAX_LENGTH}
        </span>
      </div>
    </div>
  );
}
