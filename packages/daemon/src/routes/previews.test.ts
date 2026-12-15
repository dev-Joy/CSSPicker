import { afterEach, describe, expect, it } from 'vitest';
import {
  ConflictErrorSchema,
  ForbiddenErrorSchema,
  GetPreviewResponseSchema,
  GetPreviewsResponseSchema,
  InvalidRequestErrorSchema,
  MAX_PREVIEW_SESSIONS,
  NotFoundErrorSchema,
  PostPreviewDecisionResponseSchema,
  PostPreviewResponseSchema,
  PostPreviewsClearResponseSchema,
  TooManyRequestsErrorSchema,
  type PostPreviewRequestInput,
} from '@csspicker/shared';
import {
  EXTENSION_ORIGIN,
  startTestDaemon,
  type TestDaemon,
  type WsClient,
} from '../testing/daemon-harness.js';

const previewBody = (
  overrides: Partial<PostPreviewRequestInput> = {},
): PostPreviewRequestInput => ({
  title: 'Card elevation preview',
  variants: [
    {
      variantId: 'v1',
      label: 'Subtle',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 2px 6px rgba(0, 0, 0, 0.08)' }],
        },
      ],
    },
    {
      variantId: 'v2',
      label: 'Elevated',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          rawCss: 'box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);',
        },
      ],
    },
  ],
  ...overrides,
});

describe('/previews* routes (INT-20261215-143721)', () => {
  const daemons: TestDaemon[] = [];
  const sockets: WsClient[] = [];

  afterEach(async () => {
    sockets.splice(0).forEach((ws) => ws.close());
    await Promise.all(daemons.splice(0).map((daemon) => daemon.stop()));
  });

  const start = async (): Promise<TestDaemon> => {
    const daemon = await startTestDaemon();
    daemons.push(daemon);
    return daemon;
  };

  it('supports create → list → get → decide (select/approve/revise) → clear with WS broadcast', async () => {
    const daemon = await start();
    const ws = await daemon.connectWs();
    sockets.push(ws);

    const createdRes = await daemon.json(
      'POST',
      '/previews',
      previewBody({ workspaceRoot: '/work/app', tabId: 12 }),
    );
    expect(createdRes.status).toBe(200);
    const { preview } = PostPreviewResponseSchema.parse(createdRes.json());
    expect(preview.status).toBe('active');
    expect(preview.activeVariantId).toBe('v1');
    await ws.waitFor(
      (event) =>
        event.type === 'preview:created' &&
        event.payload.previewId === preview.previewId &&
        event.payload.tabId === 12,
    );

    const listRes = await daemon.json('GET', '/previews?workspaceRoot=%2Fwork%2Fapp');
    expect(listRes.status).toBe(200);
    expect(GetPreviewsResponseSchema.parse(listRes.json()).previews).toHaveLength(1);

    const getRes = await daemon.json(
      'GET',
      `/previews/${encodeURIComponent(preview.previewId)}`,
      undefined,
      {
        Origin: EXTENSION_ORIGIN,
      },
    );
    expect(getRes.status).toBe(200);
    expect(GetPreviewResponseSchema.parse(getRes.json()).preview.previewId).toBe(preview.previewId);

    const missingRes = await daemon.json('GET', '/previews/does-not-exist');
    expect(missingRes.status).toBe(404);
    expect(NotFoundErrorSchema.parse(missingRes.json())).toEqual({ error: 'not-found' });

    const selectRes = await daemon.json(
      'POST',
      `/previews/${encodeURIComponent(preview.previewId)}/decision`,
      { action: 'select', variantId: 'v2' },
      { Origin: EXTENSION_ORIGIN },
    );
    expect(selectRes.status).toBe(200);
    expect(PostPreviewDecisionResponseSchema.parse(selectRes.json()).preview.activeVariantId).toBe(
      'v2',
    );
    await ws.waitFor(
      (event) =>
        event.type === 'preview:updated' &&
        event.payload.previewId === preview.previewId &&
        event.payload.activeVariantId === 'v2',
    );

    const approveRes = await daemon.json(
      'POST',
      `/previews/${encodeURIComponent(preview.previewId)}/decision`,
      { action: 'approve' },
      { Origin: EXTENSION_ORIGIN },
    );
    expect(approveRes.status).toBe(200);
    const approved = PostPreviewDecisionResponseSchema.parse(approveRes.json()).preview;
    expect(approved.status).toBe('approved');
    expect(approved.approvedVariantId).toBe('v2');
    await ws.waitFor(
      (event) =>
        event.type === 'preview:decided' &&
        event.payload.previewId === preview.previewId &&
        event.payload.status === 'approved' &&
        event.payload.approvedVariantId === 'v2',
    );

    // Clear with empty body clears all open previews
    const clearRes = await daemon.request({ method: 'POST', path: '/previews/clear' });
    expect(clearRes.status).toBe(200);
    expect(PostPreviewsClearResponseSchema.parse(clearRes.json())).toEqual({
      clearedIds: [preview.previewId],
      notFoundIds: [],
    });
    await ws.waitFor(
      (event) =>
        event.type === 'preview:cleared' && event.payload.previewIds.includes(preview.previewId),
    );

    // Deciding a closed preview returns 409 conflict
    const afterClear = await daemon.json(
      'POST',
      `/previews/${encodeURIComponent(preview.previewId)}/decision`,
      { action: 'reject' },
      { Origin: EXTENSION_ORIGIN },
    );
    expect(afterClear.status).toBe(409);
    expect(ConflictErrorSchema.parse(afterClear.json()).error).toBe('conflict');
  });

  it('enforces AuthClient boundaries: extension cannot POST /previews, mcp cannot POST /previews/:id/decision (AC-03)', async () => {
    const daemon = await start();

    const extCreate = await daemon.json('POST', '/previews', previewBody(), {
      Origin: EXTENSION_ORIGIN,
    });
    expect(extCreate.status).toBe(403);
    expect(ForbiddenErrorSchema.parse(extCreate.json())).toEqual({ error: 'forbidden' });

    const created = PostPreviewResponseSchema.parse(
      (await daemon.json('POST', '/previews', previewBody())).json(),
    ).preview;

    const mcpDecide = await daemon.json(
      'POST',
      `/previews/${encodeURIComponent(created.previewId)}/decision`,
      { action: 'approve' },
    );
    expect(mcpDecide.status).toBe(403);
    expect(ForbiddenErrorSchema.parse(mcpDecide.json())).toEqual({ error: 'forbidden' });
  });

  it('rejects unsafe CSS declarations and rawCss with 400 invalid-request (AC-02)', async () => {
    const daemon = await start();

    const badDecl = await daemon.json(
      'POST',
      '/previews',
      previewBody({
        variants: [
          {
            variantId: 'v1',
            label: 'Bad decl',
            patches: [
              {
                target: { kind: 'selector', cssSelector: '.card' },
                declarations: [
                  { property: 'background', value: 'url(https://evil.example/a.png)' },
                ],
              },
            ],
          },
        ],
      }),
    );
    expect(badDecl.status).toBe(400);
    expect(InvalidRequestErrorSchema.parse(badDecl.json()).issues.length).toBeGreaterThan(0);

    const badRawCss = await daemon.json(
      'POST',
      '/previews',
      previewBody({
        variants: [
          {
            variantId: 'v1',
            label: 'Bad rawCss',
            patches: [
              {
                target: { kind: 'selector', cssSelector: '.card' },
                rawCss: 'color: red; } body { display: none;',
              },
            ],
          },
        ],
      }),
    );
    expect(badRawCss.status).toBe(400);
    expect(InvalidRequestErrorSchema.parse(badRawCss.json()).issues.length).toBeGreaterThan(0);
  });

  it('returns 400 on unknown variantId in decision and 429 queue-full when exceeding max sessions', async () => {
    const daemon = await start();

    const first = PostPreviewResponseSchema.parse(
      (await daemon.json('POST', '/previews', previewBody())).json(),
    ).preview;

    const badVariant = await daemon.json(
      'POST',
      `/previews/${encodeURIComponent(first.previewId)}/decision`,
      { action: 'select', variantId: 'non-existent' },
      { Origin: EXTENSION_ORIGIN },
    );
    expect(badVariant.status).toBe(400);
    expect(InvalidRequestErrorSchema.parse(badVariant.json()).error).toBe('invalid-request');

    for (let i = 1; i < MAX_PREVIEW_SESSIONS; i += 1) {
      const res = await daemon.json('POST', '/previews', previewBody());
      expect(res.status).toBe(200);
    }

    const overflow = await daemon.json('POST', '/previews', previewBody());
    expect(overflow.status).toBe(429);
    expect(TooManyRequestsErrorSchema.parse(overflow.json())).toEqual({
      error: 'too-many-requests',
      reason: 'queue-full',
      retryAfterMs: 5_000,
    });
  });
});
