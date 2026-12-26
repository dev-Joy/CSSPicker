import type { PostStylePreviewGenerateRequest } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('createDaemonAdapter rejection log (INT-20261224-130820)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const rejected = {
    kind: 'error',
    status: 400,
    data: {
      error: 'invalid-request',
      issues: [{ code: 'too_big', path: ['items'], message: 'Too many items' }],
    },
  };

  it('warns once with the daemon issues on 400 and never on a network failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await createDaemonAdapter(runtimeWith(rejected)).postChanges([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[1]).toEqual(['items: Too many items']);

    warn.mockClear();
    await createDaemonAdapter(runtimeWith({ kind: 'error', status: 500, data: {} })).postChanges(
      [],
    );
    await createDaemonAdapter(runtimeWith(undefined)).postChanges([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('warns for a rejected style preview request and keeps the bare invalid outcome', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(
      createDaemonAdapter(runtimeWith(rejected)).generateStylePreview(
        {} as PostStylePreviewGenerateRequest,
        new AbortController().signal,
      ),
    ).resolves.toEqual({ kind: 'invalid' });
    expect(warn).toHaveBeenCalledTimes(1);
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

describe('createDaemonAdapter style preview routes (INT-20261224-123630 FR-14·FR-18)', () => {
  const ELEMENT = { tagName: 'button', width: 10, height: 10, styles: {} };
  const REQUEST: PostStylePreviewGenerateRequest = {
    request: '3*3 배열',
    appliedDeclarations: [],
    context: {
      viewport: { width: 100, height: 100 },
      self: ELEMENT,
      parent: null,
      parentAllowed: false,
      childCount: 0,
      children: [],
    },
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads the config and maps lookup failures', async () => {
    const config = { configured: true, provider: 'google', model: 'm' };
    await expect(
      createDaemonAdapter(
        runtimeWith({ kind: 'ok', status: 200, data: config }),
      ).getStylePreviewConfig(),
    ).resolves.toEqual({ kind: 'ok', config });
    await expect(
      createDaemonAdapter(runtimeWith({ kind: 'error', status: 0 })).getStylePreviewConfig(),
    ).resolves.toEqual({ kind: 'network' });
    await expect(
      createDaemonAdapter(runtimeWith({ kind: 'pairing-required' })).getStylePreviewConfig(),
    ).resolves.toEqual({ kind: 'pairing-required' });
  });

  it.each([
    [409, { error: 'llm-not-configured' }, { kind: 'failed', code: 'llm-not-configured' }],
    [422, { error: 'model-refused' }, { kind: 'failed', code: 'model-refused' }],
    [502, { error: 'upstream-auth-failed' }, { kind: 'failed', code: 'upstream-auth-failed' }],
    [504, { error: 'upstream-timeout' }, { kind: 'failed', code: 'upstream-timeout' }],
    [
      429,
      { error: 'too-many-requests', reason: 'rate-limit', retryAfterMs: 1_000 },
      { kind: 'rate_limited', reason: 'rate-limit', retryAfterMs: 1_000 },
    ],
    [400, { error: 'invalid-request', issues: [] }, { kind: 'invalid' }],
    [500, undefined, { kind: 'network' }],
    [0, undefined, { kind: 'network' }],
  ])('maps generate status %i to a distinct outcome (AC-16)', async (status, data, expected) => {
    const adapter = createDaemonAdapter(runtimeWith({ kind: 'error', status, data }));
    await expect(adapter.generateStylePreview(REQUEST)).resolves.toEqual(expected);
  });

  it('forwards abort to the transport and reports aborted instead of network (AC-5)', async () => {
    let received: AbortSignal | undefined;
    const adapter = createDaemonAdapter({
      sendMessage: (message) =>
        new Promise((resolve) => {
          received = (message as { signal: AbortSignal }).signal;
          received.addEventListener('abort', () => resolve({ kind: 'error', status: 0 }));
        }),
    });
    const controller = new AbortController();
    const pending = adapter.generateStylePreview(REQUEST, controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual({ kind: 'aborted' });
    expect(received?.aborted).toBe(true);
    await expect(adapter.generateStylePreview(REQUEST, controller.signal)).resolves.toEqual({
      kind: 'aborted',
    });
  });

  it('aborts the transport after the 10s client limit', async () => {
    vi.useFakeTimers();
    let received: AbortSignal | undefined;
    const adapter = createDaemonAdapter({
      sendMessage: (message) => {
        received = (message as { signal: AbortSignal }).signal;
        return new Promise(() => undefined);
      },
    });
    const pending = adapter.generateStylePreview(REQUEST);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toEqual({ kind: 'timeout' });
    expect(received?.aborted).toBe(true);
  });
});

describe('createDaemonAdapter unparsed request log (INT-20261225-011036)', () => {
  const PATH = '/style-previews/unparsed';
  const ENTRY = { text: '예쁘게 해줘', reason: 'relative-or-ambiguous' as const };
  const STATE = { enabled: true, entries: [{ ...ENTRY, count: 2 }] };

  it('calls the four routes and returns the state', async () => {
    const runtime = runtimeWith({ kind: 'ok', status: 200, data: STATE });
    const adapter = createDaemonAdapter(runtime);
    await expect(adapter.getUnparsed()).resolves.toEqual(STATE);
    await expect(adapter.setUnparsedEnabled(true)).resolves.toEqual(STATE);
    await expect(adapter.clearUnparsed()).resolves.toEqual(STATE);
    await adapter.postUnparsed([ENTRY]);
    expect(
      vi
        .mocked(runtime.sendMessage)
        .mock.calls.map(([message]) => message as Record<string, unknown>)
        .map(({ path, method, body }) => [path, method, body]),
    ).toEqual([
      [PATH, 'GET', undefined],
      [PATH, 'PUT', { enabled: true }],
      [PATH, 'DELETE', undefined],
      [PATH, 'POST', { entries: [ENTRY] }],
    ]);
  });

  it.each([
    ['an old daemon', { kind: 'error', status: 404, data: { error: 'not-found' } }],
    ['a lost connection', { kind: 'error', status: 0 }],
    ['a pairing request', { kind: 'pairing-required' }],
    ['an empty body', { kind: 'ok', status: 200, data: {} }],
    ['a malformed list', { kind: 'ok', status: 200, data: { enabled: true, entries: {} } }],
    [
      'a malformed phrase',
      { kind: 'ok', status: 200, data: { enabled: true, entries: [{ ...ENTRY, count: {} }] } },
    ],
  ])('returns null for %s without logging', async (_name, response) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const adapter = createDaemonAdapter(runtimeWith(response));
    await expect(adapter.getUnparsed()).resolves.toBeNull();
    await expect(adapter.postUnparsed([ENTRY])).resolves.toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('stays silent when the daemon rejects the phrases', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const issues = [{ message: ENTRY.text }];
    const adapter = createDaemonAdapter(
      runtimeWith({ kind: 'error', status: 400, data: { error: 'invalid-request', issues } }),
    );
    await adapter.postUnparsed([ENTRY]);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
