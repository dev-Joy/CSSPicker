import { act } from 'react';
import type { DocumentTarget, PseudoState } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../testing/render';
import type { LayoutIntent } from '../layout/layout-intent';
import { applyInlineStylePreview, clearInlineStylePreview } from '../preview/inline-style';
import {
  FEATURE_MESSAGE_TYPES,
  type InlineStylePreviewSetPayload,
  type PreviewTargets,
} from '../messages/types';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import type { ParsedStyleDeclaration } from './parse-style-request';
import type { StyleChoicePick, StyleRequestChoice } from './style-choice';
import {
  useStyleRequestPreview,
  type StyleRequestPreviewController,
  type StyleRequestPreviewMessage,
  type StyleRequestPreviewSubscribe,
  type UseStyleRequestPreviewOptions,
} from './use-style-request-preview';

const TARGETS: PreviewTargets = { scope: 'instance', mountTokens: ['i-1'] };

const DOCUMENT_TARGET: DocumentTarget = {
  kind: 'single-html',
  documentPath: '/index.html',
  selector: '#target',
  selectorUnique: true,
  matchCount: 1,
  classTokens: [],
  styleRules: [],
};

type HarnessProps = {
  readonly changeId: string | null;
  readonly sendMessage: (message: StyleRequestPreviewMessage) => unknown;
  readonly subscribe: StyleRequestPreviewSubscribe;
  readonly onConfirmDeclarations: (
    changeId: string,
    declarations: readonly ParsedStyleDeclaration[],
  ) => void;
  readonly documentTarget?: DocumentTarget;
  readonly itemState?: PseudoState;
  readonly daemon?: UseStyleRequestPreviewOptions['daemon'];
};

let latest: StyleRequestPreviewController | null = null;

const Harness = ({
  changeId,
  sendMessage,
  subscribe,
  onConfirmDeclarations,
  documentTarget,
  itemState,
  daemon,
}: HarnessProps) => {
  const controller = useStyleRequestPreview({
    changeId,
    targets: TARGETS,
    ...(documentTarget === undefined ? {} : { documentTarget }),
    tabId: 7,
    frameId: 0,
    sendMessage,
    subscribe,
    onConfirmDeclarations,
    ...(itemState === undefined ? {} : { itemState }),
    ...(daemon === undefined ? {} : { daemon }),
  });
  latest = controller;
  return <div data-preview-state={controller.state?.status ?? 'none'} />;
};

const createBus = () => {
  const listeners = new Set<(message: unknown) => void>();
  const subscribe: StyleRequestPreviewSubscribe = (listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const emit = (message: unknown): void => {
    for (const listener of [...listeners]) {
      listener(message);
    }
  };
  return { subscribe, emit, size: () => listeners.size };
};

const setup = (
  options: {
    readonly changeId?: string | null;
    readonly documentTarget?: DocumentTarget;
  } = {},
) => {
  const bus = createBus();
  const sendMessage = vi.fn((_message: StyleRequestPreviewMessage) => Promise.resolve(undefined));
  const onConfirmDeclarations =
    vi.fn<(changeId: string, declarations: readonly ParsedStyleDeclaration[]) => void>();
  const view = render(
    <Harness
      changeId={options.changeId === undefined ? 'change-1' : options.changeId}
      sendMessage={sendMessage}
      subscribe={bus.subscribe}
      onConfirmDeclarations={onConfirmDeclarations}
      {...(options.documentTarget === undefined ? {} : { documentTarget: options.documentTarget })}
    />,
  );
  return { view, bus, sendMessage, onConfirmDeclarations };
};

afterEach(() => {
  latest = null;
  cleanupDom();
  vi.restoreAllMocks();
});

describe('useStyleRequestPreview (INT-20261218-123839 FR-03~FR-07)', () => {
  it('ignores empty input and sends nothing', () => {
    const { sendMessage } = setup();
    act(() => latest?.apply('   '));
    expect(sendMessage).not.toHaveBeenCalled();
    expect(latest?.state).toBeNull();
  });

  it('sends SET with envelope and declarations, then tracks optimistic partial state (AC-08)', () => {
    const { sendMessage, bus } = setup({ documentTarget: DOCUMENT_TARGET });
    act(() => latest?.apply('배경색 토마토, 예쁘게'));

    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET,
      tabId: 7,
      frameId: 0,
      payload: {
        tabId: 7,
        changeId: 'change-1',
        declarations: [{ property: 'background-color', value: 'tomato' }],
        targets: TARGETS,
        documentTarget: DOCUMENT_TARGET,
        requestSeq: 1,
      },
    });
    expect(latest?.state).toMatchObject({
      active: true,
      status: 'partial',
      appliedCount: 1,
    });
    expect(latest?.state?.failures).toHaveLength(1);
    expect(latest?.state?.failures[0]?.reason).toBe('relative-or-ambiguous');

    act(() =>
      bus.emit({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: { changeId: 'change-1', applied: true, appliedCount: 1 },
      }),
    );
    expect(latest?.state).toMatchObject({
      active: true,
      status: 'partial',
      appliedCount: 1,
    });
  });

  it('sends CLEAR and reports failed state when there are no declarations', () => {
    const { sendMessage } = setup();
    act(() => latest?.apply('예쁘게'));
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7 },
    });
    expect(latest?.state).toMatchObject({ active: false, status: 'failed', appliedCount: 0 });
    expect(latest?.state?.failures).toHaveLength(1);
  });

  it('cancel sends CLEAR with changeId and resets state', () => {
    const { sendMessage } = setup();
    act(() => latest?.apply('배경색 토마토'));
    sendMessage.mockClear();
    act(() => latest?.cancel());
    expect(sendMessage).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, changeId: 'change-1' },
    });
    expect(latest?.state).toBeNull();
  });

  it('confirm sends CLEAR, resets state and forwards parsed declarations', () => {
    const { sendMessage, onConfirmDeclarations } = setup();
    act(() => latest?.apply('배경색 토마토, 모서리 8px'));
    sendMessage.mockClear();
    act(() => latest?.confirm());
    expect(sendMessage).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, changeId: 'change-1' },
    });
    expect(latest?.state).toBeNull();
    expect(onConfirmDeclarations).toHaveBeenCalledWith('change-1', [
      { property: 'background-color', value: 'tomato', source: '배경색 토마토' },
      { property: 'border-radius', value: '8px', source: '모서리 8px' },
    ]);
  });

  it('does not confirm without active declarations', () => {
    const { onConfirmDeclarations } = setup();
    act(() => latest?.apply('예쁘게'));
    act(() => latest?.confirm());
    expect(onConfirmDeclarations).not.toHaveBeenCalled();
  });

  it('maps RESULT failures to detached/ambiguous/failed and ignores stale changeIds', () => {
    const { bus } = setup();
    act(() => latest?.apply('배경색 토마토'));
    act(() =>
      bus.emit({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: { changeId: 'other', applied: true, appliedCount: 1 },
      }),
    );
    expect(latest?.state?.status).toBe('applied');
    act(() =>
      bus.emit({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: { changeId: 'change-1', applied: false, appliedCount: 0, reason: 'detached' },
      }),
    );
    expect(latest?.state).toMatchObject({ active: false, status: 'detached', appliedCount: 0 });

    act(() => latest?.apply('모서리 8px'));
    act(() =>
      bus.emit({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: { changeId: 'change-1', applied: false, appliedCount: 0, reason: 'ambiguous' },
      }),
    );
    expect(latest?.state).toMatchObject({ active: false, status: 'ambiguous' });

    act(() => latest?.apply('모서리 8px'));
    act(() =>
      bus.emit({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: {
          changeId: 'change-1',
          applied: false,
          appliedCount: 0,
          reason: 'safety-rejected',
        },
      }),
    );
    expect(latest?.state).toMatchObject({ active: false, status: 'failed' });
  });

  it('sends CLEAR on item changeId change and on unmount (FR-06)', () => {
    const { view, sendMessage } = setup();
    act(() => latest?.apply('배경색 토마토'));
    sendMessage.mockClear();

    view.rerender(
      <Harness
        changeId="change-2"
        sendMessage={sendMessage}
        subscribe={createBus().subscribe}
        onConfirmDeclarations={() => undefined}
      />,
    );
    expect(sendMessage).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, changeId: 'change-1' },
    });
    expect(latest?.state).toBeNull();

    sendMessage.mockClear();
    act(() => latest?.apply('배경색 토마토'));
    sendMessage.mockClear();
    view.unmount();
    expect(sendMessage).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, changeId: 'change-2' },
    });
  });

  it('clearActive sends CLEAR for active preview and clears state', () => {
    const { sendMessage } = setup();
    act(() => latest?.apply('배경색 토마토'));
    sendMessage.mockClear();
    act(() => latest?.clearActive());
    expect(sendMessage).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 7,
      frameId: 0,
      payload: { tabId: 7, changeId: 'change-1' },
    });
    expect(latest?.state).toBeNull();
  });

  it('unsubscribes on unmount and ignores malformed messages', () => {
    const bus = createBus();
    const sendMessage = vi.fn(() => Promise.resolve(undefined));
    const view = render(
      <Harness
        changeId="change-1"
        sendMessage={sendMessage}
        subscribe={bus.subscribe}
        onConfirmDeclarations={() => undefined}
      />,
    );
    expect(bus.size()).toBe(1);
    act(() => bus.emit('not-a-record'));
    act(() => bus.emit({ type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT, payload: {} }));
    expect(latest?.state).toBeNull();
    view.unmount();
    expect(bus.size()).toBe(0);
  });

  it('keeps a RESULT emitted synchronously inside sendMessage (B-1)', () => {
    const { bus, sendMessage } = setup();
    sendMessage.mockImplementation((message) => {
      if (message.type === FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET) {
        bus.emit({
          type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
          payload: { changeId: 'change-1', applied: false, appliedCount: 0, reason: 'detached' },
        });
      }
      return Promise.resolve(undefined);
    });
    act(() => latest?.apply('배경색 토마토'));
    expect(latest?.state).toMatchObject({ active: false, status: 'detached', appliedCount: 0 });
  });
});

describe('건너뛴 테두리 선언 (INT-20261225-011027 FR-5)', () => {
  const emitResult = (
    bus: ReturnType<typeof createBus>,
    payload: Record<string, unknown>,
  ): void => {
    act(() =>
      bus.emit({
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: { changeId: 'change-1', ...payload },
      }),
    );
  };

  it('확정에서 빼고 실패로 알린다 (AC-5)', () => {
    const { bus, onConfirmDeclarations } = setup();
    act(() => latest?.apply('테두리 빨간색, 배경 흰색'));
    emitResult(bus, { applied: true, appliedCount: 1, skippedProperties: ['border-color'] });
    expect(latest?.state).toEqual({
      active: true,
      status: 'partial',
      appliedCount: 1,
      failures: [{ input: '테두리 빨간색', reason: 'no-border', deferredToAgent: false }],
    });
    act(() => latest?.confirm());
    expect(onConfirmDeclarations).toHaveBeenCalledWith('change-1', [
      { property: 'background-color', value: 'white', source: '배경 흰색' },
    ]);
  });

  it('같은 구절의 선언 2개는 실패 1건이고, 전부 건너뛰면 저장하지 않는다', () => {
    const { bus, onConfirmDeclarations } = setup();
    act(() => latest?.apply('테두리 1px 회색'));
    emitResult(bus, {
      applied: false,
      appliedCount: 0,
      reason: 'nothing-applied',
      skippedProperties: ['border-width', 'border-color'],
    });
    expect(latest?.state).toEqual({
      active: false,
      status: 'failed',
      appliedCount: 0,
      failures: [{ input: '테두리 1px 회색', reason: 'no-border', deferredToAgent: false }],
    });
    act(() => latest?.confirm());
    expect(onConfirmDeclarations).not.toHaveBeenCalled();
  });

  it('두 선언이 모두 적용되면 2개를 저장한다 (AC-4)', () => {
    const { bus, onConfirmDeclarations } = setup();
    act(() => latest?.apply('테두리 1px 회색'));
    emitResult(bus, { applied: true, appliedCount: 2 });
    expect(latest?.state).toMatchObject({ status: 'applied', appliedCount: 2 });
    act(() => latest?.confirm());
    expect(onConfirmDeclarations.mock.calls[0]?.[1]).toHaveLength(2);
  });
});

describe('배치 의도 (INT-20261225-011031)', () => {
  const row: LayoutIntent = { kind: 'direction', value: 'row', source: '가로' };
  const gap = (value: string): LayoutIntent => ({
    kind: 'gap',
    axis: 'both',
    value,
    source: `요소 사이 간격 ${value}`,
  });
  const center: LayoutIntent = {
    kind: 'align',
    axis: 'choose',
    value: 'center',
    source: '가운데로',
  };

  /** 실제 적용 함수로 회신한다. */
  const setupLayout = (
    props: Partial<HarnessProps> = {},
    markup = '<section id="box"><p></p><div data-cp-mount="i-1"></div></section>',
  ) => {
    document.body.innerHTML = markup;
    const bus = createBus();
    const sent: InlineStylePreviewSetPayload[] = [];
    const sendMessage = ({ type, payload }: StyleRequestPreviewMessage): void => {
      if (type === FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR) {
        clearInlineStylePreview(document);
      } else if (type === FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_REQUEST) {
        const { changeId, requestSeq } = payload as InlineStylePreviewSetPayload;
        bus.emit({
          type: FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_RESULT,
          payload: { changeId, requestSeq, ok: true, context: {} },
        });
      } else {
        const set = payload as InlineStylePreviewSetPayload;
        sent.push(set);
        const { layoutElements: _elements, ...result } = applyInlineStylePreview(document, {
          ...set,
          target: { scope: 'instance', mountTokens: ['i-1'] },
        });
        bus.emit({
          type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
          payload: { changeId: set.changeId, requestSeq: set.requestSeq, ...result },
        });
      }
    };
    const onConfirm = vi.fn();
    const view = (changeId: string, extra: Partial<HarnessProps> = {}) => (
      <Harness
        changeId={changeId}
        sendMessage={sendMessage}
        subscribe={bus.subscribe}
        onConfirmDeclarations={onConfirm}
        {...props}
        {...extra}
      />
    );
    const { rerender } = render(view('change-1'));
    const box = document.getElementById('box') as HTMLElement;
    return {
      box,
      sent,
      onConfirm,
      select: (id: string) => rerender(view(id)),
      setBlocked: () => rerender(view('change-1', { itemState: 'hover' })),
    };
  };

  afterEach(() => {
    clearInlineStylePreview(document);
    document.body.innerHTML = '';
  });

  it('applies controls at once, accumulates them and confirms the parent separately', () => {
    const { box, onConfirm } = setupLayout();
    act(() => latest?.applyLayout(row));
    act(() => latest?.applyLayout(gap('10px')));
    act(() => latest?.applyLayout(gap('12px')));
    expect(box.style.gap).toBe('12px');
    expect(latest?.state).toMatchObject({
      active: true,
      status: 'applied',
      appliedCount: 3,
      layout: { target: 'parent', affectedCount: 2 },
    });
    act(() => latest?.confirm());
    expect(onConfirm).toHaveBeenCalledWith('change-1', [], {
      declarations: [
        expect.objectContaining({ property: 'display', value: 'flex' }),
        expect.objectContaining({ property: 'flex-direction', value: 'row' }),
        expect.objectContaining({ property: 'gap', value: '12px' }),
      ],
      affectedCount: 2,
    });
    expect(box.hasAttribute('style')).toBe(false);
    act(() => latest?.applyLayout(gap('5px')));
    expect(latest?.state?.active).toBe(false);
  });

  it('고르기만 열려 있으면 확정해도 버튼을 남기고 저장하지 않는다', () => {
    const { onConfirm } = setupLayout({}, '<section id="box"><img data-cp-mount="i-1"></section>');
    act(() => latest?.apply('사진 비율 유지'));
    expect(latest?.state?.choices).toHaveLength(1);
    act(() => latest?.confirm());
    expect(latest?.state?.choices).toHaveLength(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('lets the last operation win between text and controls', () => {
    const { box } = setupLayout();
    act(() => latest?.apply('가로로 나란히, 간격 10px'));
    act(() => latest?.applyLayout(gap('20px')));
    expect(box.style.gap).toBe('20px');
    act(() => latest?.apply('가로로 나란히, 간격 10px, 글자색 빨강'));
    expect(box.style.gap).toBe('20px');
    act(() => latest?.apply('가로로 나란히, 간격 30px, 글자색 빨강'));
    expect(box.style.gap).toBe('30px');
  });

  it('flushes scheduled text with a control and keeps controls when the text is emptied', () => {
    const { box } = setupLayout();
    act(() => latest?.schedule('글자색 빨강'));
    act(() => latest?.applyLayout(row));
    const self = box.lastElementChild as HTMLElement;
    expect([box.style.display, self.style.color]).toEqual(['flex', 'red']);
    act(() => latest?.schedule(''));
    expect([box.style.display, self.style.color]).toEqual(['flex', '']);
    act(() => latest?.resetLayout());
    expect(box.hasAttribute('style')).toBe(false);
    expect(latest?.state).toBeNull();
  });

  it('reports what must be chosen first without keeping the hint as a parser failure', () => {
    setupLayout();
    act(() => latest?.applyLayout(gap('10px')));
    expect(latest?.state).toMatchObject({
      active: false,
      status: 'failed',
      failures: [
        {
          input: '요소 사이 간격 10px',
          deferredToAgent: false,
          hint: '먼저 가로 또는 세로를 고르세요',
        },
      ],
    });
  });

  it('무효 값은 문장·컨트롤 어느 쪽으로도 저장하지 않는다', () => {
    const { box, onConfirm } = setupLayout();
    const operations: readonly (() => void)[] = [
      () => latest?.applyLayout({ kind: 'columns', count: 2.5, source: '한 줄 개수 2.5' }),
      () => latest?.applyLayout(row, gap('10pz')),
      () => latest?.apply('간격 10pz'),
      () => latest?.apply('justify-content: middle'),
      () => latest?.apply('gap: abc'),
    ];
    for (const operation of operations) {
      act(operation);
      expect(latest?.state?.failures).toContainEqual(
        expect.objectContaining({ reason: 'invalid-value' }),
      );
      act(() => latest?.confirm());
      act(() => latest?.cancel());
      expect(box.hasAttribute('style')).toBe(false);
    }
    const saved = JSON.stringify(onConfirm.mock.calls);
    expect(saved).not.toMatch(/2\.5|10pz|middle|abc/);
  });

  it('keeps answers for the edit item and asks again for the next one', () => {
    const { box, sent, select } = setupLayout();
    act(() => latest?.apply('가로로 나란히, 가운데로 보내줘'));
    expect(latest?.state).toMatchObject({ active: true, layout: { choices: ['axis'] } });
    act(() => latest?.choose({ axis: 'both' }));
    expect([box.style.justifyContent, box.style.alignItems]).toEqual(['center', 'center']);
    act(() => latest?.cancel());
    act(() => latest?.applyLayout(row));
    act(() => latest?.applyLayout(center));
    expect(box.style.alignItems).toBe('center');
    select('change-2');
    act(() => latest?.applyLayout(row));
    expect(sent.at(-1)?.answers).toEqual({});
  });

  it('stores an unanswered or unchanged layout nowhere', () => {
    const { onConfirm } = setupLayout();
    act(() => latest?.applyLayout(center));
    act(() => latest?.confirm());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('refuses layout while another state is edited', () => {
    const { box, sent } = setupLayout({ itemState: 'hover' });
    act(() => latest?.apply('가로로 나란히'));
    expect(sent).toEqual([]);
    expect(box.hasAttribute('style')).toBe(false);
    expect(latest?.state?.failures).toEqual([
      expect.objectContaining({ hint: '배치는 기본 상태에서 바꿔 주세요' }),
    ]);
  });

  it.each([
    ['부모', undefined],
    ['안쪽', '<section id="box"><div data-cp-mount="i-1"><i></i><i></i></div></section>'],
  ])('saves no layout when the state changed before confirming (%s)', (_name, markup) => {
    const { onConfirm, setBlocked } = setupLayout({}, markup);
    act(() => latest?.apply('글자색 빨강, 가로로 나란히'));
    act(() => latest?.applyLayout(gap('10px')));
    setBlocked();
    act(() => latest?.confirm());
    expect(onConfirm.mock.calls).toEqual([
      ['change-1', [expect.objectContaining({ property: 'color', value: 'red' })]],
    ]);
    expect(latest?.state).toMatchObject({
      active: false,
      status: 'partial',
      appliedCount: 1,
      failures: [
        { input: '가로로 나란히', hint: '배치는 기본 상태에서 바꿔 주세요' },
        { input: '요소 사이 간격 10px', hint: '배치는 기본 상태에서 바꿔 주세요' },
      ],
    });
  });

  it('saves AI parent values under local ones and keeps them while a control changes', async () => {
    const daemon = {
      getStylePreviewConfig: vi.fn().mockResolvedValue({
        kind: 'ok',
        config: { configured: true, provider: 'openai' },
      }),
      generateStylePreview: vi.fn().mockResolvedValue({
        kind: 'ok',
        response: {
          droppedCount: 0,
          patches: [
            {
              target: 'parent',
              declarations: [
                { property: 'display', value: 'grid' },
                { property: 'align-items', value: 'center' },
              ],
            },
            { target: 'children', declarations: [{ property: 'color', value: 'red' }] },
          ],
        },
      }),
    };
    const { box, onConfirm } = setupLayout({ daemon });
    await act(async () => latest?.requestAi('보기 좋게 배치해줘'));
    expect(box.style.display).toBe('grid');
    expect(latest?.state).toMatchObject({ active: true, parentChildCount: 2 });
    act(() => latest?.applyLayout(row));
    expect([box.style.display, box.style.alignItems]).toEqual(['flex', 'center']);
    act(() => latest?.confirm());
    expect(daemon.generateStylePreview).toHaveBeenCalledTimes(1);
    const parent = onConfirm.mock.calls[0]?.[2];
    expect(parent.affectedCount).toBe(2);
    expect(
      parent.declarations.map(({ property, value }: ParsedStyleDeclaration) => [property, value]),
    ).toEqual([
      ['align-items', 'center'],
      ['display', 'flex'],
      ['flex-direction', 'row'],
    ]);
  });

  describe('고르기 (INT-20261225-011032 FR-6·FR-10·FR-13·FR-14)', () => {
    const IMAGE = '<section id="box"><p></p><img data-cp-mount="i-1"></section>';
    const pickLast = (pick: StyleChoicePick): void => {
      const choice = latest?.state?.choices?.at(-1)?.choice;
      if (choice === undefined) {
        throw new Error('고르기가 없다');
      }
      act(() => latest?.pick(choice, pick));
    };
    const selfOf = (box: HTMLElement) => box.lastElementChild as HTMLElement;

    it('고르기 전에는 적용하지 않고 마지막에 고른 값만 저장한다 (AC-7)', () => {
      const { box, sent, onConfirm } = setupLayout();
      act(() => latest?.apply('그림자 넣어줘'));
      expect(sent).toEqual([]);
      expect(latest?.state).toMatchObject({ active: false, choices: [{ pick: {} }] });
      act(() => latest?.confirm());
      expect(onConfirm).not.toHaveBeenCalled();
      pickLast({ level: '0' });
      pickLast({ level: '2' });
      expect(selfOf(box).style.boxShadow).toBe(SHADOW_VALUE_OF.strong);
      expect(latest?.state).toMatchObject({ appliedCount: 1, choices: [{ pick: { level: '2' } }] });
      act(() => latest?.confirm());
      expect(onConfirm.mock.calls).toEqual([
        [
          'change-1',
          [{ property: 'box-shadow', value: SHADOW_VALUE_OF.strong, source: '그림자 넣어줘' }],
        ],
      ]);
      expect(latest?.state).toBeNull();
    });

    it('여백은 안쪽·바깥쪽을 고른 뒤 정도를 고른다', () => {
      const { box } = setupLayout();
      act(() => latest?.apply('글자색 빨강, 여백 넓게'));
      expect(selfOf(box).style.color).toBe('red');
      pickLast({ side: 'margin' });
      expect(selfOf(box).style.margin).toBe('');
      pickLast({ level: '2' });
      expect(selfOf(box).style.margin).toBe('24px');
      expect(latest?.state?.appliedCount).toBe(2);
    });

    /** 버튼을 누르는 순서를 모두 만든다. 같은 고르기의 답끼리도 순서를 바꾼다. */
    const ordersOf = <T,>(items: readonly T[]): T[][] =>
      items.length === 0
        ? [[]]
        : items.flatMap((item, at) =>
            ordersOf(items.filter((_, index) => index !== at)).map((rest) => [item, ...rest]),
          );
    const PADDING = { side: 'padding' };
    const STRONG = { level: '2' };
    const TOP_WINS = [
      ['패딩 넓게, 패딩 위쪽 5px', [[0, STRONG]], '24px'],
      ['여백 20px, 패딩 위쪽 5px', [[0, PADDING]], '20px'],
      [
        '여백 20px, 위쪽 여백 5px',
        [
          [0, PADDING],
          [1, PADDING],
        ],
        '20px',
      ],
      [
        '여백 넓게, 위쪽 여백 5px',
        [
          [0, PADDING],
          [0, STRONG],
          [1, PADDING],
        ],
        '24px',
      ],
      [
        '여백 넓게, 패딩 위쪽 5px, 글자색 빨강',
        [
          [0, PADDING],
          [0, STRONG],
        ],
        '24px',
      ],
      ['패딩 20px, 위쪽 여백 5px', [[0, PADDING]], '20px'],
      [
        '글자색 빨강, 패딩 넓게, 위쪽 여백 5px',
        [
          [0, STRONG],
          [1, PADDING],
        ],
        '24px',
      ],
    ] as const;
    // 전체 값을 나중에 말하면 네 방향에 적용한다(spec §7).
    const WHOLE_WINS = [
      ['패딩 위쪽 5px, 패딩 넓게', [[0, STRONG]], '24px'],
      [
        '위쪽 여백 5px, 여백 20px',
        [
          [0, PADDING],
          [1, PADDING],
        ],
        '20px',
      ],
      ['위쪽 여백 5px, 패딩 20px', [[0, PADDING]], '20px'],
    ] as const;
    const pickIn = (order: readonly (readonly [number, StyleChoicePick])[]): void => {
      for (const [at, answer] of order) {
        const choice = latest?.state?.choices?.[at]?.choice as StyleRequestChoice;
        act(() => latest?.pick(choice, answer));
      }
    };
    it.each([
      ...TOP_WINS.flatMap(([text, picks, rest]) =>
        ordersOf<readonly [number, StyleChoicePick]>(picks).map(
          (order) => [text, order, '5px', rest] as const,
        ),
      ),
      ...WHOLE_WINS.flatMap(([text, picks, rest]) =>
        ordersOf<readonly [number, StyleChoicePick]>(picks).map(
          (order) => [text, order, rest, rest] as const,
        ),
      ),
    ])('%s: %j 순서로 눌러도 말한 순서대로 적용한다 (FR-3)', (text, order, top, rest) => {
      const { box, onConfirm } = setupLayout();
      act(() => latest?.apply(text));
      pickIn(order);
      const { style } = selfOf(box);
      expect([
        style.paddingTop,
        style.paddingRight,
        style.paddingBottom,
        style.paddingLeft,
      ]).toEqual([top, rest, rest, rest]);
      act(() => latest?.confirm());
      const saved = document.createElement('p').style;
      for (const { property, value } of onConfirm.mock.calls[0]?.[1] ?? []) {
        saved.setProperty(property, value);
      }
      expect([saved.paddingTop, saved.paddingLeft]).toEqual([top, rest]);
    });

    it('같은 속성은 마지막에 고른 값이 이기고 말한 자리 가운데 뒤쪽에 놓인다', () => {
      const { box } = setupLayout();
      act(() => latest?.apply('위쪽 패딩 넓게, 패딩 20px, 패딩 위쪽 5px'));
      pickIn([[0, STRONG]]);
      expect(selfOf(box).style.paddingTop).toBe('24px');
      expect(selfOf(box).style.paddingLeft).toBe('20px');
      act(() => latest?.apply('여백 넓게, 패딩 넓게'));
      pickIn([
        [1, { level: '0' }],
        [0, PADDING],
        [0, STRONG],
      ]);
      expect(selfOf(box).style.padding).toBe('24px');
      pickIn([[1, { level: '1' }]]);
      expect(selfOf(box).style.padding).toBe('16px');
    });

    it('둥글게의 8px 을 고른 값 하나로 바꾼다 (AC-8)', () => {
      const { box } = setupLayout();
      act(() => latest?.apply('둥글게'));
      expect(selfOf(box).style.borderRadius).toBe('8px');
      pickLast({ level: '0' });
      expect(selfOf(box).style.borderRadius).toBe('4px');
      expect(latest?.state?.appliedCount).toBe(1);
    });

    it('입력을 바꾸거나 취소하거나 다른 요소를 고르면 답과 버튼을 지운다 (AC-9)', () => {
      const { sent, onConfirm, select } = setupLayout();
      const open = () => {
        act(() => latest?.apply('그림자 넣어줘'));
        expect(latest?.state?.choices).toMatchObject([{ pick: {} }]);
        pickLast({ level: '1' });
      };
      open();
      act(() => latest?.schedule('그림자 넣어줘 부'));
      expect(latest?.state?.choices).toBeUndefined();
      open();
      act(() => latest?.schedule(''));
      expect(latest?.state).toBeNull();
      open();
      act(() => latest?.cancel());
      expect(latest?.state).toBeNull();
      open();
      select('change-2');
      expect(latest?.state).toBeNull();
      act(() => latest?.apply('그림자 넣어줘'));
      act(() => latest?.confirm());
      expect(sent).toHaveLength(4);
      expect(onConfirm).not.toHaveBeenCalled();
    });

    it('이미지가 아니면 고르기 대신 이유를 알린다 (AC-11)', () => {
      const { box } = setupLayout();
      act(() => latest?.apply('사진 안 찌그러지게'));
      expect(selfOf(box).hasAttribute('style')).toBe(false);
      expect(latest?.state).toMatchObject({
        active: false,
        failures: [{ input: '사진 안 찌그러지게', deferredToAgent: false }],
      });
      expect(latest?.state?.failures[0]?.hint).toContain('사진');
      expect(latest?.state?.choices).toBeUndefined();
    });

    it('이미지에는 고른 맞춤을 적용한다 (AC-11)', () => {
      const { box } = setupLayout({}, IMAGE);
      act(() => latest?.apply('사진 안 찌그러지게'));
      expect(latest?.state).toMatchObject({ active: false, failures: [], choices: [{}] });
      pickLast({ fit: 'cover' });
      expect(selfOf(box).style.getPropertyValue('object-fit')).toBe('cover');
      expect(latest?.state).toMatchObject({ active: true, failures: [], choices: [{}] });
    });

    it('넘치지 않거나 장식을 지우면 알린다 (AC-10·§7)', () => {
      setupLayout();
      act(() => latest?.apply('말줄임, 밑줄 빼줘'));
      expect(latest?.state?.notes).toEqual([
        '지금은 내용이 넘치지 않아 차이가 안 보일 수 있습니다',
        '글자 장식을 모두 없앱니다',
      ]);
      act(() => latest?.apply('글자색 빨강'));
      expect(latest?.state?.notes).toBeUndefined();
    });

    it('고르기만 남으면 AI 설정도 조회하지 않고, 고른 값은 AI 값보다 앞선다 (FR-14)', async () => {
      const daemon = {
        getStylePreviewConfig: vi.fn().mockResolvedValue({
          kind: 'ok',
          config: { configured: true, provider: 'openai' },
        }),
        generateStylePreview: vi.fn().mockResolvedValue({
          kind: 'ok',
          response: {
            droppedCount: 0,
            patches: [
              { target: 'self', declarations: [{ property: 'padding-top', value: '3px' }] },
            ],
          },
        }),
      };
      const { box, onConfirm } = setupLayout({ daemon });
      await act(async () => latest?.apply('패딩 넓게'));
      pickLast({ level: '1' });
      expect(daemon.getStylePreviewConfig).not.toHaveBeenCalled();
      await act(async () => latest?.requestAi('패딩 넓게, 보기 좋게 꾸며줘'));
      expect(selfOf(box).style.paddingTop).toBe('3px');
      pickLast({ level: '2' });
      expect(selfOf(box).style.padding).toBe('24px');
      act(() => latest?.confirm());
      expect(daemon.generateStylePreview).toHaveBeenCalledTimes(1);
      expect(
        onConfirm.mock.calls[0]?.[1].map(({ property }: ParsedStyleDeclaration) => property),
      ).toEqual(['padding']);
    });
  });
});
