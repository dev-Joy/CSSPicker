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

// INT-20261215-140846 — Headless 실행기 라우트(GET/PUT /agents, /runs) envelope 분류.
const RUN = {
  runId: 'run-1',
  agentId: 'claude',
  status: 'running',
  projectRoot: '/work/app',
  changeIds: ['c1'],
  startedAt: '2026-12-16T00:00:00.000Z',
  finishedAt: null,
  exitCode: null,
  errorMessage: null,
} as const;

describe('createDaemonAdapter headless runner routes', () => {
  it('sends PUT /agents/config with the preference body', async () => {
    const runtime = runtimeWith({
      kind: 'ok',
      status: 200,
      data: { preference: 'gemini', activeAgentId: 'gemini' },
    });
    const adapter = createDaemonAdapter(runtime);
    await expect(adapter.updateAgentConfig('gemini')).resolves.toEqual({
      kind: 'ok',
      response: { preference: 'gemini', activeAgentId: 'gemini' },
    });
    expect(runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        path: '/agents/config',
        method: 'PUT',
        body: { preference: 'gemini' },
      }),
    );
  });

  it('requests a refreshed agent list and parses the response', async () => {
    const runtime = runtimeWith({
      kind: 'ok',
      status: 200,
      data: {
        agents: [
          {
            id: 'claude',
            displayName: 'Claude Code',
            available: true,
            version: '2.0.0',
            binaryPath: '~/bin/claude',
            reason: null,
          },
        ],
        preference: 'auto',
        activeAgentId: 'claude',
      },
    });
    const outcome = await createDaemonAdapter(runtime).getAgents(true);
    expect(outcome.kind).toBe('ok');
    expect(runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/agents?refresh=1', method: 'GET' }),
    );
  });

  it('maps POST /runs 202 to ok and a structured 409 to run-error', async () => {
    await expect(
      createDaemonAdapter(runtimeWith({ kind: 'ok', status: 202, data: { run: RUN } })).startRun({
        changeIds: ['c1'],
      }),
    ).resolves.toEqual({ kind: 'ok', run: RUN });

    const conflict = {
      error: 'run-already-active',
      message: 'A run is already active',
      activeRunId: 'run-0',
    };
    await expect(
      createDaemonAdapter(runtimeWith({ kind: 'error', status: 409, data: conflict })).startRun({
        changeIds: ['c1'],
      }),
    ).resolves.toEqual({ kind: 'run-error', error: conflict });
  });

  it('maps 401 to pairing-required and an unstructured 403 to network', async () => {
    await expect(
      createDaemonAdapter(
        runtimeWith({ kind: 'error', status: 401, data: { error: 'unauthorized' } }),
      ).cancelRun('run-1'),
    ).resolves.toEqual({ kind: 'pairing-required' });
    await expect(
      createDaemonAdapter(
        runtimeWith({ kind: 'error', status: 403, data: { error: 'forbidden' } }),
      ).startRun({ changeIds: ['c1'] }),
    ).resolves.toEqual({ kind: 'network' });
  });

  it('parses GET /runs/:runId with logs and posts cancel to the encoded path', async () => {
    const entry = { seq: 0, stream: 'stdout', text: 'hi', timestamp: '2026-12-16T00:00:01.000Z' };
    await expect(
      createDaemonAdapter(
        runtimeWith({ kind: 'ok', status: 200, data: { run: RUN, logs: [entry] } }),
      ).getRun('run-1'),
    ).resolves.toEqual({ kind: 'ok', response: { run: RUN, logs: [entry] } });

    const runtime = runtimeWith({
      kind: 'ok',
      status: 200,
      data: { run: { ...RUN, status: 'cancelled' } },
    });
    await createDaemonAdapter(runtime).cancelRun('run/1');
    expect(runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/runs/run%2F1/cancel', method: 'POST' }),
    );
  });
});
