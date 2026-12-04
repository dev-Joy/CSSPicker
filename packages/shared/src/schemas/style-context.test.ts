import { describe, expect, it } from 'vitest';
import { sampleStyleContext } from '../testing/fixtures.js';
import {
  CssVariableEntrySchema,
  DetectedStyleSystemSchema,
  RecommendedEditStrategySchema,
  StyleContextSchema,
} from './style-context.js';

describe('StyleContextSchema', () => {
  it('accepts a valid style context with optional ② fields', () => {
    const result = StyleContextSchema.safeParse({
      ...sampleStyleContext(),
      viewportWidth: 1280,
      colorScheme: 'dark',
      pseudoState: 'hover',
      hoverPinMode: 'stylesheet-clone',
      cssVariables: [{ name: '--primary', value: '#000', scope: 'root' }],
    });
    expect(result.success).toBe(true);
  });

  it("rejects css-layer-override when detectedSystem is 'mui-unlayered'", () => {
    const base = { ...sampleStyleContext(), detectedSystem: 'mui-unlayered' as const };
    expect(
      StyleContextSchema.safeParse({ ...base, recommendedEdit: 'css-layer-override' }).success,
    ).toBe(false);
    expect(
      StyleContextSchema.safeParse({ ...base, recommendedEdit: 'mui-sx-or-slotprops' }).success,
    ).toBe(true);
    expect(
      StyleContextSchema.safeParse({
        ...sampleStyleContext(),
        detectedSystem: 'mui-layered',
        recommendedEdit: 'css-layer-override',
      }).success,
    ).toBe(true);
  });

  it('rejects unknown enum values, viewportWidth < 1 and > 64 css variables', () => {
    expect(DetectedStyleSystemSchema.safeParse('bootstrap').success).toBe(false);
    expect(RecommendedEditStrategySchema.safeParse('inline-style').success).toBe(false);
    expect(
      StyleContextSchema.safeParse({ ...sampleStyleContext(), viewportWidth: 0 }).success,
    ).toBe(false);
    const tooMany = Array.from({ length: 65 }, (_, i) => ({
      name: `--v${i}`,
      value: '1',
      scope: 'root' as const,
    }));
    expect(
      StyleContextSchema.safeParse({ ...sampleStyleContext(), cssVariables: tooMany }).success,
    ).toBe(false);
  });

  it('validates css variable scope', () => {
    expect(
      CssVariableEntrySchema.safeParse({ name: '--a', value: '1', scope: 'body' }).success,
    ).toBe(false);
  });
});
