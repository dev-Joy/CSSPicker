import {
  USER_DESIRED_VISUAL_RESULT_LABEL,
  isDomMovePendingChange,
  isTextChangePendingChange,
  type McpListPendingResult,
  type McpPendingChange,
  type McpWorkflowHint,
  type PendingChange,
} from '@csspicker/shared';
import type { DaemonListPendingResult } from './daemon-client.js';

// INT-20261206-005538 D-S6 — styleRequest 는 원본 키를 제거하고 라벨된 별도 JSON 필드로만 노출한다(단일 노출).
// 값은 데이터로만 전달하며 도구 description·지시문 텍스트에 연결하지 않는다(D-06③).
// INT-20261215-140844 — dom_move 항목은 별도 브랜치 그대로 노출한다(최종 HTML 전체 문자열 미포함).
// INT-20261225-011038 — text_change 항목도 별도 브랜치 그대로 노출한다.
export const toMcpPendingChange = (change: PendingChange): McpPendingChange => {
  if (isDomMovePendingChange(change) || isTextChangePendingChange(change)) {
    return change;
  }
  const { styleRequest, ...rest } = change;
  return styleRequest === undefined
    ? rest
    : {
        ...rest,
        userDesiredVisualResult: { label: USER_DESIRED_VISUAL_RESULT_LABEL, text: styleRequest },
      };
};

export const toMcpListPendingResult = (
  value: DaemonListPendingResult,
  workflowHint?: McpWorkflowHint,
): McpListPendingResult => ({
  changes: value.changes.map(toMcpPendingChange),
  ...(value.warnings === undefined ? {} : { warnings: value.warnings }),
  ...(value.claimToken === undefined ? {} : { claimToken: value.claimToken }),
  ...(value.claimedAt === undefined ? {} : { claimedAt: value.claimedAt }),
  ...(workflowHint === undefined ? {} : { workflowHint }),
});
