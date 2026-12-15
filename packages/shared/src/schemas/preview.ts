import { z } from 'zod';
import {
  MAX_PREVIEW_DECLARATIONS_PER_PATCH,
  MAX_PREVIEW_FEEDBACK_LENGTH,
  MAX_PREVIEW_PATCHES_PER_VARIANT,
  MAX_PREVIEW_SELECTOR_LENGTH,
  MAX_PREVIEW_TITLE_LENGTH,
  MAX_PREVIEW_VARIANTS,
  MAX_RAW_CSS_LENGTH,
} from '../constants.js';

// INT-20261215-143721 §6.2 — 에이전트 라이브 프리뷰 도메인 스키마.
export const PREVIEW_STATUSES = ['active', 'approved', 'rejected', 'cleared', 'expired'] as const;
export const PREVIEW_PSEUDOS = [':hover', ':focus', ':active', ':focus-visible'] as const;
export const PREVIEW_DECISION_ACTIONS = ['select', 'approve', 'reject', 'revise'] as const;

export const PreviewTargetSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('change'), changeId: z.string().min(1) }),
  z.object({
    kind: z.literal('selector'),
    cssSelector: z.string().min(1).max(MAX_PREVIEW_SELECTOR_LENGTH),
  }),
]);

export const PreviewDeclarationSchema = z.object({
  property: z.string().min(1).max(100),
  value: z.string().min(1).max(1_000),
});

export const PreviewPatchSchema = z
  .object({
    target: PreviewTargetSchema,
    pseudo: z.enum(PREVIEW_PSEUDOS).optional(),
    declarations: z
      .array(PreviewDeclarationSchema)
      .max(MAX_PREVIEW_DECLARATIONS_PER_PATCH)
      .default([]),
    rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(),
  })
  .refine(
    (patch) =>
      patch.declarations.length > 0 ||
      (patch.rawCss !== undefined && patch.rawCss.trim().length > 0),
    { message: 'declarations 또는 rawCss 중 하나 이상 필수' },
  );

export const PreviewVariantSchema = z.object({
  variantId: z.string().min(1).max(64),
  label: z.string().min(1).max(80),
  description: z.string().max(300).optional(),
  patches: z.array(PreviewPatchSchema).min(1).max(MAX_PREVIEW_PATCHES_PER_VARIANT),
});

export const PreviewSessionSchema = z.object({
  previewId: z.string().min(1),
  title: z.string().min(1).max(MAX_PREVIEW_TITLE_LENGTH),
  workspaceRoot: z.string().optional(),
  tabId: z.number().int().positive().optional(),
  origin: z.string().optional(),
  variants: z.array(PreviewVariantSchema).min(1).max(MAX_PREVIEW_VARIANTS),
  activeVariantId: z.string().min(1),
  status: z.enum(PREVIEW_STATUSES),
  approvedVariantId: z.string().min(1).optional(),
  feedback: z.string().max(MAX_PREVIEW_FEEDBACK_LENGTH).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  expiresAt: z.string(),
});

export type PreviewStatus = (typeof PREVIEW_STATUSES)[number];
export type PreviewPseudo = (typeof PREVIEW_PSEUDOS)[number];
export type PreviewDecisionAction = (typeof PREVIEW_DECISION_ACTIONS)[number];
export type PreviewTarget = z.infer<typeof PreviewTargetSchema>;
export type PreviewDeclaration = z.infer<typeof PreviewDeclarationSchema>;
export type PreviewPatch = z.infer<typeof PreviewPatchSchema>;
export type PreviewPatchInput = z.input<typeof PreviewPatchSchema>;
export type PreviewVariant = z.infer<typeof PreviewVariantSchema>;
export type PreviewVariantInput = z.input<typeof PreviewVariantSchema>;
export type PreviewSession = z.infer<typeof PreviewSessionSchema>;
