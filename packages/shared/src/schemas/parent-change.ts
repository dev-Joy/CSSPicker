import { z } from 'zod';
import { MAX_CHANGES_PER_ITEM } from '../constants.js';
import { CssDeclarationDiffSchema } from './css-declaration-diff.js';
import { DocumentTargetSchema } from './document-target.js';
import { ReactTargetSchema } from './react-target.js';
import { SourceAnchorVerificationSchema } from './verification.js';

// spec §6.1.18 — INT-20261225-011031 부모 요소의 배치 변경
export const ParentChangeSchema = z.object({
  reactTarget: ReactTargetSchema,
  documentTarget: DocumentTargetSchema.optional(),
  changes: z.array(CssDeclarationDiffSchema).min(1).max(MAX_CHANGES_PER_ITEM),
  affectedCount: z.number().int().min(1), // 확정 시점의 직계 자식 수
  verification: SourceAnchorVerificationSchema.optional(), // 데몬만 채운다
});

/** Draft 입력용 — 클라이언트가 보낸 검증 값을 버린다. */
export const ParentChangeInputSchema = ParentChangeSchema.omit({ verification: true });

/** 재검증 결과(부모 changes 는 바뀌지 않는다). */
export const ParentResolutionSchema = ParentChangeSchema.pick({
  reactTarget: true,
  verification: true,
});

export type ParentChange = z.infer<typeof ParentChangeSchema>;
export type ParentChangeInput = z.infer<typeof ParentChangeInputSchema>;
export type ParentResolution = z.infer<typeof ParentResolutionSchema>;
