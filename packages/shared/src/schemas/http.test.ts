import { describe, expect, it } from 'vitest';
import { MAX_ITEMS_PER_REQUEST, MAX_NOTE_LENGTH, MAX_RAW_CSS_LENGTH } from '../constants.js';
import {
  CLIENT_CHANGE_ID_A,
  CLIENT_CHANGE_ID_B,
  sampleDraftInput,
  samplePendingChange,
} from '../testing/fixtures.js';
import {
  AppliedRequestSchema,
  AppliedResponseSchema,
  BindProjectRootRequestSchema,
  BindProjectRootResponseSchema,
  ClaimRequestSchema,
  ClaimResponseSchema,
  ClaimTokenMismatchErrorSchema,
  ForbiddenErrorSchema,
  GetChangesQuerySchema,
  HealthResponseSchema,
  InvalidRequestErrorSchema,
  PairCodeResponseSchema,
  PendingQuerySchema,
  PendingResponseSchema,
  PostChangesRequestSchema,
  PostChangesResponseSchema,
  ProjectRootCandidatesQuerySchema,
  ProjectRootCandidatesResponseSchema,
  PutProjectRootRequestSchema,
  ReleaseRequestSchema,
  ReleaseResponseSchema,
  RenewRequestSchema,
  RenewResponseSchema,
  TOO_MANY_REQUESTS_REASONS,
  TooManyRequestsErrorSchema,
  UnauthorizedErrorSchema,
} from './http.js';
import {
  isDomMovePendingChangeDraftInput,
  isTextChangePendingChangeDraftInput,
} from './pending-change.js';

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

  it('enforces the items cap at 100/101 (INT-20261206-130548 AC-04)', () => {
    const items = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        sampleDraftInput({
          clientChangeId: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
        }),
      );
    expect(
      PostChangesRequestSchema.safeParse({ items: items(MAX_ITEMS_PER_REQUEST) }).success,
    ).toBe(true);
    const overflow = PostChangesRequestSchema.safeParse({
      items: items(MAX_ITEMS_PER_REQUEST + 1),
    });
    expect(overflow.success).toBe(false);
    expect(overflow.error?.issues[0]?.path).toEqual(['items']);
  });

  it('enforces note/rawCss caps at 65536/65537 (INT-20261206-130548 AC-04)', () => {
    for (const field of ['note', 'rawCss'] as const) {
      const limit = field === 'note' ? MAX_NOTE_LENGTH : MAX_RAW_CSS_LENGTH;
      expect(
        PostChangesRequestSchema.safeParse({
          items: [sampleDraftInput({ [field]: 'a'.repeat(limit) })],
        }).success,
      ).toBe(true);
      expect(
        PostChangesRequestSchema.safeParse({
          items: [sampleDraftInput({ [field]: 'a'.repeat(limit + 1) })],
        }).success,
      ).toBe(false);
    }
  });

  it('preserves styleProps on items and rejects an oversized sx (INT-20261211-140650)', () => {
    const styleProps = { componentName: 'Paper', variant: 'outlined', sx: { p: 2 } };
    const parsed = PostChangesRequestSchema.parse({
      items: [sampleDraftInput({ styleProps })],
    });
    const first = parsed.items[0];
    expect(
      first &&
        !isDomMovePendingChangeDraftInput(first) &&
        !isTextChangePendingChangeDraftInput(first)
        ? first.styleProps
        : undefined,
    ).toEqual(styleProps);
    expect(
      PostChangesRequestSchema.safeParse({
        items: [
          sampleDraftInput({
            styleProps: { componentName: 'Paper', sx: { a: 'x'.repeat(4_096) } },
          }),
        ],
      }).success,
    ).toBe(false);
  });
});

describe('429 Too Many Requests schema (INT-20261206-130548 §6.4.4)', () => {
  it('accepts queue-full, concurrency-limit and rate-limit reasons', () => {
    expect(TOO_MANY_REQUESTS_REASONS).toEqual(['queue-full', 'concurrency-limit', 'rate-limit']);
    for (const reason of TOO_MANY_REQUESTS_REASONS) {
      expect(
        TooManyRequestsErrorSchema.safeParse({
          error: 'too-many-requests',
          reason,
          retryAfterMs: 1_000,
        }).success,
      ).toBe(true);
    }
  });

  it('rejects unknown reasons, non-positive retryAfterMs and other error codes', () => {
    const cases = [
      { error: 'too-many-requests', reason: 'unknown', retryAfterMs: 1_000 },
      { error: 'too-many-requests', reason: 'queue-full', retryAfterMs: 0 },
      { error: 'too-many-requests', reason: 'queue-full', retryAfterMs: 1.5 },
      { error: 'invalid-request', reason: 'queue-full', retryAfterMs: 1_000 },
    ];
    for (const body of cases) {
      expect(TooManyRequestsErrorSchema.safeParse(body).success).toBe(false);
    }
  });
});

describe('GET /changes/pending schemas', () => {
  it('coerces query strings and drops the retired claim parameter', () => {
    expect(
      PendingQuerySchema.parse({
        limit: '10',
        workspaceRoot: '/work/app',
        includeClaimed: 'false',
      }),
    ).toEqual({ limit: 10, workspaceRoot: '/work/app', includeClaimed: false });
    expect(PendingQuerySchema.parse({})).toEqual({});
    expect(PendingQuerySchema.parse({ claim: 'true' })).toEqual({});
    expect(PendingQuerySchema.parse({ acceptKinds: 'text_change, , unknown_kind ' })).toEqual({
      acceptKinds: ['text_change', 'unknown_kind'],
    });
    expect(PendingQuerySchema.parse({ acceptKinds: ' , ' })).toEqual({ acceptKinds: [] });
  });

  it('rejects invalid limit and boolean strings', () => {
    expect(PendingQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(PendingQuerySchema.safeParse({ limit: 'abc' }).success).toBe(false);
    expect(PendingQuerySchema.safeParse({ includeClaimed: 'yes' }).success).toBe(false);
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

describe('POST /changes/claim schemas', () => {
  it('accepts required/optional fields', () => {
    expect(ClaimRequestSchema.safeParse({}).success).toBe(true);
    expect(
      ClaimRequestSchema.safeParse({
        ids: ['a'],
        limit: 5,
        workspaceRoot: '/work/app',
        consumerId: 'agent-1',
        acceptKinds: ['text_change', 'future_kind'],
      }).success,
    ).toBe(true);
    expect(ClaimRequestSchema.safeParse({ acceptKinds: 'text_change' }).success).toBe(false);
    expect(ClaimRequestSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(ClaimRequestSchema.safeParse({ ids: ['a'] }).success).toBe(true);
  });

  it('accepts a claim response with a datetime claimedAt and warnings', () => {
    const change = samplePendingChange({ status: 'claimed' });
    expect(
      ClaimResponseSchema.safeParse({
        claimed: [change],
        claimedAt: '2026-12-04T01:02:03.000Z',
      }).success,
    ).toBe(true);
    expect(
      ClaimResponseSchema.safeParse({
        claimed: [change],
        claimedAt: '2026-12-04T01:02:03.000Z',
        warnings: [{ code: 'workspace-root-not-provided', message: 'all projects' }],
      }).success,
    ).toBe(true);
    expect(
      ClaimResponseSchema.safeParse({ claimed: [change], claimedAt: 'yesterday' }).success,
    ).toBe(false);
  });

  it('accepts a claim response with or without claimToken (INT-20261206-185959)', () => {
    const change = samplePendingChange({ status: 'claimed' });
    expect(
      ClaimResponseSchema.safeParse({
        claimed: [change],
        claimedAt: '2026-12-04T01:02:03.000Z',
        claimToken: 'a'.repeat(64),
      }).success,
    ).toBe(true);
    expect(
      ClaimResponseSchema.safeParse({ claimed: [], claimedAt: '2026-12-04T01:02:03.000Z' }).success,
    ).toBe(true);
    expect(
      ClaimResponseSchema.safeParse({
        claimed: [change],
        claimedAt: '2026-12-04T01:02:03.000Z',
        claimToken: '',
      }).success,
    ).toBe(false);
  });

  it('validates the pair code response', () => {
    expect(
      PairCodeResponseSchema.safeParse({
        code: 'abc123',
        expiresAt: '2026-12-04T01:03:03.000Z',
      }).success,
    ).toBe(true);
    expect(PairCodeResponseSchema.safeParse({ code: 'abc123' }).success).toBe(false);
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

  it('accepts an optional claimToken on applied / release (INT-20261206-185959)', () => {
    expect(AppliedRequestSchema.safeParse({ ids: ['a'] }).success).toBe(true);
    expect(AppliedRequestSchema.safeParse({ ids: ['a'], claimToken: 't' }).success).toBe(true);
    expect(AppliedRequestSchema.safeParse({ ids: ['a'], claimToken: '' }).success).toBe(false);
    expect(ReleaseRequestSchema.safeParse({ ids: ['a'] }).success).toBe(true);
    expect(ReleaseRequestSchema.safeParse({ ids: ['a'], claimToken: 't' }).success).toBe(true);
    expect(ReleaseRequestSchema.safeParse({ ids: ['a'], claimToken: '' }).success).toBe(false);
  });
});

describe('POST /changes/renew schemas (INT-20261206-185959)', () => {
  it('requires at least one id and a non-empty claimToken', () => {
    expect(RenewRequestSchema.safeParse({ ids: ['a'], claimToken: 't' }).success).toBe(true);
    expect(RenewRequestSchema.safeParse({ ids: [], claimToken: 't' }).success).toBe(false);
    expect(RenewRequestSchema.safeParse({ ids: ['a'], claimToken: '' }).success).toBe(false);
    expect(RenewRequestSchema.safeParse({ ids: ['a'] }).success).toBe(false);
  });

  it('parses the renew response', () => {
    expect(
      RenewResponseSchema.safeParse({
        renewedIds: ['a'],
        notFoundIds: ['b'],
        claimedAt: '2026-12-04T01:02:03.000Z',
      }).success,
    ).toBe(true);
    expect(
      RenewResponseSchema.safeParse({ renewedIds: [], notFoundIds: [], claimedAt: 'now' }).success,
    ).toBe(false);
  });

  it('pins the claim-token-mismatch error literal', () => {
    expect(
      ClaimTokenMismatchErrorSchema.safeParse({ error: 'claim-token-mismatch', message: 'm' })
        .success,
    ).toBe(true);
    expect(
      ClaimTokenMismatchErrorSchema.safeParse({ error: 'forbidden', message: 'm' }).success,
    ).toBe(false);
  });
});

describe('misc endpoint schemas', () => {
  it('validates health response', () => {
    expect(
      HealthResponseSchema.safeParse({
        ok: true,
        service: 'csspicker-daemon',
        version: '0.1.0',
        pendingCount: 0,
        claimedCount: 0,
      }).success,
    ).toBe(true);
    expect(
      HealthResponseSchema.safeParse({
        ok: true,
        service: 'csspicker-daemon',
        version: '0.1.0',
        pendingCount: -1,
        claimedCount: 0,
      }).success,
    ).toBe(false);
  });

  it('rejects ok:false and a missing or wrong service identifier', () => {
    const base = { ok: true, service: 'csspicker-daemon', version: '0.1.0' };
    expect(
      HealthResponseSchema.safeParse({ ...base, ok: false, pendingCount: 0, claimedCount: 0 })
        .success,
    ).toBe(false);
    expect(
      HealthResponseSchema.safeParse({
        ...base,
        service: undefined,
        pendingCount: 0,
        claimedCount: 0,
      }).success,
    ).toBe(false);
    expect(
      HealthResponseSchema.safeParse({
        ...base,
        service: 'someone-else',
        pendingCount: 0,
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

  it('validates project root candidates query and response (INT-20261217-182318)', () => {
    expect(
      ProjectRootCandidatesQuerySchema.safeParse({ origin: 'http://127.0.0.1:5173' }).success,
    ).toBe(true);
    expect(ProjectRootCandidatesQuerySchema.safeParse({ origin: '' }).success).toBe(false);
    expect(ProjectRootCandidatesQuerySchema.safeParse({}).success).toBe(false);

    expect(
      ProjectRootCandidatesResponseSchema.safeParse({
        origin: 'http://127.0.0.1:5173',
        resolution: { source: 'unresolved' },
        candidates: [
          { projectRoot: '/work/app', source: 'page-hint-walkup', hint: 'src/App.tsx' },
          { projectRoot: '/work/other', source: 'port-process-cwd' },
        ],
      }).success,
    ).toBe(true);
    expect(
      ProjectRootCandidatesResponseSchema.safeParse({
        origin: 'https://example.com',
        resolution: { source: 'unresolved', reason: 'non-local-origin' },
        candidates: [],
      }).success,
    ).toBe(true);
    expect(
      ProjectRootCandidatesResponseSchema.safeParse({
        origin: 'http://127.0.0.1:5173',
        candidates: [],
      }).success,
    ).toBe(false);
    expect(
      ProjectRootCandidatesResponseSchema.safeParse({
        origin: 'http://127.0.0.1:5173',
        resolution: { source: 'cwd' },
        candidates: [],
      }).success,
    ).toBe(false);
  });

  it('validates project root bind request and response (INT-20261217-182318)', () => {
    expect(
      BindProjectRootRequestSchema.safeParse({
        origin: 'http://127.0.0.1:5173',
        projectRoot: '/work/app',
      }).success,
    ).toBe(true);
    expect(BindProjectRootRequestSchema.safeParse({ origin: 'x' }).success).toBe(false);
    expect(
      BindProjectRootResponseSchema.safeParse({
        binding: {
          origin: 'http://127.0.0.1:5173',
          projectRoot: '/work/app',
          source: 'manual-binding',
          updatedAt: '2026-12-17T00:00:00.000Z',
        },
      }).success,
    ).toBe(true);
    expect(
      BindProjectRootResponseSchema.safeParse({
        binding: {
          origin: 'http://127.0.0.1:5173',
          projectRoot: '/work/app',
          source: 'manual-binding',
          updatedAt: 'yesterday',
        },
      }).success,
    ).toBe(false);
    expect(BindProjectRootResponseSchema.safeParse({}).success).toBe(false);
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
