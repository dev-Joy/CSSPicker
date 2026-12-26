import { z } from 'zod';
import {
  MAX_STYLE_PREVIEW_CONTEXT_CHILDREN,
  MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH,
  MAX_STYLE_PREVIEW_VALUE_LENGTH,
  MAX_UNPARSED_REQUESTS,
  MAX_UNPARSED_REQUESTS_PER_POST,
  STYLE_REQUEST_MAX_LENGTH,
} from '../constants.js';
import { PreviewDeclarationSchema } from './preview.js';

// INT-20261224-123630 §6.2(CORE §6.1.16) — LLM 기반 스타일 미리보기 생성 계약.
export const LLM_PROVIDER_IDS = ['anthropic', 'google', 'openai'] as const;
export const STYLE_PREVIEW_PATCH_TARGETS = ['self', 'parent', 'children'] as const;
/** 컨텍스트로 전송하는 레이아웃 computed style. STYLE_PREVIEW_PROPERTIES의 부분집합이다. */
export const STYLE_PREVIEW_CONTEXT_PROPERTIES = [
  'display',
  'flex-direction',
  'flex-wrap',
  'justify-content',
  'align-items',
  'gap',
  'grid-template-columns',
  'grid-template-rows',
  'width',
  'height',
  'padding',
  'margin',
  'box-sizing',
  'text-align',
] as const;
export const STYLE_PREVIEW_ERROR_CODES = [
  'llm-not-configured',
  'upstream-auth-failed',
  'upstream-rate-limited',
  'upstream-timeout',
  'upstream-error',
  'invalid-model-output',
  'model-refused',
  'no-applicable-declarations',
] as const;

export const StylePreviewPatchSchema = z
  .object({
    target: z.enum(STYLE_PREVIEW_PATCH_TARGETS),
    declarations: z
      .array(PreviewDeclarationSchema)
      .min(1)
      .max(MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH),
  })
  .strict();

const StylePreviewElementContextSchema = z
  .object({
    tagName: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/),
    width: z.number().nonnegative(),
    height: z.number().nonnegative(),
    styles: z.partialRecord(
      z.enum(STYLE_PREVIEW_CONTEXT_PROPERTIES),
      z.string().max(MAX_STYLE_PREVIEW_VALUE_LENGTH),
    ),
  })
  .strict();

const StylePreviewContextSchema = z
  .object({
    viewport: z.object({ width: z.number().positive(), height: z.number().positive() }).strict(),
    self: StylePreviewElementContextSchema,
    parent: StylePreviewElementContextSchema.nullable(),
    /** html·body이거나 부모가 없으면 false. */
    parentAllowed: z.boolean(),
    /** children 상한과 무관한 전체 직계 자식 수. */
    childCount: z.number().int().nonnegative(),
    children: z.array(StylePreviewElementContextSchema).max(MAX_STYLE_PREVIEW_CONTEXT_CHILDREN),
  })
  .strict();

export const PostStylePreviewGenerateRequestSchema = z
  .object({
    request: z.string().trim().min(1).max(STYLE_REQUEST_MAX_LENGTH),
    appliedDeclarations: z
      .array(PreviewDeclarationSchema)
      .max(MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH),
    context: StylePreviewContextSchema,
  })
  .strict();

export const PostStylePreviewGenerateResponseSchema = z
  .object({
    patches: z
      .array(StylePreviewPatchSchema)
      .min(1)
      .max(STYLE_PREVIEW_PATCH_TARGETS.length)
      .refine((patches) => new Set(patches.map((patch) => patch.target)).size === patches.length, {
        message: 'target 중복 금지',
      }),
    droppedCount: z.number().int().nonnegative(),
  })
  .strict();

export const GetStylePreviewConfigResponseSchema = z
  .object({
    configured: z.boolean(),
    provider: z.enum(LLM_PROVIDER_IDS).nullable(),
    model: z.string().nullable(),
  })
  .strict();

export const StylePreviewErrorSchema = z
  .object({ error: z.enum(STYLE_PREVIEW_ERROR_CODES) })
  .strict();

// INT-20261225-011036 §6.1(CORE §6.1.16) — 해석 못 한 요청 로컬 기록 계약.
/** 안전 거부(safety-rejected)와 화면 상태로 판정하는 no-border 는 의도적으로 뺀다. */
export const UNPARSED_REQUEST_REASONS = [
  'unsupported-property',
  'unresolved-value',
  'relative-or-ambiguous',
  'invalid-value',
] as const;

export const UnparsedRequestInputSchema = z
  .object({
    text: z.string().trim().min(1).max(STYLE_REQUEST_MAX_LENGTH),
    reason: z.enum(UNPARSED_REQUEST_REASONS),
  })
  .strict();

export const PostUnparsedRequestsSchema = z
  .object({
    entries: z.array(UnparsedRequestInputSchema).min(1).max(MAX_UNPARSED_REQUESTS_PER_POST),
  })
  .strict();

export const PutUnparsedRequestsSchema = z.object({ enabled: z.boolean() }).strict();

/** 조회 응답이자 파일 형식. entries 는 뒤쪽이 최근이다. */
export const UnparsedRequestsStateSchema = z
  .object({
    enabled: z.boolean(),
    entries: z
      .array(UnparsedRequestInputSchema.extend({ count: z.number().int().min(1) }))
      .max(MAX_UNPARSED_REQUESTS),
  })
  .strict();

export type LlmProviderId = (typeof LLM_PROVIDER_IDS)[number];
export type StylePreviewPatchTarget = (typeof STYLE_PREVIEW_PATCH_TARGETS)[number];
export type StylePreviewErrorCode = (typeof STYLE_PREVIEW_ERROR_CODES)[number];
export type StylePreviewPatch = z.infer<typeof StylePreviewPatchSchema>;
export type StylePreviewElementContext = z.infer<typeof StylePreviewElementContextSchema>;
export type StylePreviewContext = z.infer<typeof StylePreviewContextSchema>;
export type PostStylePreviewGenerateRequest = z.infer<typeof PostStylePreviewGenerateRequestSchema>;
export type PostStylePreviewGenerateResponse = z.infer<
  typeof PostStylePreviewGenerateResponseSchema
>;
export type GetStylePreviewConfigResponse = z.infer<typeof GetStylePreviewConfigResponseSchema>;
export type UnparsedRequestReason = (typeof UNPARSED_REQUEST_REASONS)[number];
export type UnparsedRequestInput = z.infer<typeof UnparsedRequestInputSchema>;
export type UnparsedRequestsState = z.infer<typeof UnparsedRequestsStateSchema>;
