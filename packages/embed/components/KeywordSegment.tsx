import { ToggleButton } from './ui';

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
      className="flex flex-wrap items-center gap-1.5"
    >
      {options.map((option) => (
        <ToggleButton
          key={option}
          pressed={option === selected}
          tone="slate-outline"
          size="xs"
          onClick={() => onSelect(option)}
        >
          {option}
        </ToggleButton>
      ))}
    </div>
  );
}
