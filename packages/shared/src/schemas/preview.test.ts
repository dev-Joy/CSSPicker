import { describe, expect, it } from 'vitest';
import {
  ClearPreviewArgsSchema,
  ConflictErrorSchema,
  GetPreviewResponseSchema,
  GetPreviewsQuerySchema,
  GetPreviewsResponseSchema,
  GetPreviewStatusArgsSchema,
  NotFoundErrorSchema,
  PostPreviewDecisionRequestSchema,
  PostPreviewDecisionResponseSchema,
  PostPreviewRequestSchema,
  PostPreviewResponseSchema,
  PostPreviewsClearRequestSchema,
  PostPreviewsClearResponseSchema,
  PreviewPatchSchema,
  PreviewSessionSchema,
  PreviewStylesArgsSchema,
  WsServerEventSchema,
} from '../index.js';

const sampleVariant = (variantId: string, label: string) => ({
  variantId,
  label,
  patches: [
    {
      target: { kind: 'selector' as const, cssSelector: '.card' },
      declarations: [{ property: 'box-shadow', value: '0 4px 12px rgba(0,0,0,0.08)' }],
    },
  ],
});

const sampleSession = () => ({
  previewId: 'prev-1',
  title: '카드 그림자 시안',
  workspaceRoot: '/Users/dev/app',
  tabId: 12,
  origin: 'http://127.0.0.1:5173',
  variants: [sampleVariant('v1', '안 1'), sampleVariant('v2', '안 2')],
  activeVariantId: 'v1',
  status: 'active' as const,
  createdAt: '2026-12-15T06:00:00.000Z',
  updatedAt: '2026-12-15T06:00:00.000Z',
  expiresAt: '2026-12-15T06:30:00.000Z',
});

describe('Preview schemas', () => {
  it('validates PreviewPatchSchema with declarations or rawCss and rejects empty patches', () => {
    const withDecl = PreviewPatchSchema.parse({
      target: { kind: 'change', changeId: 'chg-1' },
      pseudo: ':hover',
      declarations: [{ property: 'opacity', value: '0.9' }],
    });
    expect(withDecl.declarations).toHaveLength(1);

    const withRaw = PreviewPatchSchema.parse({
      target: { kind: 'selector', cssSelector: '.btn' },
      rawCss: 'border-radius: 8px;',
    });
    expect(withRaw.declarations).toEqual([]);

    expect(
      PreviewPatchSchema.safeParse({
        target: { kind: 'selector', cssSelector: '.btn' },
        declarations: [],
        rawCss: '   ',
      }).success,
    ).toBe(false);
  });

  it('validates PostPreviewRequestSchema and rejects duplicate variantId or unknown activeVariantId', () => {
    const valid = PostPreviewRequestSchema.parse({
      title: '버튼 그림자',
      variants: [sampleVariant('v1', '안 1'), sampleVariant('v2', '안 2')],
      activeVariantId: 'v2',
    });
    expect(valid.activeVariantId).toBe('v2');

    const dup = PostPreviewRequestSchema.safeParse({
      title: '중복 시안',
      variants: [sampleVariant('v1', '안 1'), sampleVariant('v1', '안 2')],
    });
    expect(dup.success).toBe(false);

    const missingActive = PostPreviewRequestSchema.safeParse({
      title: '없는 시안',
      variants: [sampleVariant('v1', '안 1')],
      activeVariantId: 'v99',
    });
    expect(missingActive.success).toBe(false);
  });

  it('validates PostPreviewDecisionRequestSchema rules for select and revise', () => {
    expect(
      PostPreviewDecisionRequestSchema.safeParse({ action: 'select', variantId: 'v2' }).success,
    ).toBe(true);
    expect(PostPreviewDecisionRequestSchema.safeParse({ action: 'select' }).success).toBe(false);

    expect(PostPreviewDecisionRequestSchema.safeParse({ action: 'approve' }).success).toBe(true);
    expect(PostPreviewDecisionRequestSchema.safeParse({ action: 'reject' }).success).toBe(true);

    expect(
      PostPreviewDecisionRequestSchema.safeParse({
        action: 'revise',
        feedback: '그림자를 조금 더 연하게',
      }).success,
    ).toBe(true);
    expect(
      PostPreviewDecisionRequestSchema.safeParse({ action: 'revise', feedback: '   ' }).success,
    ).toBe(false);
    expect(PostPreviewDecisionRequestSchema.safeParse({ action: 'revise' }).success).toBe(false);
  });

  it('validates preview HTTP response, query, error, and MCP arg schemas', () => {
    const session = sampleSession();
    expect(PreviewSessionSchema.parse(session).previewId).toBe('prev-1');
    expect(PostPreviewResponseSchema.parse({ preview: session }).preview.previewId).toBe('prev-1');
    expect(GetPreviewResponseSchema.parse({ preview: session }).preview.previewId).toBe('prev-1');
    expect(GetPreviewsResponseSchema.parse({ previews: [session] }).previews).toHaveLength(1);
    expect(PostPreviewDecisionResponseSchema.parse({ preview: session }).preview.status).toBe(
      'active',
    );

    const query = GetPreviewsQuerySchema.parse({
      status: 'approved',
      workspaceRoot: '/Users/dev/app',
      includeClosed: 'true',
    });
    expect(query.includeClosed).toBe(true);

    expect(PostPreviewsClearRequestSchema.parse({ previewIds: ['prev-1'] }).previewIds).toEqual([
      'prev-1',
    ]);
    expect(
      PostPreviewsClearResponseSchema.parse({ clearedIds: ['prev-1'], notFoundIds: [] }).clearedIds,
    ).toEqual(['prev-1']);

    expect(NotFoundErrorSchema.parse({ error: 'not-found' }).error).toBe('not-found');
    expect(ConflictErrorSchema.parse({ error: 'conflict', message: 'already closed' }).error).toBe(
      'conflict',
    );

    expect(
      PreviewStylesArgsSchema.parse({
        title: '시안',
        variants: [sampleVariant('v1', '안 1')],
      }).variants,
    ).toHaveLength(1);
    expect(
      GetPreviewStatusArgsSchema.parse({ previewId: 'prev-1', includeClosed: true }).previewId,
    ).toBe('prev-1');
    expect(ClearPreviewArgsSchema.parse({}).previewIds).toBeUndefined();
  });

  it('validates all 4 preview WS server events', () => {
    expect(
      WsServerEventSchema.parse({
        type: 'preview:created',
        payload: { previewId: 'prev-1', tabId: 3 },
      }).type,
    ).toBe('preview:created');
    expect(
      WsServerEventSchema.parse({
        type: 'preview:updated',
        payload: { previewId: 'prev-1', activeVariantId: 'v2' },
      }).type,
    ).toBe('preview:updated');
    expect(
      WsServerEventSchema.parse({
        type: 'preview:decided',
        payload: { previewId: 'prev-1', status: 'approved', approvedVariantId: 'v2', tabId: 3 },
      }).type,
    ).toBe('preview:decided');
    expect(
      WsServerEventSchema.parse({
        type: 'preview:cleared',
        payload: { previewIds: ['prev-1'] },
      }).type,
    ).toBe('preview:cleared');
  });
});
