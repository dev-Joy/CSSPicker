import { z } from 'zod';

// spec §6.1.3
export const DetectedStyleSystemSchema = z.enum([
  'tailwind-v3',
  'tailwind-v4',
  'shadcn-ui',
  'mui-unlayered',
  'mui-layered',
  'antd-v5',
  'antd-v5-layered',
  'mantine',
  'chakra',
  'styled-components',
  'css-modules',
  'plain-css',
  'unknown',
]);
export const RecommendedEditStrategySchema = z.enum([
  'jsx-classname',
  'mui-sx-or-slotprops',
  'css-layer-override',
  'css-module-file',
  'plain-css-file',
  'manual-review',
]);
export const ColorSchemeSchema = z.enum(['light', 'dark']);
export const PseudoStateSchema = z.enum(['default', 'hover', 'focus', 'active']);
export const HoverPinModeSchema = z.enum(['stylesheet-clone', 'chrome-debugger']);
export const CssVariableEntrySchema = z.object({
  name: z.string(), // 예: "--primary", "--ant-color-primary"
  value: z.string(),
  scope: z.enum(['root', 'dark-root', 'ancestor']),
});

export const StyleContextSchema = z
  .object({
    detectedSystem: DetectedStyleSystemSchema,
    cssLayers: z.array(z.string()), // @layer 순서 (자기 주입 요소 제외)
    hasUnlayeredConflict: z.boolean(),
    recommendedEdit: RecommendedEditStrategySchema, // mui-unlayered 이면 css-layer-override 금지
    viewportWidth: z.number().int().min(1).optional(), // ② 수집
    colorScheme: ColorSchemeSchema.optional(), // ② 수집
    pseudoState: PseudoStateSchema.optional(), // ② 수집
    hoverPinMode: HoverPinModeSchema.optional(), // ② 수집
    cssVariables: z.array(CssVariableEntrySchema).max(64).optional(), // ② 수집
  })
  .superRefine((value, ctx) => {
    if (
      value.detectedSystem === 'mui-unlayered' &&
      value.recommendedEdit === 'css-layer-override'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['recommendedEdit'],
        message:
          "recommendedEdit must not be 'css-layer-override' when detectedSystem is 'mui-unlayered'",
      });
    }
  });

export type DetectedStyleSystem = z.infer<typeof DetectedStyleSystemSchema>;
export type RecommendedEditStrategy = z.infer<typeof RecommendedEditStrategySchema>;
export type ColorScheme = z.infer<typeof ColorSchemeSchema>;
export type PseudoState = z.infer<typeof PseudoStateSchema>;
export type HoverPinMode = z.infer<typeof HoverPinModeSchema>;
export type CssVariableEntry = z.infer<typeof CssVariableEntrySchema>;
export type StyleContext = z.infer<typeof StyleContextSchema>;
