// INT-20261225-011034 — 해석 실패 기록에 남겨도 되는 문장만 고른다.

/** 따옴표 안은 화면 문구일 수 있어 문장 전체를 저장하지 않는다. */
const QUOTE_PATTERN = /["'`“”„‘’‚«»「」『』＂＇]/;

/** 기록할 문장. 남기면 안 되면 null. */
export const loggableTextOf = (value: string): string | null =>
  QUOTE_PATTERN.test(value) ? null : value;
