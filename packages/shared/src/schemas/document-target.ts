import { z } from 'zod';

// spec §6.1.11 — 비React 단일 HTML 문서 좌표 [초안: 필드명·상한]
export const DOCUMENT_TARGET_KINDS = ['single-html'] as const;
export const DOCUMENT_TARGET_LIMITS = {
  selector: 512,
  classTokens: 20,
  classToken: 100,
  styleRules: 10,
  selectorText: 512,
  declarations: 20,
  declaration: 200,
} as const;

export const DocumentTargetKindSchema = z.enum(DOCUMENT_TARGET_KINDS);

export const DocumentStyleRuleSchema = z.object({
  styleIndex: z.number().int().min(0), // 런타임 주입 <style> 제외 0-기반 원본 순번
  selectorText: z.string().min(1).max(DOCUMENT_TARGET_LIMITS.selectorText),
  declarations: z
    .array(z.string().max(DOCUMENT_TARGET_LIMITS.declaration))
    .max(DOCUMENT_TARGET_LIMITS.declarations),
});

export const DocumentTargetSchema = z.object({
  kind: DocumentTargetKindSchema,
  documentPath: z.string(),
  selector: z.string().min(1).max(DOCUMENT_TARGET_LIMITS.selector),
  selectorUnique: z.boolean(),
  matchCount: z.number().int().min(0),
  classTokens: z
    .array(z.string().max(DOCUMENT_TARGET_LIMITS.classToken))
    .max(DOCUMENT_TARGET_LIMITS.classTokens),
  styleRules: z.array(DocumentStyleRuleSchema).max(DOCUMENT_TARGET_LIMITS.styleRules),
});

export type DocumentTargetKind = z.infer<typeof DocumentTargetKindSchema>;
export type DocumentStyleRule = z.infer<typeof DocumentStyleRuleSchema>;
export type DocumentTarget = z.infer<typeof DocumentTargetSchema>;
