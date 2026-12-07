// FR-04 — 자연어 메모(note). 예: "모바일에서만 세로 배치".
// 메모는 순수 데이터(지시 아님) — 단독 전송 불가(E-09), EditPanel 이 전송 버튼을 비활성화한다.
// 자연어 스타일 지시는 StyleRequestInput(styleRequest)으로 입력한다(INT-20261206-005538).
// INT-20261206-185956 — 보조 톤 "참고 메모" 라벨과 지시 비해석 안내를 상시 표시한다.

export type NoteInputProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
};

export function NoteInput({ value, onChange }: NoteInputProps) {
  return (
    <div className="space-y-1">
      <label className="block text-[11px] font-normal text-slate-500" htmlFor="edit-note">
        참고 메모
      </label>
      <p className="text-[10px] text-slate-500" data-note-hint="true">
        참고 메모 — 지시로 해석되지 않아요
      </p>
      <textarea
        id="edit-note"
        aria-label="메모"
        value={value}
        rows={2}
        onChange={(event) => onChange(event.target.value)}
        placeholder="예: 디자인 시안 v2 기준"
        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
      />
    </div>
  );
}
