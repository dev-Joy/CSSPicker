import { z } from 'zod';
import { CssDeclarationDiffSchema } from './css-declaration-diff.js';
import { ReactTargetSchema } from './react-target.js';
import { ChangeStatusSchema } from './source-location.js';
import { StyleContextSchema } from './style-context.js';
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
  styleContext: StyleContextSchema,
  changes: z.array(CssDeclarationDiffSchema), // 실제 변경 속성만
  rawCss: z.string().optional(), // 사용자 직접 작성 Raw CSS (② 입력)
  note: z.string().optional(), // 개발자 의도 메모 (② 입력)
  instanceCount: z.number().int().min(1).nullable().optional(), // ② 집계, location unresolved 시 null
  verification: SourceAnchorVerificationSchema.optional(), // 데몬 부착
  screenshotId: z.string().optional(),
  warnings: z.array(ChangeWarningSchema).optional(),
});

const EMPTY_CHANGE_MESSAGE = 'changes.length + (rawCss ? 1 : 0) must be >= 1';

const hasAtLeastOneChange = (value: { changes: readonly unknown[]; rawCss?: string }): boolean =>
  value.changes.length + (value.rawCss ? 1 : 0) >= 1;

export const PendingChangeSchema = PendingChangeBaseSchema.superRefine((value, ctx) => {
  if (!hasAtLeastOneChange(value)) {
    ctx.addIssue({ code: 'custom', path: ['changes'], message: EMPTY_CHANGE_MESSAGE });
  }
  if ((value.status === 'skipped') !== (value.skipReason !== undefined)) {
    ctx.addIssue({
      code: 'custom',
      path: ['skipReason'],
      message: "skipReason must be present if and only if status === 'skipped'",
    });
  }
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
