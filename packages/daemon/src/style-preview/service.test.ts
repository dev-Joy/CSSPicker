import { describe, expect, it, vi } from 'vitest';
import {
  LLM_PROVIDER_IDS,
  PostStylePreviewGenerateResponseSchema,
  type LlmProviderId,
} from '@csspicker/shared';
import { createLogger } from '../logger.js';
import {
  FAKE_LLM_KEYS,
  GRID_PATCHES,
  jsonResponse,
  providerPayload,
  stylePreviewRequest,
} from '../testing/style-preview.js';
import { LLM_PROVIDER_ADAPTERS } from './provider.js';
import {
  createStylePreviewService,
  type LlmFetchFn,
  type StylePreviewServiceOptions,
} from './service.js';

const setup = (
  fetchFn: LlmFetchFn,
  options: Partial<StylePreviewServiceOptions> & { provider?: LlmProviderId | null } = {},
) => {
  const { provider = 'anthropic', ...rest } = options;
  const logs: string[] = [];
  const fetchSpy = vi.fn(fetchFn);
  const service = createStylePreviewService({
    config: {
      readActive: async () =>
        provider === null ? null : { provider, apiKey: FAKE_LLM_KEYS[provider] },
    },
    fetchFn: fetchSpy,
    now: () => 1_000_000,
    logger: createLogger({ sink: (line) => logs.push(line) }),
    ...rest,
  });
  const generate = (request = stylePreviewRequest(), signal = new AbortController().signal) =>
    service.generate(request, signal);
  return { service, fetchSpy, logs, generate };
};

/** 중단될 때까지 응답하지 않는 상위 서버. */
const hangingFetch: LlmFetchFn = (_url, { signal }) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });

const manualTimers = () => {
  const callbacks = new Map<number, { callback: () => void; ms: number }>();
  let next = 0;
  return {
    callbacks,
    timers: {
      setTimeout: (callback: () => void, ms: number) => {
        next += 1;
        callbacks.set(next, { callback, ms });
        return next;
      },
      clearTimeout: (handle: unknown) => {
        callbacks.delete(handle as number);
      },
    },
  };
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

const generateWith = (output: unknown, request = stylePreviewRequest()) =>
  setup(async () => jsonResponse(providerPayload('anthropic', JSON.stringify(output)))).generate(
    request,
  );

describe.each(LLM_PROVIDER_IDS)('createStylePreviewService with %s', (provider) => {
  it('calls only the active provider and returns validated patches (AC-21, AC-22)', async () => {
    const { generate, fetchSpy } = setup(
      async () => jsonResponse(providerPayload(provider, JSON.stringify(GRID_PATCHES))),
      { provider },
    );
    expect(await generate()).toEqual({
      kind: 'ok',
      response: { ...GRID_PATCHES, droppedCount: 0 },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    const adapter = LLM_PROVIDER_ADAPTERS[provider];
    expect(new URL(url).origin).toBe(adapter.baseUrl);
    expect(init).toMatchObject({ method: 'POST', redirect: 'error' });
    expect(init.headers['content-type']).toBe('application/json');
    // 키는 해당 회사 요청의 헤더에만 있고 본문에는 없다.
    const headers = JSON.stringify(init.headers);
    for (const id of LLM_PROVIDER_IDS) {
      expect(headers.includes(FAKE_LLM_KEYS[id])).toBe(id === provider);
      expect(init.body).not.toContain(FAKE_LLM_KEYS[id]);
    }
  });

  it.each([
    ['truncated', providerPayload(provider, JSON.stringify(GRID_PATCHES), 'truncated')],
    ['no text', providerPayload(provider, null)],
    ['not JSON', providerPayload(provider, 'Sure! Here is the CSS')],
    ['schema mismatch', providerPayload(provider, JSON.stringify({ patches: [{ target: 1 }] }))],
  ])('maps %s output to invalid-model-output (AC-22)', async (_name, payload) => {
    const { generate, fetchSpy } = setup(async () => jsonResponse(payload), { provider });
    expect(await generate()).toEqual({ kind: 'error', code: 'invalid-model-output' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('maps a non-JSON envelope to invalid-model-output (AC-22)', async () => {
    const { generate } = setup(async () => new Response('<html>'), { provider });
    expect(await generate()).toEqual({ kind: 'error', code: 'invalid-model-output' });
  });

  it('maps a refusal (AC-22)', async () => {
    const { generate } = setup(
      async () => jsonResponse(providerPayload(provider, null, 'refused')),
      { provider },
    );
    expect(await generate()).toEqual({
      kind: 'error',
      // Google 은 차단 표시가 확인되지 않아 텍스트 없음으로 처리한다.
      code: provider === 'google' ? 'invalid-model-output' : 'model-refused',
    });
  });

  it.each([
    [400, 'upstream-error'],
    [401, 'upstream-auth-failed'],
    [403, 'upstream-auth-failed'],
    [429, 'upstream-rate-limited'],
    [500, 'upstream-error'],
  ])('maps upstream %i to %s without retry or leaking the body (AC-23)', async (status, code) => {
    const { generate, fetchSpy, logs } = setup(
      async () => jsonResponse({ error: `UPSTREAM-BODY ${FAKE_LLM_KEYS[provider]}` }, status),
      { provider },
    );
    const result = await generate();
    expect(result).toEqual({ kind: 'error', code });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).toContain(String(status));
    expect(logs.join('\n')).not.toContain('UPSTREAM-BODY');
    expect(logs.join('\n')).not.toContain(FAKE_LLM_KEYS[provider]);
  });

  it('maps a network error to upstream-error without logging the cause (AC-23)', async () => {
    const { generate, fetchSpy, logs } = setup(
      async () => {
        throw new TypeError(`fetch failed ${FAKE_LLM_KEYS[provider]}`);
      },
      { provider },
    );
    expect(await generate()).toEqual({ kind: 'error', code: 'upstream-error' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(logs.join('\n')).not.toContain('fetch failed');
  });

  it('times out after 8 seconds with a single call (AC-7, AC-23)', async () => {
    const clock = manualTimers();
    const { generate, fetchSpy } = setup(hangingFetch, { provider, timers: clock.timers });
    const pending = generate();
    await flush();
    const [timer] = [...clock.callbacks.values()];
    expect(timer?.ms).toBe(8_000);
    timer?.callback();
    expect(await pending).toEqual({ kind: 'error', code: 'upstream-timeout' });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(clock.callbacks.size).toBe(0);
  });
});

describe('createStylePreviewService limits and abort', () => {
  it('does not call any provider when not configured', async () => {
    const { service, generate, fetchSpy } = setup(hangingFetch, { provider: null });
    expect(await generate()).toEqual({ kind: 'error', code: 'llm-not-configured' });
    expect(await service.config()).toEqual({ configured: false, provider: null, model: null });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps the timeout running while the response body is being read (AC-7)', async () => {
    const clock = manualTimers();
    const { generate } = setup(
      async (_url, { signal }) =>
        new Response(
          new ReadableStream({
            start(controller) {
              signal.addEventListener('abort', () => controller.error(new Error('aborted')));
            },
          }),
        ),
      { timers: clock.timers },
    );
    const pending = generate();
    await flush();
    [...clock.callbacks.values()][0]?.callback();
    expect(await pending).toEqual({ kind: 'error', code: 'upstream-timeout' });
  });

  it('rejects the third concurrent call and frees slots on client abort (AC-6, AC-8)', async () => {
    const { generate, fetchSpy } = setup(hangingFetch);
    const first = new AbortController();
    const second = new AbortController();
    const pending = [
      generate(stylePreviewRequest(), first.signal),
      generate(stylePreviewRequest(), second.signal),
    ];
    await flush();
    expect(await generate()).toEqual({
      kind: 'limited',
      reason: 'concurrency-limit',
      retryAfterMs: 1_000,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    first.abort();
    expect(await pending[0]).toEqual({ kind: 'aborted' });
    expect(fetchSpy.mock.calls[0]![1].signal.aborted).toBe(true);
    expect(fetchSpy.mock.calls[1]![1].signal.aborted).toBe(false);

    const third = new AbortController();
    const retried = generate(stylePreviewRequest(), third.signal);
    await flush();
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    second.abort();
    third.abort();
    expect(await Promise.all([pending[1], retried])).toEqual([
      { kind: 'aborted' },
      { kind: 'aborted' },
    ]);
  });

  it('rejects the 21st call within 60 seconds and recovers afterwards (AC-8)', async () => {
    let now = 1_000_000;
    const { generate, fetchSpy } = setup(
      async () => jsonResponse(providerPayload('anthropic', JSON.stringify(GRID_PATCHES))),
      { now: () => now },
    );
    for (let index = 0; index < 20; index += 1) {
      expect((await generate()).kind).toBe('ok');
      now += 1_000;
    }
    expect(await generate()).toEqual({
      kind: 'limited',
      reason: 'rate-limit',
      retryAfterMs: 40_000,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(20);
    now += 40_000;
    expect((await generate()).kind).toBe('ok');
    expect((await generate()).kind).toBe('limited');
  });

  it('does not call the provider when the client is already gone', async () => {
    const { generate, fetchSpy } = setup(hangingFetch);
    expect(await generate(stylePreviewRequest(), AbortSignal.abort())).toEqual({ kind: 'aborted' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('replaces every provider base URL with the override', async () => {
    for (const provider of LLM_PROVIDER_IDS) {
      const { generate, fetchSpy } = setup(
        async () => jsonResponse(providerPayload(provider, JSON.stringify(GRID_PATCHES))),
        { provider, baseUrlOverride: 'http://127.0.0.1:4010' },
      );
      await generate();
      expect(fetchSpy.mock.calls[0]![0]).toMatch(/^http:\/\/127\.0\.0\.1:4010\/v1/);
    }
  });
});

describe('createStylePreviewService output cleanup (AC-9)', () => {
  const declaration = (property: string, value: string) => ({ property, value });

  it('drops only the unsafe declarations and counts them', async () => {
    const unsafe = [
      declaration('position', 'fixed'),
      declaration('z-index', '9999'),
      declaration('all', 'unset'),
      declaration('--x', '1'),
      declaration('color', 'red; position: fixed'),
      declaration('color', 'red !important'),
      declaration('width', 'var(--x)'),
      declaration('width', ''),
      declaration('grid-template-columns', 'repeat(1000, 1fr)'),
    ];
    expect(
      await generateWith({
        patches: [{ target: 'self', declarations: [...unsafe, declaration('color', 'blue')] }],
      }),
    ).toEqual({
      kind: 'ok',
      response: {
        patches: [{ target: 'self', declarations: [declaration('color', 'blue')] }],
        droppedCount: unsafe.length,
      },
    });
  });

  it('normalizes case, merges duplicate targets and lets the later value win', async () => {
    expect(
      await generateWith({
        patches: [
          {
            target: 'SELF',
            declarations: [declaration('Color', 'red'), declaration('gap', '4px')],
          },
          { target: 'self', declarations: [declaration('color', 'blue')] },
          { target: 'page', declarations: [declaration('color', 'red')] },
        ],
      }),
    ).toEqual({
      kind: 'ok',
      response: {
        patches: [
          {
            target: 'self',
            declarations: [declaration('gap', '4px'), declaration('color', 'blue')],
          },
        ],
        droppedCount: 2,
      },
    });
  });

  it('truncates to 20 declarations per target instead of failing', async () => {
    const properties = [
      'color',
      'width',
      'height',
      'padding',
      'margin',
      'gap',
      'opacity',
      'order',
      'display',
      'flex-grow',
      'flex-shrink',
      'flex-basis',
      'row-gap',
      'column-gap',
      'min-width',
      'max-width',
      'min-height',
      'max-height',
      'font-size',
      'line-height',
      'border-width',
      'letter-spacing',
    ];
    const result = await generateWith({
      patches: [
        { target: 'self', declarations: properties.map((name) => declaration(name, 'inherit')) },
      ],
    });
    expect(result.kind).toBe('ok');
    if (result.kind === 'ok') {
      expect(PostStylePreviewGenerateResponseSchema.safeParse(result.response).success).toBe(true);
      expect(result.response.patches[0]?.declarations).toHaveLength(20);
      expect(result.response.droppedCount).toBe(2);
    }
  });

  it('drops parent and children patches the context does not allow', async () => {
    const output = {
      patches: [
        { target: 'parent', declarations: [declaration('display', 'grid')] },
        { target: 'children', declarations: [declaration('color', 'red')] },
      ],
    };
    const code = { kind: 'error', code: 'no-applicable-declarations' };
    expect(
      await generateWith(
        output,
        stylePreviewRequest({ parentAllowed: false, childCount: 0, children: [] }),
      ),
    ).toEqual(code);
    expect(
      await generateWith(
        output,
        stylePreviewRequest({ parent: null, childCount: 0, children: [] }),
      ),
    ).toEqual(code);
  });

  it.each([
    ['empty patches', { patches: [] }],
    [
      'only unsafe declarations',
      { patches: [{ target: 'self', declarations: [declaration('position', 'fixed')] }] },
    ],
  ])('returns no-applicable-declarations for %s', async (_name, output) => {
    expect(await generateWith(output)).toEqual({
      kind: 'error',
      code: 'no-applicable-declarations',
    });
  });
});
