import { z } from 'zod';

// spec §6.1.4
export const CssValueUnitSchema = z.enum(['px', 'rem', '%', 'auto']); // [초안] 단위 선택 메타
export const CssDeclarationDiffSchema = z.object({
  property: z.string(),
  before: z.string().nullable(), // 기존 authored 값 또는 null(computed만 존재), 수집 주체 §6.8
  beforeComputed: z.string(),
  after: z.string(), // 단위 포함 최종 값 문자열
  unit: CssValueUnitSchema.optional(), // [초안] ② 단위 선택기 결과 메타
  matchedToken: z.string().optional(), // 예: "var(--primary)" (② 수집)
  resolvedTokenValue: z.string().optional(),
  afterTokenValue: z.string().optional(), // after 가 var(--x) 일 때 화면에서 계산한 색값
});

export type CssValueUnit = z.infer<typeof CssValueUnitSchema>;
export type CssDeclarationDiff = z.infer<typeof CssDeclarationDiffSchema>;
