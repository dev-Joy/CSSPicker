import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PostStylePreviewGenerateResponse } from '@csspicker/shared';
import type { DaemonAdapter } from '../edit-store/daemon-adapter';
import { FEATURE_MESSAGE_TYPES, type PreviewTargets } from '../messages/types';
import { cleanupDom, render } from '../testing/render';
import type {
  ChromeAiCreateMonitor,
  ChromeAiLanguageModelSession,
  ChromeAiLanguageModelStatic,
} from './chrome-ai';
import {
  CHROME_AI_ONBOARDING_HIDDEN_KEY,
  CHROME_AI_PROMPT_DISMISSED_KEY,
  STYLE_REQUEST_DEBOUNCE_MS,
  useStyleRequestPreview,
  type StorageLike,
  type StyleRequestPreviewController,
  type StyleRequestPreviewMessage,
  type UseStyleRequestPreviewOptions,
} from './use-style-request-preview';

const TARGETS: PreviewTargets = { scope: 'instance', slotSelector: 'button.cta' };

const CONTEXT = {
  viewport: { width: 1280, height: 720 },
  self: { tagName: 'button', width: 120, height: 40, styles: { display: 'inline-block' } },
  parent: { tagName: 'div', width: 600, height: 80, styles: { display: 'flex' } },
  parentAllowed: true,
  childCount: 1,
  children: [{ tagName: 'span', width: 40, height: 20, styles: {} }],
};

const flushMicrotasks = async (turns = 6): Promise<void> => {
  await act(async () => {
    for (let index = 0; index < turns; index += 1) {
      await Promise.resolve();
    }
  });
};

const mountHook = (options: UseStyleRequestPreviewOptions) => {
  let latest: StyleRequestPreviewController | null = null;
  const Harness = ({ opts }: { readonly opts: UseStyleRequestPreviewOptions }) => {
    latest = useStyleRequestPreview(opts);
    return null;
  };
  const view = render(<Harness opts={options} />);
  return {
    get current(): StyleRequestPreviewController {
      if (latest === null) {
        throw new Error('hook did not mount');
      }
      return latest;
    },
    rerender: (next: UseStyleRequestPreviewOptions) => view.rerender(<Harness opts={next} />),
    unmount: () => view.unmount(),
  };
};

const createBus = () => {
  const listeners = new Set<(message: unknown) => void>();
  const sent: StyleRequestPreviewMessage[] = [];
  const emit = (message: unknown): void => {
    for (const listener of listeners) {
      listener(message);
    }
  };
  const sendMessage = vi.fn((message: StyleRequestPreviewMessage) => {
    sent.push(message);
    if (message.type === FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_REQUEST) {
      const payload = message.payload as { changeId: string; requestSeq: number };
      queueMicrotask(() => {
        emit({
          type: FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_RESULT,
          payload: {
            ok: true,
            changeId: payload.changeId,
            requestSeq: payload.requestSeq,
            context: CONTEXT,
          },
        });
      });
    }
    if (message.type === FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET) {
      const payload = message.payload as {
        changeId: string;
        requestSeq: number;
        declarations: readonly { property: string; value: string }[];
        llmPatches?: readonly {
          target: 'self' | 'parent' | 'children';
          declarations: readonly { property: string; value: string }[];
        }[];
        intents?: readonly unknown[];
      };
      const selfLlm =
        payload.llmPatches?.find((patch) => patch.target === 'self')?.declarations.length ?? 0;
      const parentLlm =
        payload.llmPatches?.find((patch) => patch.target === 'parent')?.declarations.length ?? 0;
      const childrenLlm =
        payload.llmPatches?.find((patch) => patch.target === 'children')?.declarations.length ?? 0;
      const appliedCount = payload.declarations.length + selfLlm + (payload.intents?.length ?? 0);
      queueMicrotask(() => {
        emit({
          type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
          payload: {
            changeId: payload.changeId,
            requestSeq: payload.requestSeq,
            applied: appliedCount > 0 || parentLlm > 0 || childrenLlm > 0,
            appliedCount,
            ...(payload.llmPatches === undefined
              ? {}
              : {
                  llm: {
                    self: selfLlm,
                    parent: parentLlm,
                    children: childrenLlm,
                    parentRejected: false,
                    truncatedChildren: 0,
                    droppedCount: 0,
                  },
                }),
            ...(parentLlm > 0 ? { parentChildCount: 2 } : {}),
          },
        });
      });
    }
  });
  const subscribe = (listener: (message: unknown) => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return { sent, sendMessage, subscribe, emit };
};

const createMemoryStorage = (): StorageLike & { readonly map: Map<string, string> } => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
};

const createMockChromeAi = (
  availability: string,
  promptResult = JSON.stringify({
    patches: [{ target: 'self', declarations: [{ property: 'border-radius', value: '12px' }] }],
  }),
) => {
  const baseDestroy = vi.fn();
  const cloneDestroy = vi.fn();
  const prompt = vi.fn(async () => promptResult);
  const clone = vi.fn(
    async (): Promise<ChromeAiLanguageModelSession> => ({
      prompt,
      clone,
      destroy: cloneDestroy,
    }),
  );
  const baseSession: ChromeAiLanguageModelSession = {
    prompt,
    clone,
    destroy: baseDestroy,
  };
  let currentAvailability = availability;
  const api: ChromeAiLanguageModelStatic = {
    availability: vi.fn(async () => currentAvailability),
    create: vi.fn(async (opts) => {
      const listeners: ((event: { readonly loaded: number }) => void)[] = [];
      const monitor: ChromeAiCreateMonitor = {
        addEventListener: (_type, listener) => {
          listeners.push(listener);
        },
      };
      opts?.monitor?.(monitor);
      listeners.forEach((fn) => fn({ loaded: 0.5 }));
      listeners.forEach((fn) => fn({ loaded: 1 }));
      currentAvailability = 'available';
      return baseSession;
    }),
  };
  return { api, baseDestroy, cloneDestroy, clone, prompt };
};

const createDaemon = (
  configured: boolean,
  response?: PostStylePreviewGenerateResponse,
): Pick<DaemonAdapter, 'getStylePreviewConfig' | 'generateStylePreview'> => ({
  getStylePreviewConfig: vi.fn(async () => ({
    kind: 'ok' as const,
    config: configured
      ? { configured: true, provider: 'openai' as const, model: 'gpt-4o-mini' }
      : { configured: false, provider: null, model: null },
  })),
  generateStylePreview: vi.fn(async () => ({
    kind: 'ok' as const,
    response: response ?? {
      patches: [{ target: 'self', declarations: [{ property: 'background-color', value: 'blue' }] }],
      droppedCount: 0,
    },
  })),
});

afterEach(() => {
  cleanupDom();
  vi.useRealTimers();
});

describe('useStyleRequestPreview (3-stage fallback & Chrome AI)', () => {
  it('applies CSS direct input locally without invoking Chrome AI or daemon LLM', async () => {
    const bus = createBus();
    const chrome = createMockChromeAi('available');
    const daemon = createDaemon(true);

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      daemon,
      getLanguageModel: () => chrome.api,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    expect(hook.current.chromeAi.availability).toBe('available');

    act(() => {
      hook.current.apply('color: #ff0000; padding: 12px');
    });
    await flushMicrotasks();

    expect(hook.current.state?.status).toBe('applied');
    expect(hook.current.state?.appliedCount).toBe(2);
    expect(chrome.api.create).not.toHaveBeenCalled();
    expect(daemon.getStylePreviewConfig).not.toHaveBeenCalled();
    hook.unmount();
  });

  it('automatically runs Chrome AI after 700ms debounce when available and merges with local CSS (AC-01, AC-03, AC-04)', async () => {
    vi.useFakeTimers();
    const bus = createBus();
    const chrome = createMockChromeAi('available');
    const daemon = createDaemon(true);
    const onConfirmDeclarations = vi.fn();

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations,
      daemon,
      getLanguageModel: () => chrome.api,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    expect(hook.current.chromeAi.availability).toBe('available');

    act(() => {
      hook.current.schedule('padding: 16px, 모서리 둥글게');
    });
    expect(chrome.clone).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(STYLE_REQUEST_DEBOUNCE_MS);
    });
    await flushMicrotasks(10);

    expect(chrome.clone).toHaveBeenCalledTimes(1);
    expect(chrome.cloneDestroy).toHaveBeenCalledTimes(1);
    expect(hook.current.state?.llm).toMatchObject({
      source: 'chrome-ai',
      phase: 'applied',
    });
    expect(daemon.generateStylePreview).not.toHaveBeenCalled();

    act(() => {
      hook.current.confirm();
    });
    expect(onConfirmDeclarations).toHaveBeenCalledWith('c1', [
      { property: 'border-radius', value: '12px', source: 'padding: 16px, 모서리 둥글게' },
      { property: 'padding', value: '16px', source: 'padding: 16px' },
    ]);

    hook.unmount();
    expect(chrome.baseDestroy).toHaveBeenCalledTimes(1);
  });

  it('does not auto-download on downloadable, prepares on explicit gesture, and runs pending request (AC-03)', async () => {
    const bus = createBus();
    const chrome = createMockChromeAi('downloadable');
    const daemon = createDaemon(false);

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      daemon,
      getLanguageModel: () => chrome.api,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    expect(hook.current.chromeAi.availability).toBe('downloadable');

    act(() => {
      hook.current.apply('모서리 둥글게');
    });
    await flushMicrotasks();
    expect(hook.current.state?.llm?.phase).toBe('not-configured');
    expect(chrome.api.create).not.toHaveBeenCalled();

    await act(async () => {
      await hook.current.chromeAi.prepare();
    });
    await flushMicrotasks(10);

    expect(hook.current.chromeAi.availability).toBe('available');
    expect(hook.current.state?.llm?.source).toBe('chrome-ai');
    expect(hook.current.state?.llm?.phase).toBe('applied');
    expect(chrome.api.create).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it('falls back to manual daemon external LLM button when Chrome AI is absent and daemon is configured (AC-04)', async () => {
    const bus = createBus();
    const daemon = createDaemon(true);

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      daemon,
      getLanguageModel: () => null,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    expect(hook.current.chromeAi.availability).toBe('no-api');

    act(() => {
      hook.current.apply('파란 배경으로');
    });
    await flushMicrotasks();
    expect(hook.current.state?.llm).toEqual({
      source: 'daemon-llm',
      phase: 'available',
      provider: 'openai',
    });
    expect(daemon.generateStylePreview).not.toHaveBeenCalled();

    act(() => {
      hook.current.requestAi('파란 배경으로');
    });
    await flushMicrotasks(10);
    expect(hook.current.state?.llm?.phase).toBe('applied');
    expect(hook.current.state?.llm?.source).toBe('daemon-llm');
    expect(daemon.generateStylePreview).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it('persists onboarding hidden toggle in storage and tolerates storage errors (AC-05, E-09)', () => {
    const bus = createBus();
    const storage = createMemoryStorage();

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => null,
      storage,
    });

    expect(hook.current.chromeAi.hidden).toBe(false);
    act(() => {
      hook.current.chromeAi.setHidden(true);
    });
    expect(hook.current.chromeAi.hidden).toBe(true);
    expect(storage.map.get(CHROME_AI_ONBOARDING_HIDDEN_KEY)).toBe('1');
    hook.unmount();

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    const safe = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => null,
      storage: throwingStorage,
    });
    expect(safe.current.chromeAi.hidden).toBe(false);
    act(() => {
      safe.current.chromeAi.setHidden(true);
    });
    expect(safe.current.chromeAi.hidden).toBe(true);
    safe.unmount();
  });

  it('releases downloading state back to downloadable and records error when prepare() fails while availability reports downloading', async () => {
    const bus = createBus();
    let currentAvailability = 'downloadable';
    const api: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => currentAvailability),
      create: vi.fn(async () => {
        currentAvailability = 'downloading';
        throw new Error('네트워크 오류로 다운로드에 실패했습니다.');
      }),
    };

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => api,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    expect(hook.current.chromeAi.availability).toBe('downloadable');

    await act(async () => {
      await hook.current.chromeAi.prepare();
    });
    await flushMicrotasks();

    expect(hook.current.chromeAi.availability).toBe('downloadable');
    expect(hook.current.chromeAi.progress).toBeNull();
    expect(hook.current.chromeAi.error).toBe('네트워크 오류로 다운로드에 실패했습니다.');
    hook.unmount();
  });

  it('exposes shown declarations via getShown for direct CSS, Chrome AI, and daemon LLM with direct CSS last', async () => {
    const bus = createBus();
    const chrome = createMockChromeAi(
      'available',
      JSON.stringify({
        patches: [
          {
            target: 'self',
            declarations: [
              { property: 'color', value: 'red' },
              { property: 'background-color', value: 'yellow' },
            ],
          },
        ],
      }),
    );
    const daemon = createDaemon(true, {
      patches: [{ target: 'self', declarations: [{ property: 'background-color', value: 'blue' }] }],
      droppedCount: 0,
    });

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      daemon,
      getLanguageModel: () => chrome.api,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();

    expect(hook.current.getShown('c1')).toEqual([]);

    // 1. 직접 CSS 입력
    act(() => {
      hook.current.apply('color: yellow; padding: 12px');
    });
    await flushMicrotasks();
    expect(hook.current.getShown('c1')).toEqual([
      { property: 'color', value: 'yellow', source: 'color: yellow' },
      { property: 'padding', value: '12px', source: 'padding: 12px' },
    ]);
    expect(hook.current.getShown('other')).toEqual([]);

    // 2. Chrome AI + 직접 CSS 동시 적용: llm.self 뒤에 직접 CSS가 온다(직접 CSS 우선)
    act(() => {
      hook.current.apply('color: black, 노란 배경으로');
    });
    await flushMicrotasks(10);
    expect(hook.current.getShown('c1')).toEqual([
      { property: 'background-color', value: 'yellow', source: 'color: black, 노란 배경으로' },
      { property: 'color', value: 'black', source: 'color: black' },
    ]);
    expect(hook.current.getShown('other')).toEqual([]);

    act(() => {
      hook.current.cancel();
    });
    expect(hook.current.getShown('c1')).toEqual([]);

    // 3. 데몬 외부 LLM (Chrome AI 없음)
    hook.rerender({
      changeId: 'c2',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      daemon,
      getLanguageModel: () => null,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    act(() => {
      hook.current.requestAi('파란 배경으로');
    });
    await flushMicrotasks(10);
    expect(hook.current.getShown('c2')).toEqual([
      { property: 'background-color', value: 'blue', source: '파란 배경으로' },
    ]);
    expect(hook.current.getShown('c1')).toEqual([]);

    hook.unmount();
  });

  it('tracks checked transition from false to true even when availability check rejects', async () => {
    const bus = createBus();
    let resolveAvailability: ((value: string) => void) | null = null;
    const pendingApi: ChromeAiLanguageModelStatic = {
      availability: vi.fn(
        () =>
          new Promise<string>((resolve) => {
            resolveAvailability = resolve;
          }),
      ),
      create: vi.fn(),
    };

    const hook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => pendingApi,
      storage: createMemoryStorage(),
    });

    expect(hook.current.chromeAi.checked).toBe(false);
    await act(async () => {
      resolveAvailability?.('downloadable');
      await Promise.resolve();
    });
    await flushMicrotasks();
    expect(hook.current.chromeAi.checked).toBe(true);
    expect(hook.current.chromeAi.availability).toBe('downloadable');
    hook.unmount();

    const failingApi: ChromeAiLanguageModelStatic = {
      availability: vi.fn(async () => {
        throw new Error('availability failed');
      }),
      create: vi.fn(),
    };
    const failedHook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => failingApi,
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    expect(failedHook.current.chromeAi.checked).toBe(true);
    expect(failedHook.current.chromeAi.availability).toBe('unavailable');
    failedHook.unmount();

    const throwingGetterHook = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => {
        throw new Error('getter blocked');
      },
      storage: createMemoryStorage(),
    });
    await flushMicrotasks();
    expect(throwingGetterHook.current.chromeAi.checked).toBe(true);
    expect(throwingGetterHook.current.chromeAi.availability).toBe('no-api');
    throwingGetterHook.unmount();
  });

  it('persists promptDismissed under its own key independently of hidden and handles storage errors', () => {
    const bus = createBus();
    const storage = createMemoryStorage();

    const first = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => null,
      storage,
    });

    expect(first.current.chromeAi.promptDismissed).toBe(false);
    expect(first.current.chromeAi.hidden).toBe(false);

    act(() => {
      first.current.chromeAi.dismissPromptPermanently();
    });

    expect(first.current.chromeAi.promptDismissed).toBe(true);
    expect(first.current.chromeAi.hidden).toBe(false);
    expect(storage.map.get(CHROME_AI_PROMPT_DISMISSED_KEY)).toBe('1');
    expect(storage.map.has(CHROME_AI_ONBOARDING_HIDDEN_KEY)).toBe(false);
    first.unmount();

    const remounted = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => null,
      storage,
    });
    expect(remounted.current.chromeAi.promptDismissed).toBe(true);
    expect(remounted.current.chromeAi.hidden).toBe(false);
    remounted.unmount();

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    const safe = mountHook({
      changeId: 'c1',
      targets: TARGETS,
      tabId: 1,
      frameId: 0,
      sendMessage: bus.sendMessage,
      subscribe: bus.subscribe,
      onConfirmDeclarations: vi.fn(),
      getLanguageModel: () => null,
      storage: throwingStorage,
    });
    expect(safe.current.chromeAi.promptDismissed).toBe(false);
    act(() => {
      safe.current.chromeAi.dismissPromptPermanently();
    });
    expect(safe.current.chromeAi.promptDismissed).toBe(true);
    expect(safe.current.chromeAi.hidden).toBe(false);
    safe.unmount();
  });
});
