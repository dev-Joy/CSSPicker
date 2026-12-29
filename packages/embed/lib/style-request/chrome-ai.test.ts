import { describe, expect, it, vi } from 'vitest';
import type { PostStylePreviewGenerateRequest } from '@csspicker/shared';
import {
  createChromeAiClient,
  getLanguageModelApi,
  normalizeChromeAiAvailability,
  parseChromeAiResponse,
  type ChromeAiCreateMonitor,
  type ChromeAiLanguageModelSession,
  type ChromeAiLanguageModelStatic,
} from './chrome-ai';
import { CHROME_AI_RESPONSE_SCHEMA } from './chrome-ai-prompt';

const sampleRequest = (
  overrides: Partial<PostStylePreviewGenerateRequest['context']> = {},
): PostStylePreviewGenerateRequest => ({
  request: '둥글고 빨간 배경으로 바꿔줘',
  appliedDeclarations: [],
  context: {
    viewport: { width: 1280, height: 720 },
    self: { tagName: 'button', width: 120, height: 40, styles: { display: 'inline-block' } },
    parent: { tagName: 'div', width: 600, height: 80, styles: { display: 'flex' } },
    parentAllowed: true,
    childCount: 2,
    children: [{ tagName: 'span', width: 60, height: 20, styles: {} }],
    ...overrides,
  },
});

const makeSession = (
  promptImpl: ChromeAiLanguageModelSession['prompt'] = async () =>
    JSON.stringify({
      patches: [
        {
          target: 'self',
          declarations: [
            { property: 'background-color', value: 'red' },
            { property: 'border-radius', value: '8px' },
          ],
        },
      ],
    }),
) => {
  const cloneDestroys: ReturnType<typeof vi.fn>[] = [];
  const promptMock = vi.fn(promptImpl);
  const cloneMock = vi.fn(async (): Promise<ChromeAiLanguageModelSession> => {
    const destroy = vi.fn();
    cloneDestroys.push(destroy);
    return {
      prompt: promptMock,
      clone: cloneMock,
      destroy,
    };
  });
  const baseDestroy = vi.fn();
  const baseSession: ChromeAiLanguageModelSession = {
    prompt: promptMock,
    clone: cloneMock,
    destroy: baseDestroy,
  };
  return { baseSession, baseDestroy, cloneMock, cloneDestroys, promptMock };
};

describe('chrome-ai', () => {
  it('returns null and no-api safely when window.LanguageModel is absent', async () => {
    expect(getLanguageModelApi({})).toBeNull();
    expect(getLanguageModelApi(undefined)).toBeNull();
    const client = createChromeAiClient({ getApi: () => null });
    expect(await client.checkAvailability()).toBe('no-api');
    expect(await client.generate(sampleRequest())).toEqual({
      kind: 'failed',
      reason: 'unavailable',
    });
  });

  it('normalizes standard and legacy availability strings', () => {
    expect(normalizeChromeAiAvailability('available')).toBe('available');
    expect(normalizeChromeAiAvailability('readily')).toBe('available');
    expect(normalizeChromeAiAvailability('downloadable')).toBe('downloadable');
    expect(normalizeChromeAiAvailability('after-download')).toBe('downloadable');
    expect(normalizeChromeAiAvailability('downloading')).toBe('downloading');
    expect(normalizeChromeAiAvailability('unavailable')).toBe('unavailable');
    expect(normalizeChromeAiAvailability('no')).toBe('unavailable');
    expect(normalizeChromeAiAvailability(undefined)).toBe('unavailable');
  });

  it('falls back from ko+en to en when ko is rejected or unavailable (E-02)', async () => {
    const { baseSession } = makeSession();
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async (opts) => {
        if (opts?.expectedInputs?.[0]?.languages?.includes('ko')) {
          throw new DOMException('Language ko not supported', 'NotSupportedError');
        }
        return 'available';
      }),
      create: vi.fn(async () => baseSession),
    };
    const client = createChromeAiClient({ getApi: () => api });
    expect(await client.checkAvailability()).toBe('available');
    const result = await client.generate(sampleRequest());
    expect(result.kind).toBe('ok');
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      }),
    );
  });

  it('does not trigger model download from generate() when availability is downloadable (E-03)', async () => {
    const { baseSession } = makeSession();
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => 'downloadable'),
      create: vi.fn(async () => baseSession),
    };
    const client = createChromeAiClient({ getApi: () => api });
    expect(await client.checkAvailability()).toBe('downloadable');
    expect(await client.generate(sampleRequest())).toEqual({
      kind: 'failed',
      reason: 'unavailable',
    });
    expect(api.create).not.toHaveBeenCalled();
  });

  it('tracks downloadprogress during explicit prepare()', async () => {
    const { baseSession } = makeSession();
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => 'downloadable'),
      create: vi.fn(async (opts) => {
        const listeners: ((event: { readonly loaded: number }) => void)[] = [];
        const monitor: ChromeAiCreateMonitor = {
          addEventListener: (_type, listener) => {
            listeners.push(listener);
          },
        };
        opts?.monitor?.(monitor);
        listeners.forEach((fn) => fn({ loaded: 0.4 }));
        listeners.forEach((fn) => fn({ loaded: 1 }));
        return baseSession;
      }),
    };
    const progress: number[] = [];
    const client = createChromeAiClient({ getApi: () => api });
    const outcome = await client.prepare({ onProgress: (loaded) => progress.push(loaded) });
    expect(outcome).toEqual({ ok: true });
    expect(progress).toEqual([0.4, 1]);
  });

  it('reuses one base session, clones and destroys per request, and destroys base on client.destroy() (AC-01)', async () => {
    const { baseSession, baseDestroy, cloneMock, cloneDestroys, promptMock } = makeSession();
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => 'available'),
      create: vi.fn(async () => baseSession),
    };
    const client = createChromeAiClient({ getApi: () => api });

    const first = await client.generate(sampleRequest());
    const second = await client.generate(sampleRequest());
    expect(first.kind).toBe('ok');
    expect(second.kind).toBe('ok');
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(cloneMock).toHaveBeenCalledTimes(2);
    expect(cloneDestroys).toHaveLength(2);
    expect(cloneDestroys[0]).toHaveBeenCalledTimes(1);
    expect(cloneDestroys[1]).toHaveBeenCalledTimes(1);
    expect(promptMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ responseConstraint: CHROME_AI_RESPONSE_SCHEMA }),
    );

    client.destroy();
    expect(baseDestroy).toHaveBeenCalledTimes(1);
  });

  it('recovers once when baseSession.clone() fails (E-07)', async () => {
    const brokenBase = makeSession();
    brokenBase.cloneMock.mockRejectedValueOnce(new Error('Session evicted'));
    const freshBase = makeSession();
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => 'available'),
      create: vi
        .fn()
        .mockResolvedValueOnce(brokenBase.baseSession)
        .mockResolvedValueOnce(freshBase.baseSession),
    };
    const client = createChromeAiClient({ getApi: () => api });
    const result = await client.generate(sampleRequest());
    expect(result.kind).toBe('ok');
    expect(brokenBase.baseDestroy).toHaveBeenCalledTimes(1);
    expect(api.create).toHaveBeenCalledTimes(2);
    expect(freshBase.cloneDestroys[0]).toHaveBeenCalledTimes(1);
  });

  it('returns aborted and still destroys cloned session when AbortController aborts (E-05)', async () => {
    const controller = new AbortController();
    const { baseSession, cloneDestroys } = makeSession(async (_input, opts) => {
      controller.abort();
      if (opts?.signal?.aborted) {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }
      return '{"patches":[]}';
    });
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => 'available'),
      create: vi.fn(async () => baseSession),
    };
    const client = createChromeAiClient({ getApi: () => api });
    const result = await client.generate(sampleRequest(), controller.signal);
    expect(result).toEqual({ kind: 'aborted' });
    expect(cloneDestroys[0]).toHaveBeenCalledTimes(1);
  });

  it('does not abort a subsequent request when the first request aborts while baseSession is still creating', async () => {
    const { baseSession, cloneDestroys } = makeSession();
    const deferred: {
      resolveCreate: ((session: ChromeAiLanguageModelSession) => void) | null;
      resolveStarted: (() => void) | null;
    } = { resolveCreate: null, resolveStarted: null };
    const createStarted = new Promise<void>((resolve) => {
      deferred.resolveStarted = resolve;
    });
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => 'available'),
      create: vi.fn(
        (opts) =>
          new Promise<ChromeAiLanguageModelSession>((resolve, reject) => {
            opts?.signal?.addEventListener(
              'abort',
              () => {
                const err = new Error('Aborted');
                err.name = 'AbortError';
                reject(err);
              },
              { once: true },
            );
            deferred.resolveCreate = resolve;
            deferred.resolveStarted?.();
          }),
      ),
    };
    const client = createChromeAiClient({ getApi: () => api });
    const controller1 = new AbortController();
    const controller2 = new AbortController();

    const firstPromise = client.generate(sampleRequest(), controller1.signal);
    await createStarted;

    controller1.abort();
    const secondPromise = client.generate(sampleRequest(), controller2.signal);
    expect(await firstPromise).toEqual({ kind: 'aborted' });
    await Promise.resolve();
    await Promise.resolve();

    deferred.resolveCreate?.(baseSession);

    const secondResult = await secondPromise;
    expect(secondResult.kind).toBe('ok');
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(cloneDestroys).toHaveLength(1);
    expect(cloneDestroys[0]).toHaveBeenCalledTimes(1);
  });

  it('returns null and no-api safely when LanguageModel getters throw', async () => {
    const throwingRoot: Record<string, unknown> = {};
    Object.defineProperty(throwingRoot, 'LanguageModel', {
      get() {
        throw new Error('SecurityError');
      },
    });
    expect(getLanguageModelApi(throwingRoot)).toBeNull();

    const throwingMemberRoot = {
      LanguageModel: Object.defineProperty({}, 'availability', {
        get() {
          throw new Error('Restricted');
        },
      }),
    };
    expect(getLanguageModelApi(throwingMemberRoot)).toBeNull();

    const throwingGetterClient = createChromeAiClient({
      getApi: () => {
        throw new Error('Blocked');
      },
    });
    expect(await throwingGetterClient.checkAvailability()).toBe('no-api');
  });

  it('strips code fences, drops unsafe declarations, and enforces parentAllowed/childCount (AC-02, E-06, E-10)', () => {
    const raw = [
      '```json',
      JSON.stringify({
        patches: [
          {
            target: 'self',
            declarations: [
              { property: 'background-color', value: 'url(https://evil.test/x.png)' },
              { property: 'color', value: 'red !important' },
              { property: 'position', value: 'fixed' },
              { property: 'padding', value: '12px' },
            ],
          },
          {
            target: 'parent',
            declarations: [{ property: 'display', value: 'flex' }],
          },
          {
            target: 'children',
            declarations: [{ property: 'margin', value: '4px' }],
          },
        ],
      }),
      '```',
    ].join('\n');

    const result = parseChromeAiResponse(raw, {
      parentAllowed: false,
      parent: null,
      childCount: 0,
    });
    expect(result).toEqual({
      kind: 'ok',
      response: {
        patches: [{ target: 'self', declarations: [{ property: 'padding', value: '12px' }] }],
        droppedCount: 5,
      },
    });
  });
});
