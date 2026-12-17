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

// INT-20261217-182318 — 프로젝트 루트 바인딩·후보 라우트 envelope·경로 인코딩(AC-13).
const ORIGIN = 'http://127.0.0.1:5173';
const ENCODED_ORIGIN = 'http%3A%2F%2F127.0.0.1%3A5173';
const BINDING = {
  origin: ORIGIN,
  projectRoot: '/repo',
  source: 'manual-binding' as const,
  updatedAt: '2026-12-17T00:00:00.000Z',
};
const CANDIDATES = {
  origin: ORIGIN,
  resolution: { source: 'unresolved' as const },
  candidates: [{ projectRoot: '/repo', source: 'page-hint-walkup' as const }],
};

describe('createDaemonAdapter project root routes', () => {
  it('sends GET /project-roots and parses the bindings response', async () => {
    const runtime = runtimeWith({ kind: 'ok', status: 200, data: { bindings: [BINDING] } });
    await expect(createDaemonAdapter(runtime).getProjectRoots()).resolves.toEqual({
      kind: 'ok',
      bindings: [BINDING],
    });
    expect(runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/project-roots', method: 'GET' }),
    );
  });

  it('encodes origin for GET /project-roots/candidates and DELETE /project-roots', async () => {
    const candidatesRuntime = runtimeWith({ kind: 'ok', status: 200, data: CANDIDATES });
    await expect(
      createDaemonAdapter(candidatesRuntime).getProjectRootCandidates(ORIGIN),
    ).resolves.toEqual({ kind: 'ok', ...CANDIDATES });
    expect(candidatesRuntime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        path: `/project-roots/candidates?origin=${ENCODED_ORIGIN}`,
        method: 'GET',
      }),
    );

    const deleteRuntime = runtimeWith({ kind: 'ok', status: 200, data: { deleted: true } });
    await expect(createDaemonAdapter(deleteRuntime).deleteProjectRoot(ORIGIN)).resolves.toEqual({
      kind: 'ok',
      deleted: true,
    });
    expect(deleteRuntime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        path: `/project-roots?origin=${ENCODED_ORIGIN}`,
        method: 'DELETE',
      }),
    );
  });

  it('posts {origin, projectRoot} to /project-roots/bind and parses the binding', async () => {
    const runtime = runtimeWith({ kind: 'ok', status: 200, data: { binding: BINDING } });
    await expect(createDaemonAdapter(runtime).bindProjectRoot(ORIGIN, '/repo')).resolves.toEqual({
      kind: 'ok',
      binding: BINDING,
    });
    expect(runtime.sendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        path: '/project-roots/bind',
        method: 'POST',
        body: { origin: ORIGIN, projectRoot: '/repo' },
      }),
    );
  });

  it('maps 400 issues to invalid and 401 to pairing-required for every root route', async () => {
    const invalidRuntime = runtimeWith({
      kind: 'error',
      status: 400,
      data: {
        error: 'invalid-request',
        issues: [{ code: 'custom', path: ['projectRoot'], message: 'must exist' }],
      },
    });
    await expect(
      createDaemonAdapter(invalidRuntime).bindProjectRoot(ORIGIN, '/missing'),
    ).resolves.toEqual({ kind: 'invalid', issues: ['projectRoot: must exist'] });
    await expect(
      createDaemonAdapter(invalidRuntime).getProjectRootCandidates(ORIGIN),
    ).resolves.toEqual({ kind: 'invalid', issues: ['projectRoot: must exist'] });
    await expect(createDaemonAdapter(invalidRuntime).deleteProjectRoot(ORIGIN)).resolves.toEqual({
      kind: 'invalid',
      issues: ['projectRoot: must exist'],
    });

    const pairingRuntime = runtimeWith({
      kind: 'error',
      status: 401,
      data: { error: 'unauthorized', repairRequired: true },
    });
    for (const call of [
      () => createDaemonAdapter(pairingRuntime).getProjectRoots(),
      () => createDaemonAdapter(pairingRuntime).getProjectRootCandidates(ORIGIN),
      () => createDaemonAdapter(pairingRuntime).bindProjectRoot(ORIGIN, '/repo'),
      () => createDaemonAdapter(pairingRuntime).deleteProjectRoot(ORIGIN),
    ]) {
      await expect(call()).resolves.toEqual({ kind: 'pairing-required' });
    }

    const envelopePairing = createDaemonAdapter(runtimeWith({ kind: 'pairing-required' }));
    await expect(envelopePairing.getProjectRoots()).resolves.toEqual({
      kind: 'pairing-required',
    });
  });

  it('maps unstructured errors, schema mismatches and transport failures to network', async () => {
    const okButBadSchema = runtimeWith({ kind: 'ok', status: 200, data: { nope: true } });
    await expect(createDaemonAdapter(okButBadSchema).getProjectRoots()).resolves.toEqual({
      kind: 'network',
    });
    await expect(
      createDaemonAdapter(okButBadSchema).getProjectRootCandidates(ORIGIN),
    ).resolves.toEqual({ kind: 'network' });
    await expect(
      createDaemonAdapter(okButBadSchema).bindProjectRoot(ORIGIN, '/repo'),
    ).resolves.toEqual({ kind: 'network' });
    await expect(createDaemonAdapter(okButBadSchema).deleteProjectRoot(ORIGIN)).resolves.toEqual({
      kind: 'network',
    });

    const forbiddenRuntime = runtimeWith({
      kind: 'error',
      status: 403,
      data: { error: 'forbidden' },
    });
    await expect(createDaemonAdapter(forbiddenRuntime).getProjectRoots()).resolves.toEqual({
      kind: 'network',
    });

    const throwingRuntime: RuntimeSend = {
      sendMessage: vi.fn(async () => {
        throw new Error('offline');
      }),
    };
    await expect(
      createDaemonAdapter(throwingRuntime).bindProjectRoot(ORIGIN, '/repo'),
    ).resolves.toEqual({ kind: 'network' });

    const unauthorizedBodyRuntime = runtimeWith({
      kind: 'ok',
      status: 200,
      data: { error: 'unauthorized', repairRequired: true },
    });
    await expect(createDaemonAdapter(unauthorizedBodyRuntime).getProjectRoots()).resolves.toEqual({
      kind: 'pairing-required',
    });
  });
});
