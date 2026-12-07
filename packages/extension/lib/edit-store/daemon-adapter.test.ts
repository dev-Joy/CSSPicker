import { describe, expect, it, vi } from 'vitest';
import { createDaemonAdapter } from './daemon-adapter';
import type { RuntimeSend } from '../messages/runtime';

// FR-10 · AC-10 — 서비스워커 경유 데몬 응답의 400/429 분기(자동 재시도 없음).

const runtimeWith = (response: unknown): RuntimeSend => ({
  sendMessage: vi.fn(async () => response),
});

describe('createDaemonAdapter error mapping', () => {
  it('maps a structured 429 body to rate_limited', async () => {
    const adapter = createDaemonAdapter(
      runtimeWith({
        kind: 'error',
        status: 429,
        data: { error: 'too-many-requests', reason: 'queue-full', retryAfterMs: 5_000 },
      }),
    );
    await expect(adapter.postChanges([])).resolves.toEqual({
      kind: 'rate_limited',
      reason: 'queue-full',
      retryAfterMs: 5_000,
    });
  });

  it('falls back to network for an unstructured 429 body', async () => {
    const adapter = createDaemonAdapter(
      runtimeWith({ kind: 'error', status: 429, data: { error: 'too-many-requests' } }),
    );
    await expect(adapter.postChanges([])).resolves.toEqual({ kind: 'network' });
  });

  it('keeps the 400 issues summary as invalid', async () => {
    const adapter = createDaemonAdapter(
      runtimeWith({
        kind: 'error',
        status: 400,
        data: {
          error: 'invalid-request',
          issues: [{ code: 'too_big', path: ['items'], message: 'Too many items' }],
        },
      }),
    );
    await expect(adapter.postChanges([])).resolves.toEqual({
      kind: 'invalid',
      issues: ['items: Too many items'],
    });
  });
});
