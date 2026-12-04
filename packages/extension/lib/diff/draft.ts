import { PendingChangeDraftInputSchema } from '@csspicker/shared';
import type { PendingChangeDraftInput } from '@csspicker/shared';
import { parseRawDeclarations, validateRawCss } from './raw-css';

// FR-04·E-09 — 전송 전 refine 선검증. changes 0 + rawCss 없음(메모 단독)은 전송 불가.
// E-08 말단 — rawCss 가 brace 없이 통과해도 파싱 선언이 0건(at-rule 단독)이면 프리뷰/전송 불가.
// 실패 시 사람이 읽을 수 있는 issues 문자열만 반환한다(민감정보 없음).

export const NO_SENDABLE_DECLARATION_MESSAGE =
  '전송 가능한 CSS 선언이 없습니다 — at-rule 단독 입력은 프리뷰/전송할 수 없습니다';

export type BuildDraftResult =
  | { readonly ok: true; readonly value: PendingChangeDraftInput }
  | { readonly ok: false; readonly issues: string[] };

export const buildDraft = (input: PendingChangeDraftInput): BuildDraftResult => {
  const issues: string[] = [];

  const hasRawCss = typeof input.rawCss === 'string' && input.rawCss.trim().length > 0;
  if (input.changes.length === 0 && !hasRawCss) {
    issues.push('속성 변경 또는 Raw CSS가 1개 이상 필요');
  }

  if (hasRawCss) {
    const rawCss = input.rawCss ?? '';
    const validation = validateRawCss(rawCss);
    if (!validation.ok) {
      issues.push(validation.message);
    } else if (input.changes.length === 0 && parseRawDeclarations(rawCss).length === 0) {
      issues.push(NO_SENDABLE_DECLARATION_MESSAGE);
    }
  }

  const parsed = PendingChangeDraftInputSchema.safeParse(input);
  if (!parsed.success) {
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
