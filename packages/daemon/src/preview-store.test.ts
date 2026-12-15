import { describe, expect, it } from 'vitest';
import {
  MAX_PREVIEW_SESSIONS,
  PREVIEW_SESSION_TTL_MS,
  type PostPreviewRequest,
  type WsServerEvent,
} from '@csspicker/shared';
import { createPreviewStore } from './preview-store.js';

const sampleRequest = (overrides: Partial<PostPreviewRequest> = {}): PostPreviewRequest => ({
  title: 'Soft shadow options',
  variants: [
    {
      variantId: 'v1',
      label: 'Option 1',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 2px 8px rgba(0, 0, 0, 0.08)' }],
        },
      ],
    },
    {
      variantId: 'v2',
      label: 'Option 2',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 8px 24px rgba(0, 0, 0, 0.14)' }],
        },
      ],
    },
  ],
  ...overrides,
});

describe('createPreviewStore', () => {
  it('creates a session with default activeVariantId, TTL, and emits preview:created', () => {
    let now = 1_700_000_000_000;
    let seq = 0;
    const events: WsServerEvent[] = [];
    const store = createPreviewStore({
      now: () => now,
      randomUUID: () => `preview-${++seq}`,
      emit: (event) => events.push(event),
    });

    const created = store.create(
      sampleRequest({ workspaceRoot: '/work/app', tabId: 42, origin: 'http://localhost:5173' }),
    );
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    expect(created.preview).toMatchObject({
      previewId: 'preview-1',
      title: 'Soft shadow options',
      workspaceRoot: '/work/app',
      tabId: 42,
      origin: 'http://localhost:5173',
      activeVariantId: 'v1',
      status: 'active',
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + PREVIEW_SESSION_TTL_MS).toISOString(),
    });
    expect(store.get('preview-1')).toEqual(created.preview);
    expect(events).toEqual([
      { type: 'preview:created', payload: { previewId: 'preview-1', tabId: 42 } },
    ]);

    now += 1_000;
    const withExplicitVariant = store.create(sampleRequest({ activeVariantId: 'v2' }));
    expect(withExplicitVariant.ok && withExplicitVariant.preview.activeVariantId).toBe('v2');
    expect(events[1]).toEqual({ type: 'preview:created', payload: { previewId: 'preview-2' } });
  });

  it('enforces maxSessions limit (default 20) over open (active/approved) sessions', () => {
    let seq = 0;
    const store = createPreviewStore({
      now: () => 1_700_000_000_000,
      randomUUID: () => `p-${++seq}`,
      emit: () => {},
    });

    for (let i = 0; i < MAX_PREVIEW_SESSIONS; i += 1) {
      const res = store.create(sampleRequest());
      expect(res.ok).toBe(true);
    }
    // Approve one: still counts toward open limit.
    expect(store.decide('p-1', { action: 'approve' }).ok).toBe(true);

    const overflow = store.create(sampleRequest());
    expect(overflow).toEqual({ ok: false, reason: 'queue-full', retryAfterMs: 5_000 });

    // Rejecting or clearing frees a slot.
    expect(store.decide('p-2', { action: 'reject' }).ok).toBe(true);
    const afterReject = store.create(sampleRequest());
    expect(afterReject.ok).toBe(true);
  });

  it('handles decide actions (select, approve, reject, revise) and emits WS events', () => {
    let now = 1_700_000_000_000;
    let seq = 0;
    const events: WsServerEvent[] = [];
    const store = createPreviewStore({
      now: () => now,
      randomUUID: () => `p-${++seq}`,
      emit: (event) => events.push(event),
    });

    const first = store.create(sampleRequest({ tabId: 7 }));
    expect(first.ok).toBe(true);

    expect(store.decide('missing', { action: 'reject' })).toEqual({
      ok: false,
      reason: 'not-found',
    });
    expect(store.decide('p-1', { action: 'select', variantId: 'nope' })).toEqual({
      ok: false,
      reason: 'invalid-variant',
    });
    expect(store.decide('p-1', { action: 'approve', variantId: 'nope' })).toEqual({
      ok: false,
      reason: 'invalid-variant',
    });

    now += 1_000;
    const selected = store.decide('p-1', { action: 'select', variantId: 'v2' });
    expect(selected.ok && selected.preview.activeVariantId).toBe('v2');
    expect(events.at(-1)).toEqual({
      type: 'preview:updated',
      payload: { previewId: 'p-1', activeVariantId: 'v2', tabId: 7 },
    });

    now += 1_000;
    const approved = store.decide('p-1', { action: 'approve' });
    expect(approved.ok && approved.preview).toMatchObject({
      status: 'approved',
      approvedVariantId: 'v2',
      activeVariantId: 'v2',
    });
    expect(events.at(-1)).toEqual({
      type: 'preview:decided',
      payload: { previewId: 'p-1', status: 'approved', approvedVariantId: 'v2', tabId: 7 },
    });

    store.create(sampleRequest());
    const rejected = store.decide('p-2', { action: 'reject' });
    expect(rejected.ok && rejected.preview.status).toBe('rejected');
    expect(events.at(-1)).toEqual({
      type: 'preview:decided',
      payload: { previewId: 'p-2', status: 'rejected' },
    });

    store.create(sampleRequest());
    const revised = store.decide('p-3', { action: 'revise', feedback: 'Make shadow softer' });
    expect(revised.ok && revised.preview).toMatchObject({
      status: 'rejected',
      feedback: 'Make shadow softer',
    });
    expect(events.at(-1)).toEqual({
      type: 'preview:decided',
      payload: { previewId: 'p-3', status: 'rejected' },
    });
  });

  it('returns conflict when deciding a cleared or expired session', () => {
    let now = 1_700_000_000_000;
    let seq = 0;
    const store = createPreviewStore({
      now: () => now,
      randomUUID: () => `p-${++seq}`,
      emit: () => {},
      ttlMs: 1_000,
    });

    store.create(sampleRequest());
    store.create(sampleRequest());

    store.clear(['p-1']);
    expect(store.decide('p-1', { action: 'approve' })).toEqual({ ok: false, reason: 'conflict' });

    now += 1_000;
    store.sweep();
    expect(store.get('p-2')?.status).toBe('expired');
    expect(store.decide('p-2', { action: 'reject' })).toEqual({ ok: false, reason: 'conflict' });
  });

  it('lists sessions with includeClosed, status, and workspaceRoot filters', () => {
    let seq = 0;
    const store = createPreviewStore({
      now: () => 1_700_000_000_000,
      randomUUID: () => `p-${++seq}`,
      emit: () => {},
    });

    store.create(sampleRequest({ workspaceRoot: '/ws/a' }));
    store.create(sampleRequest({ workspaceRoot: '/ws/b' }));
    store.create(sampleRequest({ workspaceRoot: '/ws/a' }));
    store.decide('p-2', { action: 'approve' });
    store.decide('p-3', { action: 'reject' });

    expect(store.list({}).map((s) => s.previewId)).toEqual(['p-1', 'p-2']);
    expect(store.list({ workspaceRoot: '/ws/a' }).map((s) => s.previewId)).toEqual(['p-1']);
    expect(store.list({ status: 'approved' }).map((s) => s.previewId)).toEqual(['p-2']);
    expect(store.list({ includeClosed: true }).map((s) => s.previewId)).toEqual([
      'p-1',
      'p-2',
      'p-3',
    ]);
    expect(store.list({ includeClosed: true, status: 'rejected' }).map((s) => s.previewId)).toEqual(
      ['p-3'],
    );
  });

  it('clears specific or all open sessions and sweeps expired sessions with preview:cleared', () => {
    let now = 1_700_000_000_000;
    let seq = 0;
    const events: WsServerEvent[] = [];
    const store = createPreviewStore({
      now: () => now,
      randomUUID: () => `p-${++seq}`,
      emit: (event) => events.push(event),
      ttlMs: 5_000,
    });

    store.create(sampleRequest());
    store.create(sampleRequest());
    store.create(sampleRequest());
    store.decide('p-2', { action: 'approve' });
    store.decide('p-3', { action: 'reject' });
    events.length = 0;

    // Clear specific including rejected and missing
    const specific = store.clear(['p-3', 'missing']);
    expect(specific).toEqual({ clearedIds: ['p-3'], notFoundIds: ['missing'] });
    expect(events).toEqual([{ type: 'preview:cleared', payload: { previewIds: ['p-3'] } }]);

    // Idempotent second clear on already cleared id
    events.length = 0;
    expect(store.clear(['p-3'])).toEqual({ clearedIds: [], notFoundIds: ['p-3'] });
    expect(events).toEqual([]);

    // Clear all open (active + approved)
    const allOpen = store.clear();
    expect(allOpen).toEqual({ clearedIds: ['p-1', 'p-2'], notFoundIds: [] });
    expect(events).toEqual([{ type: 'preview:cleared', payload: { previewIds: ['p-1', 'p-2'] } }]);

    // Sweep expired
    events.length = 0;
    store.create(sampleRequest());
    events.length = 0;
    now += 4_999;
    store.sweep();
    expect(store.get('p-4')?.status).toBe('active');
    expect(events).toEqual([]);

    now += 1;
    store.sweep();
    expect(store.get('p-4')?.status).toBe('expired');
    expect(events).toEqual([{ type: 'preview:cleared', payload: { previewIds: ['p-4'] } }]);
  });
});
