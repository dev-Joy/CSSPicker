import { describe, expect, it } from 'vitest';
import { sampleReactTarget } from '../testing/fixtures.js';
import { CodeFingerprintSchema, ComponentNodeSchema, ReactTargetSchema } from './react-target.js';
import {
  ChangeScopeSchema,
  ChangeStatusSchema,
  FiberKeySchema,
  SourceLocationSchema,
  SourceResolutionSchema,
} from './source-location.js';

describe('SourceLocationSchema and enums', () => {
  it('accepts 1-based file:line:column with rawFile', () => {
    expect(
      SourceLocationSchema.safeParse({
        file: '',
        line: 1,
        column: 1,
        source: 'unresolved',
        rawFile: 'http://127.0.0.1:5173/src/App.tsx?t=1',
      }).success,
    ).toBe(true);
  });

  it('rejects 0-based or fractional positions and unknown source', () => {
    const base = { file: 'a.tsx', line: 1, column: 1, source: 'debugSource' };
    expect(SourceLocationSchema.safeParse({ ...base, line: 0 }).success).toBe(false);
    expect(SourceLocationSchema.safeParse({ ...base, column: 0 }).success).toBe(false);
    expect(SourceLocationSchema.safeParse({ ...base, line: 1.5 }).success).toBe(false);
    expect(SourceLocationSchema.safeParse({ ...base, source: 'guess' }).success).toBe(false);
  });

  it('accepts dataSource resolution in SourceLocationSchema', () => {
    expect(
      SourceLocationSchema.safeParse({
        file: 'src/components/Button.tsx',
        line: 12,
        column: 5,
        source: 'dataSource',
      }).success,
    ).toBe(true);
  });

  it('enumerates the spec values exactly', () => {
    expect(ChangeStatusSchema.options).toEqual([
      'draft',
      'pending',
      'claimed',
      'applied',
      'skipped',
    ]);
    expect(ChangeScopeSchema.options).toEqual(['instance', 'component', 'slot']);
    expect(FiberKeySchema.options).toEqual([
      '__reactFiber$',
      '__reactInternalInstance$',
      'unknown',
    ]);
    expect(SourceResolutionSchema.options).toEqual([
      'dataSource',
      'debugSource',
      'debugStack+sourcemap',
      'debugInfo',
      'unresolved',
    ]);
  });
});

describe('ReactTargetSchema', () => {
  it('accepts a valid react target', () => {
    expect(ReactTargetSchema.safeParse(sampleReactTarget()).success).toBe(true);
  });

  it('rejects missing slotSelector and invalid scope', () => {
    const { slotSelector: _omitted, ...rest } = sampleReactTarget();
    expect(ReactTargetSchema.safeParse(rest).success).toBe(false);
    expect(ReactTargetSchema.safeParse({ ...sampleReactTarget(), scope: 'page' }).success).toBe(
      false,
    );
  });

  it('caps fingerprint static classes at 5 and text snippet at 40 chars', () => {
    expect(
      CodeFingerprintSchema.safeParse({ staticClassTokens: ['a', 'b', 'c', 'd', 'e', 'f'] })
        .success,
    ).toBe(false);
    expect(
      CodeFingerprintSchema.safeParse({ staticClassTokens: [], textSnippet: 'x'.repeat(41) })
        .success,
    ).toBe(false);
    expect(
      CodeFingerprintSchema.safeParse({ staticClassTokens: [], textSnippet: 'x'.repeat(40) })
        .success,
    ).toBe(true);
  });

  it('requires isUserCode on component nodes', () => {
    expect(ComponentNodeSchema.safeParse({ name: 'Button' }).success).toBe(false);
  });

  it('accepts an optional definitionLocation on component nodes (D-21①)', () => {
    const base = { name: 'Button', isUserCode: true };
    expect(ComponentNodeSchema.safeParse(base).success).toBe(true);
    expect(
      ComponentNodeSchema.safeParse({
        ...base,
        definitionLocation: {
          file: 'src/components/Button.tsx',
          line: 3,
          column: 1,
          source: 'debugSource',
        },
      }).success,
    ).toBe(true);
    expect(
      ComponentNodeSchema.safeParse({
        ...base,
        definitionLocation: {
          file: 'src/components/Button.tsx',
          line: 0,
          column: 1,
          source: 'debugSource',
        },
      }).success,
    ).toBe(false);
  });
});
