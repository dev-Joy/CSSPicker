// FR-5·FR-8 — 키워드 선언 인라인 세그먼트 컨트롤(선택지 버튼 그룹).

export type KeywordSegmentProps = {
  readonly property: string;
  readonly options: readonly string[];
  readonly value: string;
  readonly onSelect: (keyword: string) => void;
};

export function KeywordSegment({ property, options, value, onSelect }: KeywordSegmentProps) {
  const selected = value.trim();

  return (
    <div
      role="group"
      aria-label={`${property} 선택지`}
      className="flex flex-wrap items-center gap-1"
    >
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === selected}
          onClick={() => onSelect(option)}
          className={
            option === selected
              ? 'bg-slate-900 text-white'
              : 'border border-slate-300 bg-white text-slate-700'
          }
        >
          {option}
        </button>
      ))}
    </div>
  );
}
