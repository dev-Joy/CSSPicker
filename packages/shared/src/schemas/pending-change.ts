import { z } from 'zod';
import {
  MAX_CHANGES_PER_ITEM,
  MAX_NOTE_LENGTH,
  MAX_RAW_CSS_LENGTH,
  STYLE_REQUEST_MAX_LENGTH,
} from '../constants.js';
import { normalizeStyleRequest } from '../normalize/style-request.js';
import { CssDeclarationDiffSchema } from './css-declaration-diff.js';
import { DocumentTargetSchema } from './document-target.js';
import { ReactTargetSchema } from './react-target.js';
import { ChangeStatusSchema } from './source-location.js';
import { StyleContextSchema } from './style-context.js';
import { StylePropsSchema } from './style-props.js';
import { SourceAnchorVerificationSchema } from './verification.js';

// spec §6.1.6
export const ChangeWarningSchema = z.object({ code: z.string(), message: z.string() });

/**
 * refine 이 없는 원형 스키마. Zod 4 는 refine 이 붙은 object 에 omit/pick/extend 를 허용하지 않으므로
 * 파생(PendingChangeDraftInputSchema)은 반드시 이 원형에서 수행한 뒤 refine 을 다시 붙인다.
 */
export const PendingChangeBaseSchema = z.object({
  id: z.string(),
  clientChangeId: z.string().uuid(), // Extension(②) 로컬 UUID — POST /changes 요청·응답 짝짓기 키(§6.4.4), 데몬 저장·에코
  createdAt: z.string().datetime(), // ISO 8601
  origin: z.string(), // normalizeOriginKey 적용
  pageUrl: z.string(),
  tabId: z.number().int().optional(), // 멀티 탭 격리
  status: ChangeStatusSchema,
  skipReason: z.string().optional(), // status === 'skipped' 시 필수(refine)
  reactTarget: ReactTargetSchema,
  documentTarget: DocumentTargetSchema.optional(), // spec §6.1.11 — Fiber 미탐지 시에만 존재
  styleProps: StylePropsSchema.optional(), // spec §6.1.12 — Fiber 탐지 시 스타일 결정 props(allowlist), 데이터 전용(D-05)
  styleContext: StyleContextSchema,
  changes: z.array(CssDeclarationDiffSchema).max(MAX_CHANGES_PER_ITEM), // 실제 변경 속성만
  rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(), // 사용자 직접 작성 Raw CSS (② 입력)
  note: z.string().max(MAX_NOTE_LENGTH).optional(), // 개발자 의도 메모 (② 입력)
  styleRequest: z.string().max(STYLE_REQUEST_MAX_LENGTH).optional(), // 자연어 스타일 변경 요청(② 입력) — 사용자가 원하는 시각적 결과, 스타일 한정 해석
  instanceCount: z.number().int().min(1).nullable().optional(), // ② 집계, location unresolved 시 null
  verification: SourceAnchorVerificationSchema.optional(), // 데몬 부착
  screenshotId: z.string().optional(),
  warnings: z.array(ChangeWarningSchema).optional(),
});

const EMPTY_CHANGE_MESSAGE =
  'changes.length + (rawCss ? 1 : 0) + (styleRequest?.trim() ? 1 : 0) must be >= 1';

const hasAtLeastOneChange = (value: {
  changes: readonly unknown[];
  rawCss?: string;
  styleRequest?: string;
}): boolean =>
  value.changes.length +
    (value.rawCss ? 1 : 0) +
    (normalizeStyleRequest(value.styleRequest) !== undefined ? 1 : 0) >=
  1;

/** status === 'skipped' ⇔ skipReason 존재 — PendingChangeSchema·McpPendingChangeSchema 공용 refine. */
export const refineSkipReason = (
  value: { status: string; skipReason?: string | undefined },
  ctx: z.RefinementCtx,
): void => {
  if ((value.status === 'skipped') !== (value.skipReason !== undefined)) {
    ctx.addIssue({
      code: 'custom',
      path: ['skipReason'],
      message: "skipReason must be present if and only if status === 'skipped'",
    });
  }
};

export const PendingChangeSchema = PendingChangeBaseSchema.superRefine((value, ctx) => {
  if (!hasAtLeastOneChange(value)) {
    ctx.addIssue({ code: 'custom', path: ['changes'], message: EMPTY_CHANGE_MESSAGE });
  }
  refineSkipReason(value, ctx);
});

/** POST /changes 요청 본문 항목(spec §6.1.6 입력/저장 구분). clientChangeId 는 omit 대상이 아니다(필수). */
export const PendingChangeDraftInputSchema = PendingChangeBaseSchema.omit({
  id: true,
  createdAt: true,
  status: true,
  skipReason: true,
  verification: true,
}).superRefine((value, ctx) => {
  if (!hasAtLeastOneChange(value)) {
    ctx.addIssue({ code: 'custom', path: ['changes'], message: EMPTY_CHANGE_MESSAGE });
  }
});

export type ChangeWarning = z.infer<typeof ChangeWarningSchema>;
export type PendingChange = z.infer<typeof PendingChangeSchema>;
export type PendingChangeDraftInput = z.infer<typeof PendingChangeDraftInputSchema>;
