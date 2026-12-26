import { z } from 'zod';
import { SourceLocationSchema } from './source-location.js';

// spec §6.1.17 — 스타일을 가져온 기준 요소(INT-20261225-011037). 값은 changes 에만 둔다.
export const STYLE_REFERENCE_GROUPS = ['color', 'text', 'spacing', 'border'] as const;
export const STYLE_REFERENCE_LIMITS = {
  componentName: 200,
  classTokens: 20,
  classToken: 200,
  selector: 512,
  tokens: 16,
  property: 64,
  token: 200,
} as const;

export const StyleReferenceGroupSchema = z.enum(STYLE_REFERENCE_GROUPS);

export const StyleReferenceSchema = z.object({
  location: SourceLocationSchema.nullable(), // 못 찾거나 프로젝트 밖이면 null
  componentName: z.string().max(STYLE_REFERENCE_LIMITS.componentName).optional(),
  classTokens: z
    .array(z.string().max(STYLE_REFERENCE_LIMITS.classToken))
    .max(STYLE_REFERENCE_LIMITS.classTokens),
  selector: z.string().max(STYLE_REFERENCE_LIMITS.selector).optional(),
  groups: z.array(StyleReferenceGroupSchema).min(1).max(STYLE_REFERENCE_GROUPS.length),
  tokens: z
    .array(
      z.object({
        property: z.string().max(STYLE_REFERENCE_LIMITS.property),
        token: z.string().max(STYLE_REFERENCE_LIMITS.token),
      }),
    )
    .max(STYLE_REFERENCE_LIMITS.tokens),
  previewed: z.boolean(), // true 면 소스에 없는 미리보기 값
});

export type StyleReferenceGroup = z.infer<typeof StyleReferenceGroupSchema>;
export type StyleReference = z.infer<typeof StyleReferenceSchema>;
