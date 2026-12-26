import { act, useState } from 'react';
import {
  PostStylePreviewGenerateRequestSchema,
  type PostStylePreviewGenerateRequest,
  type StylePreviewPatch,
} from '@csspicker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StyleRequestInput } from '../components/StyleRequestInput';
import { createDaemonAdapter } from '../lib/edit-store/daemon-adapter';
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
const PARTIAL_REQUEST = '배경색 토마토, 3*3 배열로 해줘';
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
  let config: DaemonEnvelope = options.config ?? {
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
      daemon,
    });
    controller = preview;
    return (
      <StyleRequestInput
        value={value}
        onChange={setValue}
        onPreviewApply={preview.apply}
        onPreviewSchedule={preview.schedule}
        onPreviewCancel={preview.cancel}
        onPreviewConfirm={preview.confirm}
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
    setConfig: (next: DaemonEnvelope) => {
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
    click: async (action: 'apply' | 'cancel' | 'confirm') => {
      await act(async () => {
        (
          container.querySelector(
            `button[data-style-request-preview-action="${action}"]`,
          ) as HTMLButtonElement
        ).click();
        await vi.advanceTimersByTimeAsync(0);
      });
    },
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
      container
        .querySelector('[data-style-preview-llm]')
        ?.getAttribute('data-style-preview-llm') ?? null,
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

  it('runs once 700ms after the last input and once for an immediate apply (AC-3)', async () => {
    const flow = setup();
    flow.type('3*3 배');
    await flow.wait(600);
    flow.type('3*3 배열');
    await flow.wait(600);
    expect(flow.generates).toHaveLength(0);
    await flow.wait(100);
    expect(flow.generates).toHaveLength(1);

    flow.type('4*4 배열');
    await flow.click('apply');
    expect(flow.generates).toHaveLength(2);
    await flow.wait(2_000);
    expect(flow.generates).toHaveLength(2);
  });

  it('runs while still composing once the input pauses, without repeating on compositionend (AC-3)', async () => {
    const flow = setup();
    flow.compose('compositionstart');
    flow.type('3*3 배');
    await flow.wait(600);
    flow.type('3*3 배열');
    await flow.wait(699);
    expect(flow.generates).toHaveLength(0);
    // 조합 중인 입력창에 값을 다시 쓰면 조합이 끊긴다.
    const writes = vi.spyOn(flow.textarea, 'value', 'set');
    await flow.wait(1);
    expect(flow.generates.map(({ body }) => body.request)).toEqual(['3*3 배열']);
    await flow.reply(0, okPatches(GRID_PATCH));
    expect(flow.phase()).toBe('applied');
    expect(flow.textarea.value).toBe('3*3 배열');
    expect(writes).not.toHaveBeenCalled();
    writes.mockRestore();

    flow.compose('compositionend');
    flow.type('3*3 배열');
    await flow.wait(3_000);
    expect(flow.generates).toHaveLength(1);
    expect(flow.phase()).toBe('applied');
  });

  it('shows the provider switched after the first automatic run (FR-12·FR-18)', async () => {
    const flow = setup();
    flow.type(GRID_REQUEST);
    await flow.wait(700);
    expect(flow.status()).toContain('Anthropic AI로');
    flow.setConfig({
      kind: 'ok',
      status: 200,
      data: { configured: true, provider: 'openai', model: 'm' },
    });
    flow.type(`${GRID_REQUEST}!`);
    await flow.wait(700);
    expect(flow.generates).toHaveLength(2);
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
  });

  it('never calls the provider when unconfigured and picks up a new key on the next automatic run (AC-4·AC-16)', async () => {
    const flow = setup({
      config: { kind: 'ok', status: 200, data: { configured: false, provider: null, model: null } },
    });
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    expect(flow.phase()).toBe('not-configured');
    expect(flow.target.style.getPropertyValue('background-color')).toBe('tomato');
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
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    expect(flow.configCalls()).toBe(3);
    expect(flow.status()).toContain('Google AI로');
    expect(flow.generates).toHaveLength(1);
  });

  it('never calls the provider for detached or ambiguous targets (AC-4)', async () => {
    const detached = setup({ token: 'i-missing' });
    detached.type(GRID_REQUEST);
    await detached.wait(700);
    expect(detached.generates).toHaveLength(0);
    expect(detached.status()).toContain('대상 요소를 찾지 못해');
    view?.unmount();
    session?.destroy();
    cleanupDom();

    const ambiguous = setup();
    ambiguous.page.append(ambiguous.target.cloneNode(true));
    ambiguous.type(PARTIAL_REQUEST);
    await ambiguous.wait(700);
    ambiguous.type(GRID_REQUEST);
    await ambiguous.wait(700);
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
    expect(flow.generates).toHaveLength(1);
    await interrupt(flow);
    expect(flow.generates[0]?.signal.aborted).toBe(true);
    const before = [flow.status(), flow.target.style.cssText];
    await flow.reply(0, okPatches(GRID_PATCH));
    expect([flow.status(), flow.target.style.cssText]).toEqual(before);
    expect(flow.parent.hasAttribute('style')).toBe(false);
    expect(flow.phase()).not.toBe('generating');
  });

  it('keeps local values over LLM values in the preview and in confirmed edits (AC-12·AC-17)', async () => {
    const flow = setup();
    flow.type('안쪽 여백 10px, 3*3 배열로 해줘');
    await flow.wait(700);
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

  it('confirms a parent-only result without touching edits (AC-17)', async () => {
    const flow = setup();
    flow.type(GRID_REQUEST);
    await flow.wait(700);
    await flow.reply(0, okPatches(GRID_PATCH));
    await flow.click('confirm');
    expect(flow.onConfirm).not.toHaveBeenCalled();
    expect(flow.parent.hasAttribute('style')).toBe(false);
    expect(flow.status()).toBe('');
  });

  it('sends only the sentence, local declarations and structure (AC-14)', async () => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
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
    await flow.reply(0, envelope);
    expect(flow.status()).toContain(text);
    expect(flow.target.style.getPropertyValue('background-color')).toBe('tomato');
    await flow.wait(60_000);
    expect(flow.generates).toHaveLength(1);
    expect(flow.configCalls()).toBe(1);
  });

  it('reports a client timeout and an unreachable daemon during config lookup (AC-16)', async () => {
    const flow = setup();
    flow.type(PARTIAL_REQUEST);
    await flow.wait(700);
    await flow.wait(10_000);
    expect(flow.status()).toContain('응답이 늦어');
    expect(flow.generates[0]?.signal.aborted).toBe(true);
    flow.setConfig({ kind: 'error', status: 0 });
    await flow.click('apply');
    expect(flow.status()).toContain('데몬에 연결할 수 없어');
    expect(flow.generates).toHaveLength(1);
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
    flow.type('테두리 빨간색, 3*3 배열로 해줘');
    await flow.wait(700);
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
    flow.type('테두리 빨간색, 3*3 배열로 해줘');
    await flow.wait(700);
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
    flow.type('테두리 빨간색, 3*3 배열로 해줘');
    await flow.wait(700);
    expect(flow.phase()).toBe('not-configured');
    const notice = flow.notice();
    await flow.click('apply');
    expect(flow.notice()).toBe(notice);
  });
});
