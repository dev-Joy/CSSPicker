import { describe, expect, it } from 'vitest';
import { CssDeclarationDiffSchema } from './css-declaration-diff.js';
import {
  ProjectRootBindingSchema,
  ProjectRootCandidateSchema,
  ProjectRootResolutionSchema,
  SourceAnchorVerificationSchema,
} from './verification.js';

describe('SourceAnchorVerificationSchema', () => {
  const base = {
    confidence: 'ambiguous',
    rootResolutionSource: 'unresolved',
    originalLine: 10,
    originalColumn: 1,
    matchCount: 0,
    reason: 'non-local-origin',
  };

  it('accepts minimal ambiguous verification', () => {
    expect(SourceAnchorVerificationSchema.safeParse(base).success).toBe(true);
  });

  it('accepts port-cwd-fallback as a root resolution source', () => {
    expect(
      SourceAnchorVerificationSchema.safeParse({
        ...base,
        rootResolutionSource: 'port-cwd-fallback',
      }).success,
    ).toBe(true);
  });

  it('accepts page-hint-walkup as a root resolution source', () => {
    expect(
      SourceAnchorVerificationSchema.safeParse({
        ...base,
        rootResolutionSource: 'page-hint-walkup',
      }).success,
    ).toBe(true);
  });

  it('accepts duplicate candidates', () => {
    expect(
      SourceAnchorVerificationSchema.safeParse({
        ...base,
        matchCount: 2,
        candidateFiles: ['/a/Button.tsx', '/b/Button.tsx'],
        reason: 'duplicate-file-candidates',
      }).success,
    ).toBe(true);
  });

  it('rejects lineDelta outside ±5, negative matchCount and unknown source', () => {
    expect(SourceAnchorVerificationSchema.safeParse({ ...base, lineDelta: 6 }).success).toBe(false);
    expect(SourceAnchorVerificationSchema.safeParse({ ...base, lineDelta: -6 }).success).toBe(
      false,
    );
    expect(SourceAnchorVerificationSchema.safeParse({ ...base, matchCount: -1 }).success).toBe(
      false,
    );
    expect(
      SourceAnchorVerificationSchema.safeParse({ ...base, rootResolutionSource: 'cwd' }).success,
    ).toBe(false);
  });
});

describe('ProjectRootBindingSchema', () => {
  it('requires ISO datetime updatedAt', () => {
    const binding = {
      origin: 'http://127.0.0.1:3000',
      projectRoot: '/work/app',
      source: 'manual-binding',
      updatedAt: '2026-12-04T00:00:00.000Z',
    };
    expect(ProjectRootBindingSchema.safeParse(binding).success).toBe(true);
    expect(ProjectRootBindingSchema.safeParse({ ...binding, updatedAt: 'yesterday' }).success).toBe(
      false,
    );
  });
});

describe('ProjectRootResolutionSchema / ProjectRootCandidateSchema', () => {
  it('accepts resolved and unresolved summaries', () => {
    expect(
      ProjectRootResolutionSchema.safeParse({
        projectRoot: '/work/app',
        source: 'page-hint-walkup',
      }).success,
    ).toBe(true);
    expect(
      ProjectRootResolutionSchema.safeParse({
        source: 'unresolved',
        reason: 'non-local-origin',
      }).success,
    ).toBe(true);
  });

  it('rejects missing or unknown resolution source', () => {
    expect(ProjectRootResolutionSchema.safeParse({ projectRoot: '/work/app' }).success).toBe(false);
    expect(ProjectRootResolutionSchema.safeParse({ source: 'cwd' }).success).toBe(false);
  });

  it('accepts candidate with optional hint and rejects missing required fields', () => {
    expect(
      ProjectRootCandidateSchema.safeParse({
        projectRoot: '/work/app',
        source: 'page-hint-walkup',
        hint: '/mnt/c/Users/dev/app/src/App.tsx',
      }).success,
    ).toBe(true);
    expect(
      ProjectRootCandidateSchema.safeParse({
        projectRoot: '/work/app',
        source: 'port-process-cwd',
      }).success,
    ).toBe(true);
    expect(ProjectRootCandidateSchema.safeParse({ projectRoot: '/work/app' }).success).toBe(false);
    expect(ProjectRootCandidateSchema.safeParse({ source: 'page-hint-walkup' }).success).toBe(
      false,
    );
  });
});

describe('CssDeclarationDiffSchema', () => {
  const diff = { property: 'color', before: null, beforeComputed: 'red', after: 'blue' };

  it('accepts null before (computed only)', () => {
    expect(CssDeclarationDiffSchema.safeParse(diff).success).toBe(true);
  });

  it('rejects missing beforeComputed and unknown unit', () => {
    const { beforeComputed: _omitted, ...rest } = diff;
    expect(CssDeclarationDiffSchema.safeParse(rest).success).toBe(false);
    expect(CssDeclarationDiffSchema.safeParse({ ...diff, unit: 'em' }).success).toBe(false);
  });
});
