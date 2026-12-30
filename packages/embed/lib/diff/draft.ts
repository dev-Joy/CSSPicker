import {
  PendingChangeDraftInputSchema,
  STYLE_REQUEST_MAX_LENGTH,
  isDomMovePendingChangeDraftInput,
  isTextChangePendingChangeDraftInput,
  normalizeStyleRequest,
} from '@csspicker/shared';
import type { PendingChangeDraftInput } from '@csspicker/shared';
import { UI_TERMS } from '../ui-terms';
import { parseRawDeclarations, validateRawCss } from './raw-css';

// FR-04·E-09 — 전송 전 refine 선검증. changes 0 + rawCss 없음 + styleRequest 없음(정제·trim 후 빈 값 포함 —
// 메모 단독)은 전송 불가(INT-20261206-005538). styleRequest 길이 상한 초과도 차단한다.
// E-08 말단 — rawCss 가 brace 없이 통과해도 파싱 선언이 0건(at-rule 단독)이면 프리뷰/전송 불가.
// 실패 시 issues 의 첫 항목은 화면에 보일 한국어 문구, 그 뒤는 스키마 원문이다(민감정보 없음).

export const NO_SENDABLE_DECLARATION_MESSAGE = `전송할 수 있는 CSS가 없습니다 — '속성: 값;' 형식으로 입력하세요. @로 시작하는 규칙만으로는 전송할 수 없습니다`;

export const EMPTY_DRAFT_MESSAGE = `속성 변경, ${UI_TERMS.rawCss}, 스타일 요청 중 하나를 입력하세요`;

export const STYLE_REQUEST_TOO_LONG_MESSAGE = `스타일 요청은 ${STYLE_REQUEST_MAX_LENGTH}자 이하여야 합니다 — 문장을 줄이세요`;

export const INVALID_DRAFT_MESSAGE =
  '전송할 수 없는 초안입니다 — 긴 메모나 CSS를 줄이세요. 그래도 같으면 되돌린 뒤 요소를 다시 선택하세요';

export type BuildDraftResult =
  | { readonly ok: true; readonly value: PendingChangeDraftInput }
  | { readonly ok: false; readonly issues: string[] };

export const buildDraft = (input: PendingChangeDraftInput): BuildDraftResult => {
  if (isDomMovePendingChangeDraftInput(input) || isTextChangePendingChangeDraftInput(input)) {
    const parsed = PendingChangeDraftInputSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        issues: [
          INVALID_DRAFT_MESSAGE,
          ...new Set(parsed.error.issues.map((issue) => issue.message)),
        ],
      };
    }
    return { ok: true, value: parsed.data };
  }

  const issues: string[] = [];

  const hasRawCss = typeof input.rawCss === 'string' && input.rawCss.trim().length > 0;
  const hasStyleRequest = normalizeStyleRequest(input.styleRequest) !== undefined;
  const parentChanges = input.parentChange?.changes ?? [];
  const changes = [...input.changes, ...parentChanges];
  if (changes.length === 0 && !hasRawCss && !hasStyleRequest) {
    issues.push(EMPTY_DRAFT_MESSAGE);
  }

  if (input.styleRequest !== undefined && input.styleRequest.length > STYLE_REQUEST_MAX_LENGTH) {
    issues.push(STYLE_REQUEST_TOO_LONG_MESSAGE);
  }

  if (hasRawCss) {
    const rawCss = input.rawCss ?? '';
    const validation = validateRawCss(rawCss);
    if (!validation.ok) {
      issues.push(validation.message);
    } else if (changes.length === 0 && parseRawDeclarations(rawCss).length === 0) {
      issues.push(NO_SENDABLE_DECLARATION_MESSAGE);
    }
  }

  // N-1 — after/property 도 프리뷰 규칙 탈출 구문을 포함하면 전송 단계에서 차단한다(방어).
  for (const change of changes) {
    const validation = validateRawCss(`${change.property}: ${change.after}`);
    if (!validation.ok) {
      issues.push(`${change.property} 값을 고치세요: ${validation.message}`);
    }
  }

  const parsed = PendingChangeDraftInputSchema.safeParse(input);
  if (!parsed.success) {
    if (issues.length === 0) {
      issues.push(INVALID_DRAFT_MESSAGE);
    }
    for (const issue of parsed.error.issues) {
      const message = issue.message;
      if (!issues.includes(message)) {
        issues.push(message);
      }
    }
    return { ok: false, issues };
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return { ok: true, value: parsed.data };
};
