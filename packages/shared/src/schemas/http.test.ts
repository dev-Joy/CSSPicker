import { describe, expect, it } from 'vitest';
import {
  CLIENT_CHANGE_ID_A,
  CLIENT_CHANGE_ID_B,
  sampleDraftInput,
  samplePendingChange,
} from '../testing/fixtures.js';
import {
  AppliedRequestSchema,
  AppliedResponseSchema,
  ForbiddenErrorSchema,
  GetChangesQuerySchema,
  HealthResponseSchema,
  InvalidRequestErrorSchema,
  PendingQuerySchema,
  PendingResponseSchema,
  PostChangesRequestSchema,
  PostChangesResponseSchema,
  PutProjectRootRequestSchema,
  ReleaseRequestSchema,
  ReleaseResponseSchema,
  UnauthorizedErrorSchema,
} from './http.js';

describe('POST /changes schemas', () => {
  it('accepts distinct clientChangeIds and echoes them in the response', () => {
    const request = {
      items: [
        sampleDraftInput({ clientChangeId: CLIENT_CHANGE_ID_A }),
        sampleDraftInput({ clientChangeId: CLIENT_CHANGE_ID_B }),
      ],
    };
    expect(PostChangesRequestSchema.safeParse(request).success).toBe(true);
    expect(
      PostChangesResponseSchema.safeParse({
        changes: [samplePendingChange({ clientChangeId: CLIENT_CHANGE_ID_B })],
      }).success,
    ).toBe(true);
  });

  it('rejects duplicate clientChangeId within one request', () => {
    const result = PostChangesRequestSchema.safeParse({
      items: [sampleDraftInput(), sampleDraftInput()],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['items', 1, 'clientChangeId']);
  });

  it('rejects items missing clientChangeId', () => {
    const { clientChangeId: _omitted, ...withoutId } = sampleDraftInput();
    expect(PostChangesRequestSchema.safeParse({ items: [withoutId] }).success).toBe(false);
  });
});

describe('GET /changes/pending schemas', () => {
  it('coerces query strings', () => {
    expect(
      PendingQuerySchema.parse({
        limit: '10',
        workspaceRoot: '/work/app',
        claim: 'true',
        includeClaimed: 'false',
      }),
    ).toEqual({ limit: 10, workspaceRoot: '/work/app', claim: true, includeClaimed: false });
    expect(PendingQuerySchema.parse({})).toEqual({});
  });

  it('rejects invalid limit and boolean strings', () => {
    expect(PendingQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(PendingQuerySchema.safeParse({ limit: 'abc' }).success).toBe(false);
    expect(PendingQuerySchema.safeParse({ claim: 'yes' }).success).toBe(false);
  });

  it('accepts response with optional warnings', () => {
    expect(
      PendingResponseSchema.safeParse({
        changes: [samplePendingChange()],
        warnings: [{ code: 'workspace-root-not-provided', message: 'all projects' }],
      }).success,
    ).toBe(true);
  });
});

describe('applied / release schemas', () => {
  it('allows empty ids (no-op)', () => {
    expect(AppliedRequestSchema.safeParse({ ids: [] }).success).toBe(true);
    expect(
      AppliedRequestSchema.safeParse({ ids: [], skipped: [{ id: 'a', reason: 'r' }] }).success,
    ).toBe(true);
    expect(ReleaseRequestSchema.safeParse({ ids: [] }).success).toBe(true);
  });

  it('rejects malformed requests and responses', () => {
    expect(AppliedRequestSchema.safeParse({}).success).toBe(false);
    expect(AppliedRequestSchema.safeParse({ ids: [], skipped: [{ id: 'a' }] }).success).toBe(false);
    expect(AppliedResponseSchema.safeParse({ appliedIds: [], skippedIds: [] }).success).toBe(false);
    expect(ReleaseResponseSchema.safeParse({ releasedIds: [], notFoundIds: [] }).success).toBe(
      true,
    );
  });
});

describe('misc endpoint schemas', () => {
  it('validates health response', () => {
    expect(
      HealthResponseSchema.safeParse({
        ok: true,
        version: '0.1.0',
        pendingCount: 0,
        claimedCount: 0,
      }).success,
    ).toBe(true);
    expect(
      HealthResponseSchema.safeParse({
        ok: true,
        version: '0.1.0',
        pendingCount: -1,
        claimedCount: 0,
      }).success,
    ).toBe(false);
  });

  it('splits GET /changes ids', () => {
    expect(GetChangesQuerySchema.parse({ ids: 'a,b,,c' })).toEqual({ ids: ['a', 'b', 'c'] });
    expect(GetChangesQuerySchema.safeParse({}).success).toBe(false);
  });

  it('validates project root request', () => {
    expect(
      PutProjectRootRequestSchema.safeParse({ origin: 'http://localhost:3000', projectRoot: '/a' })
        .success,
    ).toBe(true);
    expect(PutProjectRootRequestSchema.safeParse({ origin: 'x' }).success).toBe(false);
  });

  it('validates error bodies', () => {
    expect(
      InvalidRequestErrorSchema.safeParse({ error: 'invalid-request', issues: [] }).success,
    ).toBe(true);
    expect(
      UnauthorizedErrorSchema.safeParse({ error: 'unauthorized', repairRequired: true }).success,
    ).toBe(true);
    expect(
      UnauthorizedErrorSchema.safeParse({ error: 'unauthorized', repairRequired: false }).success,
    ).toBe(false);
    expect(ForbiddenErrorSchema.safeParse({ error: 'forbidden' }).success).toBe(true);
  });
});
