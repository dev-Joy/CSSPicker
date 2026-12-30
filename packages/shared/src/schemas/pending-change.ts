import { z } from 'zod';
import {
  MAX_CHANGES_PER_ITEM,
  MAX_NOTE_LENGTH,
  MAX_RAW_CSS_LENGTH,
  MAX_SOURCE_PATH_HINTS,
  MAX_SOURCE_PATH_HINT_LENGTH,
  MAX_STRUCTURED_REQUESTS,
  STYLE_REQUEST_MAX_LENGTH,
} from '../constants.js';
import { normalizeStyleRequest } from '../normalize/style-request.js';
import { CssDeclarationDiffSchema } from './css-declaration-diff.js';
import { DocumentTargetSchema } from './document-target.js';
import { DomMoveMutationSchema } from './dom-move.js';
import { ParentChangeInputSchema, ParentChangeSchema } from './parent-change.js';
import { ReactTargetSchema } from './react-target.js';
import { ChangeStatusSchema } from './source-location.js';
import { StyleContextSchema } from './style-context.js';
import { StylePropsSchema } from './style-props.js';
import { StyleReferenceSchema } from './style-reference.js';
import {
  StructuredParentInputSchema,
  StructuredParentSchema,
  StructuredRequestSchema,
  refineStructuredRequests,
} from './structured-request.js';
import { TextChangeSchema } from './text-change.js';
import { SourceAnchorVerificationSchema } from './verification.js';

// spec §6.1.6
export const ChangeWarningSchema = z.object({ code: z.string(), message: z.string() });

/**
 * refine 이 없는 원형 스키마. Zod 4 는 refine 이 붙은 object 에 omit/pick/extend 를 허용하지 않으므로
 * 파생(StylePendingChangeDraftInputSchema·DomMovePendingChangeBaseSchema 등)은 반드시 이 원형에서 수행한 뒤 refine 을 다시 붙인다.
 */
export const PendingChangeBaseSchema = z.object({
  id: z.string(),
  clientChangeId: z.string().uuid(), // Extension(②) 로컬 UUID — POST /changes 요청·응답 짝짓기 키(§6.4.4), 데몬 저장·에코
  createdAt: z.string().datetime(), // ISO 8601
  origin: z.string(), // normalizeOriginKey 적용
  pageUrl: z.string(),
  sourcePathHints: z
    .array(z.string().min(1).max(MAX_SOURCE_PATH_HINT_LENGTH))
    .max(MAX_SOURCE_PATH_HINTS)
    .optional(), // INT-20261217-182318 — 페이지 관측 원시 소스 경로 힌트(② 입력, 스타일·dom_move 공통)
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
  styleReference: StyleReferenceSchema.optional(), // spec §6.1.17 — 스타일을 가져온 기준 요소(최소 1건 미계수)
  parentChange: ParentChangeSchema.optional(), // spec §6.1.18 — 부모 요소의 배치 변경
  structuredRequests: z.array(StructuredRequestSchema).max(MAX_STRUCTURED_REQUESTS).optional(), // spec §6.1.19 — 조건·위치 요청(최소 1건 미계수)
  structuredParent: StructuredParentSchema.optional(), // spec §6.1.19 — 대상이 부모인 요청의 부모 위치
  screenshotId: z.string().optional(),
  warnings: z.array(ChangeWarningSchema).optional(),
  kind: z.literal('style').optional(), // spec §6.1.6 하위 호환 — 미지정 시 스타일 변경
});

const EMPTY_CHANGE_MESSAGE =
  'changes.length + (rawCss ? 1 : 0) + (styleRequest?.trim() ? 1 : 0) + (parentChange?.changes.length ?? 0) must be >= 1';

const DOM_MOVE_ORDER_MESSAGE = 'fromIndex and toIndex must differ for dom_move';

const hasAtLeastOneChange = (value: {
  changes: readonly unknown[];
  rawCss?: string;
  styleRequest?: string;
  parentChange?: { changes: readonly unknown[] };
}): boolean =>
  value.changes.length +
    (value.rawCss ? 1 : 0) +
    (normalizeStyleRequest(value.styleRequest) !== undefined ? 1 : 0) +
    (value.parentChange?.changes.length ?? 0) >=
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

/** mutation.fromIndex !== mutation.toIndex — dom_move 공용 refine(spec §6.1.13). */
export const refineDomMoveOrder = (
  value: { mutation: { fromIndex: number; toIndex: number } },
  ctx: z.RefinementCtx,
): void => {
  if (value.mutation.fromIndex === value.mutation.toIndex) {
    ctx.addIssue({
      code: 'custom',
      path: ['mutation', 'toIndex'],
      message: DOM_MOVE_ORDER_MESSAGE,
    });
  }
};

export const StylePendingChangeSchema = PendingChangeBaseSchema.superRefine((value, ctx) => {
  if (!hasAtLeastOneChange(value)) {
    ctx.addIssue({ code: 'custom', path: ['changes'], message: EMPTY_CHANGE_MESSAGE });
  }
  refineSkipReason(value, ctx);
  refineStructuredRequests(value, ctx);
});

/** POST /changes 요청 본문 스타일 항목(spec §6.1.6 입력/저장 구분). clientChangeId 는 omit 대상이 아니다(필수). */
export const StylePendingChangeDraftInputSchema = PendingChangeBaseSchema.omit({
  id: true,
  createdAt: true,
  status: true,
  skipReason: true,
  verification: true,
})
  .extend({
    parentChange: ParentChangeInputSchema.optional(),
    structuredParent: StructuredParentInputSchema.optional(),
  })
  .superRefine((value, ctx) => {
    if (!hasAtLeastOneChange(value)) {
      ctx.addIssue({ code: 'custom', path: ['changes'], message: EMPTY_CHANGE_MESSAGE });
    }
    refineStructuredRequests(value, ctx);
  });

// spec §6.1.13 — INT-20261215-140844 dom_move 별도 브랜치(BaseSchema 파생 후 refine 부착)
export const DomMovePendingChangeBaseSchema = PendingChangeBaseSchema.pick({
  id: true,
  clientChangeId: true,
  createdAt: true,
  origin: true,
  pageUrl: true,
  sourcePathHints: true,
  tabId: true,
  status: true,
  skipReason: true,
  reactTarget: true,
  documentTarget: true,
  note: true,
  verification: true,
  screenshotId: true,
  warnings: true,
})
  .extend({
    kind: z.literal('dom_move'),
    mutation: DomMoveMutationSchema,
  })
  .strict();

export const DomMovePendingChangeSchema = DomMovePendingChangeBaseSchema.superRefine(
  (value, ctx) => {
    refineDomMoveOrder(value, ctx);
    refineSkipReason(value, ctx);
  },
);

export const DomMovePendingChangeDraftInputSchema = DomMovePendingChangeBaseSchema.omit({
  id: true,
  createdAt: true,
  status: true,
  skipReason: true,
  verification: true,
})
  .strict()
  .superRefine((value, ctx) => {
    refineDomMoveOrder(value, ctx);
  });

// spec §6.1.20 — INT-20261225-011038 text_change 별도 브랜치(BaseSchema 파생 후 refine 부착)
export const TextChangePendingChangeBaseSchema = PendingChangeBaseSchema.pick({
  id: true,
  clientChangeId: true,
  createdAt: true,
  origin: true,
  pageUrl: true,
  sourcePathHints: true,
  tabId: true,
  status: true,
  skipReason: true,
  reactTarget: true,
  documentTarget: true,
  note: true,
  instanceCount: true,
  verification: true,
  warnings: true,
})
  .extend({
    kind: z.literal('text_change'),
    textChange: TextChangeSchema,
  })
  .strict();

export const TextChangePendingChangeSchema = TextChangePendingChangeBaseSchema.superRefine(
  (value, ctx) => {
    refineSkipReason(value, ctx);
  },
);

export const TextChangePendingChangeDraftInputSchema = TextChangePendingChangeBaseSchema.omit({
  id: true,
  createdAt: true,
  status: true,
  skipReason: true,
  verification: true,
}).strict();

export const PendingChangeSchema = z.union([
  StylePendingChangeSchema,
  DomMovePendingChangeSchema,
  TextChangePendingChangeSchema,
]);

export const PendingChangeDraftInputSchema = z.union([
  StylePendingChangeDraftInputSchema,
  DomMovePendingChangeDraftInputSchema,
  TextChangePendingChangeDraftInputSchema,
]);

export type ChangeWarning = z.infer<typeof ChangeWarningSchema>;
export type StylePendingChange = z.infer<typeof StylePendingChangeSchema>;
export type StylePendingChangeDraftInput = z.infer<typeof StylePendingChangeDraftInputSchema>;
export type DomMovePendingChange = z.infer<typeof DomMovePendingChangeSchema>;
export type DomMovePendingChangeDraftInput = z.infer<typeof DomMovePendingChangeDraftInputSchema>;
export type TextChangePendingChange = z.infer<typeof TextChangePendingChangeSchema>;
export type TextChangePendingChangeDraftInput = z.infer<
  typeof TextChangePendingChangeDraftInputSchema
>;
export type PendingChange = z.infer<typeof PendingChangeSchema>;
export type PendingChangeDraftInput = z.infer<typeof PendingChangeDraftInputSchema>;

export const isDomMovePendingChange = <
  T extends { readonly kind?: 'style' | 'dom_move' | 'text_change' },
>(
  change: T,
): change is Extract<T, { readonly kind: 'dom_move' }> => change.kind === 'dom_move';

export const isDomMovePendingChangeDraftInput = (
  draft: PendingChangeDraftInput,
): draft is DomMovePendingChangeDraftInput => draft.kind === 'dom_move';

export const isTextChangePendingChange = <
  T extends { readonly kind?: 'style' | 'dom_move' | 'text_change' },
>(
  change: T,
): change is Extract<T, { readonly kind: 'text_change' }> => change.kind === 'text_change';

export const isTextChangePendingChangeDraftInput = (
  draft: PendingChangeDraftInput,
): draft is TextChangePendingChangeDraftInput => draft.kind === 'text_change';
