import { describe, expect, it } from 'vitest';
import { CLIENT_CHANGE_ID_A, sampleDraftInput, samplePendingChange } from '../testing/fixtures.js';
import {
  ChangeWarningSchema,
  PendingChangeDraftInputSchema,
  PendingChangeSchema,
} from './pending-change.js';

describe('PendingChangeSchema', () => {
  it('accepts a valid pending change', () => {
    const result = PendingChangeSchema.safeParse(samplePendingChange());
    expect(result.success).toBe(true);
  });

  it('accepts rawCss-only change (changes empty, rawCss non-empty)', () => {
    const result = PendingChangeSchema.safeParse(
      samplePendingChange({ changes: [], rawCss: 'padding: 4px;' }),
    );
    expect(result.success).toBe(true);
  });

  it('rejects when changes is empty and rawCss is absent or empty', () => {
    expect(PendingChangeSchema.safeParse(samplePendingChange({ changes: [] })).success).toBe(false);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], rawCss: '' })).success,
    ).toBe(false);
  });

  it('requires skipReason iff status is skipped', () => {
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ status: 'skipped', skipReason: 'x' }))
        .success,
    ).toBe(true);
    expect(PendingChangeSchema.safeParse(samplePendingChange({ status: 'skipped' })).success).toBe(
      false,
    );
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ status: 'applied', skipReason: 'x' }))
        .success,
    ).toBe(false);
  });

  it('rejects invalid clientChangeId, createdAt, status and instanceCount', () => {
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ clientChangeId: 'not-a-uuid' })).success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ createdAt: '2026-12-04' })).success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse({ ...samplePendingChange(), status: 'unknown' }).success,
    ).toBe(false);
    expect(PendingChangeSchema.safeParse(samplePendingChange({ instanceCount: 0 })).success).toBe(
      false,
    );
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ instanceCount: null })).success,
    ).toBe(true);
  });

  it('accepts daemon-attached verification and warnings', () => {
    const result = PendingChangeSchema.safeParse(
      samplePendingChange({
        verification: {
          confidence: 'anchored',
          rootResolutionSource: 'absolute-path-walkup',
          projectRoot: '/work/app',
          resolvedFile: '/work/app/src/components/Button.tsx',
          resolvedRelativeFile: 'src/components/Button.tsx',
          originalLine: 42,
          originalColumn: 5,
          resolvedLine: 44,
          resolvedColumn: 5,
          lineDelta: 2,
          matchCount: 1,
        },
        warnings: [{ code: 'protected-area', message: 'node_modules' }],
      }),
    );
    expect(result.success).toBe(true);
  });
});

describe('PendingChangeDraftInputSchema', () => {
  it('accepts a draft input with clientChangeId', () => {
    const parsed = PendingChangeDraftInputSchema.parse(sampleDraftInput());
    expect(parsed.clientChangeId).toBe(CLIENT_CHANGE_ID_A);
  });

  it('requires clientChangeId', () => {
    const { clientChangeId: _omitted, ...withoutId } = sampleDraftInput();
    expect(PendingChangeDraftInputSchema.safeParse(withoutId).success).toBe(false);
  });

  it('strips daemon-assigned fields (id, createdAt, status, skipReason, verification)', () => {
    const parsed = PendingChangeDraftInputSchema.parse({
      ...sampleDraftInput(),
      id: 'x',
      createdAt: '2026-12-04T01:02:03.000Z',
      status: 'applied',
      skipReason: 'x',
      verification: { confidence: 'exact' },
    });
    expect(parsed).not.toHaveProperty('id');
    expect(parsed).not.toHaveProperty('createdAt');
    expect(parsed).not.toHaveProperty('status');
    expect(parsed).not.toHaveProperty('skipReason');
    expect(parsed).not.toHaveProperty('verification');
  });

  it('enforces changes/rawCss >= 1', () => {
    expect(PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ changes: [] })).success).toBe(
      false,
    );
    expect(
      PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ changes: [], rawCss: 'a: b;' }))
        .success,
    ).toBe(true);
  });
});

describe('ChangeWarningSchema', () => {
  it('requires code and message', () => {
    expect(ChangeWarningSchema.safeParse({ code: 'x', message: 'y' }).success).toBe(true);
    expect(ChangeWarningSchema.safeParse({ code: 'x' }).success).toBe(false);
  });
});
