import { readFollowUp } from './follow-up';
import type { Variables } from './parse-style-request';

// INT-20261225-011034 — 해석 실패 기록에 남겨도 되는 문장만 고른다.

/** 따옴표 안은 화면 문구일 수 있어 문장 전체를 저장하지 않는다. */
const QUOTE_PATTERN = /["'`“”„‘’‚«»「」『』＂＇]/;

/** 기록할 문장. 남기면 안 되면 null. 앞 요청을 이어받는 말은 빼고 뒤에 이어진 요청만 남긴다. */
export const loggableTextOf = (value: string, cssVariables?: Variables): string | null => {
  const request = readFollowUp(value, cssVariables);
  const text = request === null ? value : 'rest' in request ? request.rest : '';
  return text === '' || QUOTE_PATTERN.test(value) ? null : text;
};
