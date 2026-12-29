import { act, useState } from 'react';
import {
  PostStylePreviewGenerateRequestSchema,
  type PostStylePreviewGenerateRequest,
  type StylePreviewPatch,
} from '@csspicker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StyleRequestInput } from '../components/StyleRequestInput';
import { createDaemonAdapter } from '../lib/edit-store/daemon-adapter';
import { AUTH_FAILED_MESSAGE } from '../lib/error-messages';
import type { ParsedStyleDeclaration } from '../lib/style-request/parse-style-request';
import {
  useStyleRequestPreview,
  type StyleRequestPreviewController,
} from '../lib/style-request/use-style-request-preview';
import { cleanupDom, render, type RenderResult } from '../lib/testing/render';
import type { DaemonEnvelope, EmbedDaemonClient } from './auth-client';
import { createEmbedSession, type EmbedSession } from './session';

// INT-20261224-123630 — 입력창 → 훅 → 같은 페이지 런타임 → DOM 까지 실제 모듈을 연결하고 데몬만 대체한다.

const GRID_REQUEST = '버튼 왼쪽으로 3*3 배열로 해줘';
const LOCAL_REQUEST = '글자 하얗고 버튼 파랗고 모서리 각지게';
const PARTIAL_REQUEST = '배경색 토마토, 보기 좋게 배치해줘';
const GRID_PATCH: StylePreviewPatch = {
  target: 'parent',
  declarations: [
    { property: 'display', value: 'grid' },
    { property: 'grid-template-columns', value: 'repeat(3, 1fr)' },
  ],
};
const MARK = 'SECRETMARK';

type GenerateCall = {
  readonly body: PostStylePreviewGenerateRequest;
  readonly signal: AbortSignal;
  readonly reply: (envelope: DaemonEnvelope) => void;
};

const okPatches = (...patches: StylePreviewPatch[]): DaemonEnvelope => ({
  kind: 'ok',
  status: 200,
  data: { patches, droppedCount: 0 },
});

let session: EmbedSession | null = null;
let view: RenderResult | null = null;
let controller: StyleRequestPreviewController | null = null;

const setup = (options: { readonly config?: DaemonEnvelope; readonly token?: string } = {}) => {
  const page = document.createElement('main');
  page.innerHTML = `<section class="${MARK}"><button id="${MARK}" data-cp-mount="i-a"
    data-x="${MARK}">${MARK}</button><a href="/${MARK}">${MARK}</a></section>`;
  document.body.append(page);
  const generates: GenerateCall[] = [];
  let configCalls = 0;
  let config: DaemonEnvelope | Promise<DaemonEnvelope> = options.config ?? {
    kind: 'ok',
    status: 200,
    data: { configured: true, provider: 'anthropic', model: 'm' },
  };
  const client: EmbedDaemonClient = {
    handleDaemonRequest: (message) => {
      if (message['path'] === '/style-previews/config') {
        configCalls += 1;
        return Promise.resolve(config);
      }
      return new Promise((reply) => {
        generates.push({
          body: message['body'] as PostStylePreviewGenerateRequest,
          signal: message['signal'] as AbortSignal,
          reply,
        });
      });
    },
    requestJson: () => new Promise(() => undefined),
    wsConnectInfo: () => new Promise(() => undefined),
    refreshBootstrapToken: async () => true,
  };
  session = createEmbedSession({ win: window, doc: document, client });
  const { runtime } = session;
  const daemon = createDaemonAdapter(runtime);
  const onConfirm = vi.fn<(id: string, declarations: readonly ParsedStyleDeclaration[]) => void>();

  const Panel = ({ changeId }: { readonly changeId: string }) => {
    const [value, setValue] = useState('');
    const preview = useStyleRequestPreview({
      changeId,
      targets: { scope: 'instance', mountTokens: [options.token ?? 'i-a'] },
      tabId: 1,
      frameId: 0,
      sendMessage: runtime.sendMessage,
      subscribe: runtime.subscribe,
      onConfirmDeclarations: onConfirm,
      onReplaceRequestText: (_id, text) => setValue(text),
      daemon,
    });
    controller = preview;
    return (
      <StyleRequestInput
        value={value}
        onChange={setValue}
        onPreviewApply={preview.apply}
        onPreviewAi={preview.requestAi}
        onPreviewSchedule={preview.schedule}
        onPreviewCancel={preview.cancel}
        onPreviewConfirm={preview.confirm}
        onPreviewPick={preview.pick}
        replaceTextRef={preview.replaceTextRef}
        {...(preview.state === null ? {} : { previewState: preview.state })}
      />
    );
  };
  const rendered = render(<Panel changeId="change-1" />);
  view = rendered;
  const { container } = rendered;
  const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
  const parent = page.querySelector('section') as HTMLElement;
  const target = page.querySelector('button') as HTMLElement;
  return {
    page,
    textarea,
    parent,
    target,
    generates,
    onConfirm,
    configCalls: () => configCalls,
    setConfig: (next: DaemonEnvelope | Promise<DaemonEnvelope>) => {
      config = next;
    },
    type: (value: string) => {
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
          textarea,
          value,
        );
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
    compose: (type: 'compositionstart' | 'compositionend') => {
      act(() => {
        textarea.dispatchEvent(new Event(type, { bubbles: true }));
      });
    },
    click: async (action: 'apply' | 'cancel' | 'confirm' | 'ai') => {
      await act(async () => {
        (
          container.querySelector(
            `button[data-style-request-preview-action="${action}"]`,
          ) as HTMLButtonElement
        ).click();
        await vi.advanceTimersByTimeAsync(0);
      });
    },
    enter: async () => {
      await act(async () => {
        textarea.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
        await vi.advanceTimersByTimeAsync(0);
      });
    },
    aiButton: () =>
      container.querySelector<HTMLButtonElement>('button[data-style-request-preview-action="ai"]'),
    wait: async (ms: number) => {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    },
    reply: async (index: number, envelope: DaemonEnvelope) => {
      await act(async () => {
        generates[index]?.reply(envelope);
        await vi.advanceTimersByTimeAsync(0);
      });
    },
    status: () => container.querySelector('[aria-live="polite"]')?.textContent ?? '',
    phase: () =>
      container.querySelector('[data-style-preview-llm]')?.getAttribute('data-style-preview-llm') ??
      null,
    notice: () => container.querySelector('[data-style-preview-llm]'),
    select: (changeId: string) => rendered.rerender(<Panel changeId={changeId} />),
  };
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  view?.unmount();
  view = null;
  session?.destroy();
  session = null;
  controller = null;
  cleanupDom();
  vi.useRealTimers();
});

describe('style preview flow (INT-20261224-123630)', () => {
  it('applies the 3*3 request to the parent and cancel restores it (AC-1)', async () => {
    const flow = setup();
    const nodes = flow.page.querySelectorAll('*').length;
    flow.type(GRID_REQUEST);
    await flow.wait(700);
    await flow.wait(5_000);
    expect(flow.generates).toHaveLength(0);
    expect(flow.configCalls()).toBe(1);
    expect(flow.phase()).toBe('available');
    expect(flow.status()).toContain('Anthropic에 보내요(요금이 생길 수 있어요)');
    await flow.click('ai');
    expect(flow.configCalls()).toBe(2);
    expect(flow.generates).toHaveLength(1);
    expect(flow.phase()).toBe('generating');
    expect(flow.status()).toContain('Anthropic AI로 미리보기를 만드는 중입니다');
    await flow.reply(0, okPatches(GRID_PATCH));
    expect(flow.parent.style.getPropertyValue('display')).toBe('grid');
    expect(flow.parent.style.getPropertyValue('grid-template-columns')).toBe('repeat(3, 1fr)');
    expect(flow.phase()).toBe('applied');
    expect(flow.status()).not.toContain('실패');
    expect(flow.page.querySelectorAll('*').length).toBe(nodes);
    await flow.click('cancel');
    expect(flow.parent.hasAttribute('style')).toBe(false);
    expect(flow.status()).toBe('');
  });

  it('고치거나 지우거나 다른 요소를 고르면 이전 실패 안내가 사라진다 (INT-20261225-011029 AC-7)', async () => {
    const flow = setup();
    const groups = () => view?.container.querySelectorAll('[data-failure-group]').length;
    const fail = async () => {
      flow.type('투명도 150');
      await flow.wait(700);
      expect(groups()).toBe(1);
    };
    await fail();
    flow.type('투명도 0.5');
    await flow.wait(700);
    expect(groups()).toBe(0);
    expect(flow.target.style.getPropertyValue('opacity')).toBe('0.5');
    await fail();
    flow.type('');
    await flow.wait(700);
    expect(groups()).toBe(0);
    await fail();
    flow.select('change-2');
    await flow.wait(0);
    expect(groups()).toBe(0);
  });

  it('이어 입력하는 동안 안내를 바꾸지 않고 멈춘 뒤 한 번 바꾼다 (INT-20261225-011029 AC-8)', async () => {
    const flow = setup();
    flow.type('투명도 150');
    await flow.wait(700);
    const live = view?.container.querySelector('[aria-live="polite"]') as HTMLElement;
    const observer = new MutationObserver(() => undefined);
    observer.observe(live, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    });
    for (const value of ['투명도 5', '투명도 ', '투명도 160']) {
      flow.type(value);
      expect(observer.takeRecords()).toHaveLength(0);
      act(() => vi.advanceTimersByTime(600));
      expect(observer.takeRecords()).toHaveLength(0);
    }
    expect(live.textContent).toContain('투명도 150');
    act(() => vi.advanceTimersByTime(100));
    await flow.wait(0);
    expect(live.textContent).toContain('투명도 160');
    observer.takeRecords();
    const settled = live.innerHTML;
    await flow.wait(5_000);
    expect(observer.takeRecords()).toHaveLength(0);
    expect(live.innerHTML).toBe(settled);
    observer.disconnect();
  });

  it('auto-applies a locally resolvable request without any daemon call (AC-2)', async () => {
    const flow = setup();
    flow.type(LOCAL_REQUEST);
    await flow.wait(699);
    expect(flow.target.hasAttribute('style')).toBe(false);
    await flow.wait(1);
    expect(flow.target.style.getPropertyValue('color')).toBe('white');
    expect(flow.target.style.getPropertyValue('background-color')).toBe('blue');
    expect(flow.target.style.getPropertyValue('border-radius')).toBe('0px');
    expect(flow.generates).toHaveLength(0);
    expect(flow.configCalls()).toBe(0);
  });

  it('never generates on pause, Enter or apply, however often the input pauses (AC-3)', async () => {
    const flow = setup();
    for (const request of ['보기 좋', '보기 좋게 배치', PARTIAL_REQUEST]) {
      flow.type(request);
      await flow.wait(700);
    }
    expect(flow.target.style.getPropertyValue('background-color')).toBe('tomato');
    await flow.enter();
    await flow.click('apply');
    await flow.wait(5_000);
    expect(flow.phase()).toBe('available');
    expect(flow.generates).toHaveLength(0);
  });

  it('runs locally once while composing without rewriting the input or calling AI (AC-3)', async () => {
    const flow = setup();
    flow.compose('compositionstart');
    flow.type('배경색 토마토, 3*3 배');
    await flow.wait(600);
    flow.type(PARTIAL_REQUEST);
    await flow.wait(699);
    expect(flow.configCalls()).toBe(0);
    expect(flow.target.hasAttribute('style')).toBe(false);
    // 조합 중인 입력창에 값을 다시 쓰면 조합이 끊긴다.
    const writes = vi.spyOn(flow.textarea, 'value', 'set');
    await flow.wait(1);
    expect(flow.target.style.getPropertyValue('background-color')).toBe('tomato');
    expect(flow.textarea.value).toBe(PARTIAL_REQUEST);
    await flow.wait(5_000);
    expect(flow.configCalls()).toBe(1);
    expect(flow.generates).toHaveLength(0);
    expect(writes).not.toHaveBeenCalled();
    writes.mockRestore();
  });

  it('generates once for a double click and keeps the result for the same sentence (AC-5·AC-6)', async () => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    act(() => {
      flow.aiButton()?.click();
      flow.aiButton()?.click();
    });
    await flow.wait(0);
    await flow.click('ai');
    await flow.enter();
    await flow.click('apply');
    expect(flow.generates).toHaveLength(1);
    expect(flow.generates[0]?.signal.aborted).toBe(false);
    await flow.reply(0, okPatches(GRID_PATCH));

    const applied = [flow.status(), flow.target.style.cssText, flow.parent.style.cssText];
    expect(flow.phase()).toBe('applied');
    expect(applied[1]).toContain('tomato');
    expect(applied[2]).toContain('grid');
    await flow.enter();
    await flow.click('apply');
    await flow.click('ai');
    // 조합이 끝나며 같은 문장이 다시 들어와도 유지한다.
    flow.compose('compositionend');
    flow.type(PARTIAL_REQUEST);
    await flow.wait(5_000);
    expect([flow.status(), flow.target.style.cssText, flow.parent.style.cssText]).toEqual(applied);
    expect(flow.generates).toHaveLength(1);
    expect(flow.configCalls()).toBe(2);

    // 취소하면 같은 문장도 새로 요청할 수 있다.
    await flow.click('cancel');
    expect(flow.aiButton()).toBeNull();
    await flow.click('apply');
    await flow.click('ai');
    expect(flow.generates).toHaveLength(2);
  });

  it('runs the current value when clicked before the pause ends', async () => {
    const flow = setup();
    flow.type(GRID_REQUEST);
    await flow.wait(700);
    await flow.click('ai');
    await flow.reply(0, okPatches(GRID_PATCH));
    flow.type('더 보기 좋게 배치해줘');
    await flow.click('ai');
    await flow.wait(5_000);
    expect(flow.generates.map(({ body }) => body.request)).toEqual([
      GRID_REQUEST,
      '더 보기 좋게 배치해줘',
    ]);
    await flow.reply(1, okPatches(GRID_PATCH));
    flow.type(LOCAL_REQUEST);
    await flow.click('ai');
    expect(flow.generates).toHaveLength(2);
    expect(flow.aiButton()).toBeNull();
    expect(flow.target.style.getPropertyValue('color')).toBe('white');
  });

  it.each<[string, DaemonEnvelope]>([
    ['an upstream error', { kind: 'error', status: 502, data: { error: 'upstream-error' } }],
    [
      'patches that change nothing',
      okPatches({ target: 'children', declarations: [{ property: 'order', value: '1' }] }),
    ],
  ])('keeps the same button through a retry after %s (FR-7·NFR-2)', async (_name, envelope) => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    const button = flow.aiButton();
    await flow.click('ai');
    expect(button?.getAttribute('aria-disabled')).toBe('true');
    expect(button?.disabled).toBe(false);
    await flow.reply(0, envelope);
    expect(flow.phase()).toBe('failed');
    expect(button?.getAttribute('aria-disabled')).toBe('false');
    act(() => button?.click());
    // 설정을 조회하는 동안에도 버튼과 회사 이름이 남는다.
    expect(flow.status()).toContain('Anthropic AI로 미리보기를 만드는 중입니다');
    expect(flow.aiButton()).toBe(button);
    await flow.wait(0);
    expect(flow.generates).toHaveLength(2);
    expect(flow.aiButton()).toBe(button);
  });

  it.each([
    ['설정 조회', '로컬 선언 있음', PARTIAL_REQUEST, 'tomato'],
    ['설정 조회', '로컬 선언 없음', GRID_REQUEST, ''],
    ['생성', '로컬 선언 있음', PARTIAL_REQUEST, 'tomato'],
    ['생성', '로컬 선언 없음', GRID_REQUEST, ''],
  ])(
    '%s 인증 실패(%s)에도 버튼과 원인을 남기고 다시 요청한다 (FR-7)',
    async (step, _local, request, color) => {
      const configured: DaemonEnvelope = {
        kind: 'ok',
        status: 200,
        data: { configured: true, provider: 'anthropic', model: 'm' },
      };
      const flow = setup({ config: configured });
      flow.type(request);
      await flow.wait(700);
      const button = flow.aiButton();
      const failures = () => view?.container.querySelectorAll('[data-preview-failure]').length;
      const failureCount = failures();
      expect(failureCount).toBeGreaterThan(0);
      const inLookup = step === '설정 조회';
      if (inLookup) {
        flow.setConfig({ kind: 'pairing-required' });
      }
      await flow.click('ai');
      if (!inLookup) {
        await flow.reply(0, { kind: 'pairing-required' });
      }
      expect(flow.phase()).toBe('failed');
      expect(flow.notice()?.textContent).toBe(AUTH_FAILED_MESSAGE);
      expect(flow.aiButton()).toBe(button);
      expect(button?.getAttribute('aria-disabled')).toBe('false');
      expect(failures()).toBe(failureCount);
      expect(flow.target.style.getPropertyValue('background-color')).toBe(color);

      flow.setConfig(configured);
      await flow.click('ai');
      expect(flow.configCalls()).toBe(3);
      expect(flow.generates).toHaveLength(inLookup ? 1 : 2);
      expect(flow.phase()).toBe('generating');
      expect(flow.aiButton()).toBe(button);
    },
  );

  it('안내용 조회의 인증 실패는 조용히 둔다 (FR-7)', async () => {
    const flow = setup({ config: { kind: 'pairing-required' } });
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    expect(flow.configCalls()).toBe(1);
    expect(flow.phase()).toBeNull();
    expect(flow.aiButton()).toBeNull();
  });

  it('stays silent when the lookup for the notice fails, and drops a deleted key on click', async () => {
    const flow = setup({ config: { kind: 'error', status: 0 } });
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    expect(flow.phase()).toBeNull();
    expect(flow.aiButton()).toBeNull();
    expect(flow.status()).toContain('부분 적용');

    flow.setConfig({
      kind: 'ok',
      status: 200,
      data: { configured: true, provider: 'google', model: 'm' },
    });
    await flow.click('apply');
    expect(flow.phase()).toBe('available');
    flow.setConfig({
      kind: 'ok',
      status: 200,
      data: { configured: false, provider: null, model: null },
    });
    await flow.click('ai');
    expect(flow.phase()).toBe('not-configured');
    expect(flow.aiButton()).toBeNull();
    expect(flow.generates).toHaveLength(0);
  });

  it('shows the provider switched for the next lookup (FR-12·FR-18)', async () => {
    const flow = setup();
    flow.type(GRID_REQUEST);
    await flow.wait(700);
    expect(flow.status()).toContain('Anthropic에 보내요');
    flow.setConfig({
      kind: 'ok',
      status: 200,
      data: { configured: true, provider: 'openai', model: 'm' },
    });
    flow.type(`${GRID_REQUEST}!`);
    await flow.wait(700);
    expect(flow.status()).toContain('OpenAI에 보내요');
    expect(flow.generates).toHaveLength(0);
    await flow.click('ai');
    expect(flow.generates).toHaveLength(1);
    expect(flow.status()).toContain('OpenAI AI로');
  });

  it.each([
    ['non-deferred failures only', 'color: red !important'],
    ['pseudo state only', '호버 시 버튼 파랗게'],
  ])('never calls the provider for %s (AC-4)', async (_name, request) => {
    const flow = setup();
    flow.type(request);
    await flow.wait(700);
    await flow.click('apply');
    expect(flow.generates).toHaveLength(0);
    expect(flow.configCalls()).toBe(0);
    expect(flow.phase()).toBeNull();
    expect(flow.aiButton()).toBeNull();
  });

  it('never calls the provider when unconfigured and picks up a new key on the next local run (AC-4·AC-16)', async () => {
    const flow = setup({
      config: { kind: 'ok', status: 200, data: { configured: false, provider: null, model: null } },
    });
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    expect(flow.phase()).toBe('not-configured');
    expect(flow.target.style.getPropertyValue('background-color')).toBe('tomato');
    expect(flow.aiButton()).toBeNull();
    // 다시 조회해도 같은 안내를 지웠다 다시 알리지 않는다(NFR-8).
    const notice = flow.notice();
    const removed = vi.fn();
    const observer = new MutationObserver(removed);
    observer.observe(notice?.parentElement as Element, { childList: true, characterData: true });
    flow.type(`${PARTIAL_REQUEST}!`);
    await flow.wait(700);
    expect(flow.phase()).toBe('not-configured');
    expect(flow.notice()).toBe(notice);
    expect(removed).not.toHaveBeenCalled();
    observer.disconnect();
    expect(flow.configCalls()).toBe(2);
    expect(flow.generates).toHaveLength(0);

    flow.setConfig({
      kind: 'ok',
      status: 200,
      data: { configured: true, provider: 'google', model: 'm' },
    });
    await flow.click('apply');
    expect(flow.configCalls()).toBe(3);
    expect(flow.status()).toContain('Google에 보내요');
    expect(flow.generates).toHaveLength(0);
    await flow.click('ai');
    expect(flow.configCalls()).toBe(4);
    expect(flow.status()).toContain('Google AI로');
    expect(flow.generates).toHaveLength(1);
  });

  it('never calls the provider for detached or ambiguous targets (AC-4)', async () => {
    const detached = setup({ token: 'i-missing' });
    detached.type(GRID_REQUEST);
    await detached.wait(700);
    await detached.click('ai');
    expect(detached.generates).toHaveLength(0);
    expect(detached.status()).toContain('대상 요소를 찾지 못해');
    view?.unmount();
    session?.destroy();
    cleanupDom();

    const ambiguous = setup();
    ambiguous.page.append(ambiguous.target.cloneNode(true));
    ambiguous.type(PARTIAL_REQUEST);
    await ambiguous.wait(700);
    expect(ambiguous.configCalls()).toBe(0);
    ambiguous.type(GRID_REQUEST);
    await ambiguous.wait(700);
    await ambiguous.click('ai');
    expect(ambiguous.generates).toHaveLength(0);
    expect(ambiguous.status()).toContain('대상 요소가 1개가 아니어서');
  });

  type Flow = ReturnType<typeof setup>;
  it.each<[string, (flow: Flow) => void | Promise<void>]>([
    ['typing again', (flow) => flow.type('다른 요청')],
    [
      'typing while composing',
      (flow) => {
        flow.compose('compositionstart');
        flow.type('다른 요');
      },
    ],
    ['emptying the input', (flow) => flow.type('')],
    ['cancel', (flow) => flow.click('cancel')],
    ['confirm', (flow) => flow.click('confirm')],
    ['selection change', (flow) => flow.select('change-2')],
    ['send (clearActive)', () => act(() => controller?.clearActive())],
    ['unmount', () => view?.unmount()],
  ])('aborts on %s and ignores the late response (AC-5)', async (_name, interrupt) => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    await flow.click('ai');
    expect(flow.generates).toHaveLength(1);
    await interrupt(flow);
    expect(flow.generates[0]?.signal.aborted).toBe(true);
    const before = [flow.status(), flow.target.style.cssText];
    await flow.reply(0, okPatches(GRID_PATCH));
    expect([flow.status(), flow.target.style.cssText]).toEqual(before);
    expect(flow.parent.hasAttribute('style')).toBe(false);
    expect(flow.phase()).not.toBe('generating');
    await flow.wait(5_000);
    expect(flow.generates).toHaveLength(1);
  });

  it('ignores a config lookup that finishes after clearActive, then allows the same request', async () => {
    const flow = setup();
    const configured: DaemonEnvelope = {
      kind: 'ok',
      status: 200,
      data: { configured: true, provider: 'google', model: 'm' },
    };
    flow.type(PARTIAL_REQUEST);
    for (const action of ['apply', 'ai'] as const) {
      flow.setConfig(configured);
      await flow.click('apply');
      expect(flow.phase()).toBe('available');
      let finish: (envelope: DaemonEnvelope) => void = () => undefined;
      flow.setConfig(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      await flow.click(action);
      act(() => controller?.clearActive());
      finish(configured);
      await flow.wait(5_000);
      expect(flow.phase()).toBeNull();
      expect(flow.target.style.getPropertyValue('background-color')).toBe('');
      expect(flow.generates).toHaveLength(0);
    }
    flow.setConfig(configured);
    await flow.click('apply');
    await flow.click('ai');
    expect(flow.generates).toHaveLength(1);
  });

  it('keeps local values over LLM values in the preview and in confirmed edits (AC-12·AC-17)', async () => {
    const flow = setup();
    flow.type('안쪽 여백 10px, 보기 좋게 배치해줘');
    await flow.wait(700);
    await flow.click('ai');
    await flow.reply(
      0,
      okPatches(
        {
          target: 'self',
          declarations: [
            { property: 'padding', value: '1px' },
            { property: 'padding-top', value: '2px' },
            { property: 'Gap', value: ' 4px ' },
            { property: 'position', value: 'fixed' },
          ],
        },
        GRID_PATCH,
      ),
    );
    expect(flow.target.style.getPropertyValue('padding-top')).toBe('10px');
    expect(flow.target.style.getPropertyValue('gap')).toBe('4px');
    expect(flow.status()).toContain('허용되지 않는 값 1개');
    await flow.click('confirm');
    expect(
      flow.onConfirm.mock.calls.map(([id, declarations]) => [
        id,
        declarations.map(({ property, value }) => [property, value]),
      ]),
    ).toEqual([
      [
        'change-1',
        [
          ['gap', '4px'],
          ['padding', '10px'],
        ],
      ],
    ]);
    expect(flow.target.hasAttribute('style')).toBe(false);
    expect(flow.parent.hasAttribute('style')).toBe(false);
  });

  it('confirms a parent-only result as a parent change (AC-17, INT-20261225-011031 FR-11)', async () => {
    const flow = setup();
    flow.type(GRID_REQUEST);
    await flow.wait(700);
    await flow.click('ai');
    await flow.reply(0, okPatches(GRID_PATCH));
    await flow.click('confirm');
    expect(flow.onConfirm).toHaveBeenCalledWith(expect.any(String), [], {
      declarations: GRID_PATCH.declarations,
      affectedCount: 2,
    });
    expect(flow.parent.hasAttribute('style')).toBe(false);
    expect(flow.status()).toBe('');
  });

  it('sends only the sentence, local declarations and structure (AC-14)', async () => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    await flow.click('ai');
    const body = flow.generates[0]?.body;
    expect(PostStylePreviewGenerateRequestSchema.safeParse(body).success).toBe(true);
    expect(JSON.stringify(body)).not.toContain(MARK);
    expect(body).toMatchObject({
      request: PARTIAL_REQUEST,
      appliedDeclarations: [{ property: 'background-color', value: 'tomato' }],
      context: { self: { tagName: 'button' }, parent: { tagName: 'section' }, childCount: 0 },
    });
  });

  it.each<[string, DaemonEnvelope, string]>([
    ['409', { kind: 'error', status: 409, data: { error: 'llm-not-configured' } }, 'llm set'],
    [
      '422',
      { kind: 'error', status: 422, data: { error: 'no-applicable-declarations' } },
      '스타일을 찾지 못했습니다',
    ],
    [
      '429',
      {
        kind: 'error',
        status: 429,
        data: { error: 'too-many-requests', reason: 'rate-limit', retryAfterMs: 1_000 },
      },
      '요청이 너무 많습니다',
    ],
    ['502', { kind: 'error', status: 502, data: { error: 'upstream-auth-failed' } }, 'API 키를'],
    ['504', { kind: 'error', status: 504, data: { error: 'upstream-timeout' } }, '응답이 늦어'],
    ['network', { kind: 'error', status: 0 }, '데몬에 연결할 수 없어'],
  ])('keeps the local preview and never retries after %s (AC-16)', async (_n, envelope, text) => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    await flow.click('ai');
    await flow.reply(0, envelope);
    expect(flow.status()).toContain(text);
    expect(flow.target.style.getPropertyValue('background-color')).toBe('tomato');
    await flow.wait(60_000);
    expect(flow.generates).toHaveLength(1);
    expect(flow.configCalls()).toBe(2);
  });

  it('reports a client timeout and an unreachable daemon during config lookup (AC-16)', async () => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    await flow.click('ai');
    await flow.wait(10_000);
    expect(flow.status()).toContain('응답이 늦어');
    expect(flow.generates[0]?.signal.aborted).toBe(true);
    flow.setConfig({ kind: 'error', status: 0 });
    await flow.click('ai');
    expect(flow.status()).toContain('데몬에 연결할 수 없어');
    expect(flow.generates).toHaveLength(1);
    expect(flow.aiButton()).not.toBeNull();
    expect(flow.target.style.getPropertyValue('background-color')).toBe('tomato');
  });
});

describe('테두리 요청 (INT-20261225-011027)', () => {
  const BORDER = '1px solid rgb(8, 145, 178)';
  const confirmButton = (): HTMLButtonElement =>
    view?.container.querySelector(
      'button[data-style-request-preview-action="confirm"]',
    ) as HTMLButtonElement;

  it('색만 바꾸고 고쳐 입력·취소·요소 전환 때 원래 값으로 돌아온다 (AC-1·AC-9)', async () => {
    const flow = setup();
    flow.target.style.border = BORDER;
    const before = flow.target.style.cssText;
    flow.type('테두리 빨간색');
    await flow.wait(700);
    expect(flow.target.style.getPropertyValue('border-top-color')).toBe('red');
    expect(flow.target.style.getPropertyValue('border-top-width')).toBe('1px');
    expect(flow.target.style.getPropertyValue('border-top-style')).toBe('solid');

    flow.type('테두리 파란색');
    await flow.wait(700);
    expect(flow.target.style.getPropertyValue('border-top-color')).toBe('blue');
    await flow.click('cancel');
    expect(flow.target.style.cssText).toBe(before);

    await flow.click('apply');
    expect(flow.target.style.cssText).not.toBe(before);
    flow.select('change-2');
    expect(flow.target.style.cssText).toBe(before);
  });

  it('색과 모양을 나눠 말해도 두께가 남고 2개 속성으로 알린다 (AC-4·AC-8)', async () => {
    const flow = setup();
    flow.target.style.border = BORDER;
    flow.type('테두리 빨간색, 테두리 점선으로');
    await flow.wait(700);
    expect(flow.target.style.getPropertyValue('border-top-style')).toBe('dotted');
    expect(flow.target.style.getPropertyValue('border-top-color')).toBe('red');
    expect(flow.target.style.getPropertyValue('border-top-width')).toBe('1px');
    expect(flow.status()).toContain('2개 속성');
  });

  it('테두리가 없으면 안내하고 확정을 막으며, 섞인 요청은 나머지만 저장한다 (AC-5)', async () => {
    const flow = setup();
    flow.type('테두리 빨간색');
    await flow.wait(700);
    expect(flow.target.hasAttribute('style')).toBe(false);
    expect(flow.status()).toContain('테두리가 없는 부분이 있어요');
    expect(confirmButton().disabled).toBe(true);
    expect(flow.configCalls()).toBe(0);

    flow.type('테두리 빨간색, 배경 흰색');
    await flow.wait(700);
    expect(flow.target.style.getPropertyValue('border-top-color')).toBe('');
    expect(flow.status()).toContain('테두리가 없는 부분이 있어요');
    await flow.click('confirm');
    expect(flow.onConfirm).toHaveBeenCalledWith('change-1', [
      { property: 'background-color', value: 'white', source: '배경 흰색' },
    ]);
  });

  it('로컬 선언을 전부 건너뛰어도 남은 표현은 AI 로 이어진다', async () => {
    const flow = setup();
    flow.type('테두리 빨간색, 보기 좋게 배치해줘');
    await flow.wait(700);
    await flow.click('ai');
    expect(flow.phase()).toBe('generating');
    expect(flow.generates).toHaveLength(1);
    await flow.reply(0, okPatches(GRID_PATCH));
    expect(flow.phase()).toBe('applied');
    expect(flow.parent.style.getPropertyValue('display')).toBe('grid');
    expect(flow.target.hasAttribute('style')).toBe(false);
    expect(flow.status()).toContain('테두리가 없는 부분이 있어요');
  });

  it('AI 가 테두리를 만들면 건너뛴 로컬 색도 적용하고 저장한다', async () => {
    const flow = setup();
    flow.type('테두리 빨간색, 보기 좋게 배치해줘');
    await flow.wait(700);
    await flow.click('ai');
    await flow.reply(
      0,
      okPatches({
        target: 'self',
        declarations: [{ property: 'border', value: '2px solid blue' }],
      }),
    );
    expect(flow.target.style.getPropertyValue('border-top-color')).toBe('red');
    expect(flow.target.style.getPropertyValue('border-top-width')).toBe('2px');
    expect(flow.status()).not.toContain('테두리가 없는 부분이 있어요');
    await flow.click('confirm');
    expect(flow.onConfirm.mock.calls[0]?.[1].map(({ property }) => property)).toEqual([
      'border',
      'border-color',
    ]);
  });

  it('전부 건너뛴 상태에서 다시 실행해도 키 미설정 안내를 지웠다 다시 알리지 않는다', async () => {
    const flow = setup({
      config: { kind: 'ok', status: 200, data: { configured: false, provider: null, model: null } },
    });
    flow.type('테두리 빨간색, 보기 좋게 배치해줘');
    await flow.wait(700);
    expect(flow.phase()).toBe('not-configured');
    const notice = flow.notice();
    await flow.click('apply');
    expect(flow.notice()).toBe(notice);
  });

  it('추천을 넣으면 한 번만 적용하고 AI 를 부르지 않는다 (INT-20261225-011041 AC-2·AC-6)', async () => {
    const flow = setup();
    const options = () => view?.container.querySelectorAll<HTMLElement>('[role="option"]') ?? [];
    const write = vi.spyOn(flow.target.style, 'setProperty');
    flow.type('글자색 흰색, 배');
    act(() => options()[0]?.click());
    await flow.wait(0);
    expect(flow.textarea.value).toBe('글자색 흰색, 배경색 초록색');
    expect(flow.target.style.getPropertyValue('color')).toBe('white');
    expect(flow.target.style.getPropertyValue('background-color')).toBe('green');
    const count = write.mock.calls.length;
    expect(count).toBeGreaterThan(0);
    await flow.wait(2_000);
    expect(write).toHaveBeenCalledTimes(count);
    expect(flow.generates).toHaveLength(0);
    expect(flow.configCalls()).toBe(0);
    expect(options()).toHaveLength(0);
  });
});

describe('앞 요청 이어받기 (INT-20261225-011040)', () => {
  const start = (...requests: string[]) => {
    const flow = setup();
    const run = async (value: string) => {
      flow.type(value);
      await flow.enter();
    };
    const button = (name: string) =>
      [...(view?.container.querySelectorAll('button') ?? [])].find(
        ({ textContent }) => textContent === name,
      );
    const choose = async (name: string) => {
      act(() => button(name)?.click());
      await flow.wait(0);
    };
    const size = () => flow.target.style.getPropertyValue('font-size');
    const background = () => flow.target.style.getPropertyValue('background-color');
    const ready = (async () => {
      for (const request of requests) {
        await run(request);
      }
    })();
    return { ...flow, run, button, choose, size, background, ready };
  };

  it('조금 더·너무 커·한 번 더를 이어서 적용하고 문장을 바꿔 쓴다 (AC-1·2·3)', async () => {
    const flow = start('글자 크게');
    await flow.ready;
    await flow.run('조금 더');
    expect(flow.size()).toBe('1.375em');
    expect(flow.textarea.value).toBe('font-size: 1.375em');
    expect(flow.status()).toContain('이어서 적용했어요');
    await flow.run('한 번 더');
    await flow.run('조금만 더요');
    await flow.run('쫌만 더');
    expect(flow.size()).toBe('1.75em');
    await flow.run('너무 커 조금만 줄여');
    expect(flow.size()).toBe('1.625em');
    for (const value of ['아 너무 큰데요', 'little more']) {
      await flow.run(value);
      expect(flow.size()).toBe('');
    }
    await flow.run('조금 더');
    expect(flow.size()).toBe('1.5em');
    expect(flow.generates).toHaveLength(0);
  });

  it('자동 적용을 기다린 뒤 Enter 를 여러 번 눌러도 한 번만 바뀐다 (AC-13)', async () => {
    const flow = start('글자 크게');
    await flow.ready;
    flow.type('조금 더');
    await flow.wait(5_000);
    expect(flow.size()).toBe('1.25em');
    expect(flow.textarea.value).toBe('조금 더');
    expect(flow.status()).toContain('Enter를 누르면 직전 변경에 이어서 적용해요');
    await flow.enter();
    await flow.enter();
    await flow.wait(5_000);
    expect(flow.size()).toBe('1.375em');
    await flow.click('confirm');
    expect(flow.onConfirm.mock.calls[0]?.[1]).toMatchObject([
      { property: 'font-size', value: '1.375em' },
    ]);
  });

  it('작게 뒤의 조금 더는 더 작게다', async () => {
    const flow = start('글자 작게', '조금 더');
    await flow.ready;
    expect(flow.size()).toBe('0.75em');
  });

  it('수치와 배수를 더한다 (AC-4)', async () => {
    const flow = start('패딩 10px', '5px만 더');
    await flow.ready;
    expect(flow.target.style.padding).toBe('15px');
    await flow.run('두 배로');
    expect(flow.target.style.padding).toBe('30px');
    await flow.run('1em 더');
    expect(flow.target.style.padding).toBe('30px');
    expect(flow.status()).toContain('단위가 달라요');
  });

  it('줄인 뒤에도 수치를 말한 더는 더하고, 수치가 없으면 직전 방향을 따른다 (FR-5)', async () => {
    const flow = start('패딩 20px', '10px 줄여줘', '5px만 더');
    await flow.ready;
    expect(flow.target.style.padding).toBe('15px');
    await flow.run('조금 줄여');
    await flow.run('조금 더');
    await flow.run('한 번 더');
    expect(flow.target.style.padding).toBe('3px');
  });

  it('둘 이상이면 고르게 하고 고르기 전에는 바꾸지 않는다 (AC-5)', async () => {
    const flow = start('글자 크게, 배경 파란색', '조금 더');
    await flow.ready;
    expect(flow.size()).toBe('1.25em');
    await flow.choose('배경색');
    expect(flow.status()).toContain('원하는 색을 적어 주세요');
    expect(flow.background()).toBe('blue');
    await flow.enter();
    await flow.choose('글자 크기');
    expect(flow.size()).toBe('1.375em');
    expect(flow.textarea.value).toBe('font-size: 1.375em, 배경 파란색');
    expect(flow.button('글자 크기')).toBeUndefined();
    await flow.run('글자 더 크게');
    expect(flow.size()).toBe('1.5em');
    await flow.run('조금 더');
    await flow.choose('닫기');
    expect(flow.button('글자 크기')).toBeUndefined();
    expect(flow.size()).toBe('1.5em');
  });

  it('조절할 수 없으면 앞 미리보기를 유지하고 안내한다 (AC-6·AC-12)', async () => {
    const flow = start('글자색 파란색', '조금 더');
    await flow.ready;
    expect(flow.target.style.color).toBe('blue');
    expect(flow.status()).toContain('원하는 색을 적어 주세요');
    await flow.run('패딩 0');
    await flow.run('조금 더 줄여');
    expect(flow.target.style.padding).toBe('0px');
    expect(flow.status()).toContain('더 줄일 수 없어요');
  });

  it('한 단계씩 되돌리고 전체를 취소한다 (AC-7·AC-8)', async () => {
    const flow = start('글자색 파란색', '글자색 빨간색', '아까 걸로');
    await flow.ready;
    expect(flow.target.style.color).toBe('blue');
    expect(flow.textarea.value).toBe('글자색 파란색');
    await flow.run('방금 거 취소');
    expect(flow.target.style.color).toBe('');
    expect(flow.textarea.value).toBe('');
    await flow.run('조금 더');
    expect(flow.status()).toContain('먼저 바꿀 것을 적어 주세요');
    await flow.run('글자 크게');
    await flow.run('배경 노란색');
    await flow.run('다 취소');
    expect(flow.target.getAttribute('style') ?? '').toBe('');
    expect(flow.textarea.value).toBe('');
    await flow.run('조금 더');
    expect(flow.size()).toBe('');
  });

  it('섞어 쓴 요청과 바꾸기 (AC-9)', async () => {
    const flow = start('글자 크게', '조금 더, 글자색 흰색');
    await flow.ready;
    expect([flow.size(), flow.target.style.color]).toEqual(['1.375em', 'white']);
    await flow.run('방금 거 말고 배경만 노란색');
    expect([flow.size(), flow.target.style.color, flow.background()]).toEqual(['', '', 'yellow']);
    await flow.run('글자 크게');
    await flow.run('조금 더, 예쁘게');
    expect(flow.size()).toBe('1.375em');
    expect(flow.textarea.value).toBe('font-size: 1.375em, 예쁘게');
    expect(flow.status()).toContain('예쁘게');
  });

  it('입력란을 비우거나 해석에 실패해도 이력은 남고, 취소하거나 요소를 바꾸면 지운다 (AC-10·AC-11)', async () => {
    const flow = start('글자 크게');
    await flow.ready;
    flow.type('');
    expect(flow.size()).toBe('');
    await flow.run('조금 더');
    expect(flow.size()).toBe('1.375em');
    await flow.run('예쁘게');
    await flow.run('조금 더');
    expect(flow.size()).toBe('1.5em');
    await flow.click('cancel');
    await flow.run('조금 더');
    expect(flow.size()).toBe('');
    await flow.run('글자 크게');
    // 전송·층·범위 전환이 부른다.
    act(() => controller?.clearActive());
    await flow.run('조금 더');
    expect(flow.size()).toBe('');
    await flow.run('글자 크게');
    flow.select('change-2');
    flow.select('change-1');
    await flow.run('조금 더');
    expect(flow.size()).toBe('');
  });

  it('이어 쓴 자동 적용은 한 단계다 (FR-2)', async () => {
    const flow = start('글자색 빨간색');
    await flow.ready;
    for (const value of ['배경 파란색', '배경 파란색, 글자 크게']) {
      flow.type(value);
      await flow.wait(700);
    }
    await flow.run('아까 걸로');
    expect(flow.background()).toBe('');
    expect(flow.target.style.color).toBe('red');
  });

  it('상태가 붙은 값은 상태를 지킨 채 조절한다', async () => {
    const flow = start(
      '배경 파란색, 마우스 올리면 배경 빨간색 글자 크게, 부드럽게 바뀌게',
      '글자 더 크게',
    );
    await flow.ready;
    expect(flow.textarea.value).toBe(
      '배경 파란색, 마우스 올리면 배경 빨간색, 마우스 올리면 font-size: 1.375em, 부드럽게 바뀌게',
    );
    await flow.run('조금 더, 글자색 흰색');
    await flow.choose('마우스 올리면 글자 크기');
    await flow.click('confirm');
    expect(flow.onConfirm.mock.calls[0]?.[1].map(({ source: _source, ...entry }) => entry)).toEqual(
      [
        { property: 'background-color', value: 'blue' },
        { property: 'color', value: 'white' },
        { property: 'transition', value: 'background-color 0.2s, font-size 0.2s' },
        { property: 'background-color', value: 'red', state: 'hover' },
        { property: 'font-size', value: '1.5em', state: 'hover' },
      ],
    );
  });

  it('고른 답과 고르지 않은 버튼을 지킨다', async () => {
    const flow = start('글자 크게, 그림자 넣어줘, 여백 넓게');
    await flow.ready;
    await flow.choose(
      [...(view?.container.querySelectorAll('button') ?? [])].find((it) =>
        it.textContent?.startsWith('보통 0'),
      )?.textContent ?? '',
    );
    const shadow = flow.target.style.boxShadow;
    expect(shadow).not.toBe('');
    await flow.run('글자 더 크게');
    expect(flow.size()).toBe('1.375em');
    expect(flow.target.style.boxShadow).toBe(shadow);
    expect(flow.button('안쪽 여백')).toBeDefined();
  });

  it('AI 결과가 있거나 만드는 중이면 그대로 두고 안내한다', async () => {
    const flow = start('글자 크게, 예쁘게');
    await flow.ready;
    await flow.click('ai');
    await flow.run('조금 더');
    expect(flow.status()).toContain('AI 미리보기를 먼저 확정하거나 취소해 주세요');
    expect(flow.generates[0]?.signal.aborted).toBe(false);
    await flow.reply(
      0,
      okPatches({ target: 'self', declarations: [{ property: 'opacity', value: '0.5' }] }),
    );
    await flow.run('조금 더');
    expect([flow.size(), flow.target.style.opacity]).toEqual(['1.25em', '0.5']);
    await flow.click('ai');
    expect(flow.generates).toHaveLength(1);
    await flow.click('confirm');
    expect(flow.textarea.value).toBe('글자 크게, 예쁘게');
  });

  it('500자를 넘으면 적용하지 않는다', async () => {
    const long = `글자 크게, ${'가'.repeat(485)}`;
    const flow = start(long, '조금 더');
    await flow.ready;
    expect(flow.size()).toBe('1.25em');
    expect(flow.status()).toContain('500자를 넘어요');
  });
});
