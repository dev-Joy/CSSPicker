import { act } from 'react';
import type { DocumentTarget } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../testing/render';
import { FEATURE_MESSAGE_TYPES, type PreviewTargets } from '../messages/types';
import type { ParsedStyleDeclaration } from './parse-style-request';
import {
  useStyleRequestPreview,
  type StyleRequestPreviewController,
  type StyleRequestPreviewMessage,
  type StyleRequestPreviewSubscribe,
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
};

let latest: StyleRequestPreviewController | null = null;

const Harness = ({
  changeId,
  sendMessage,
  subscribe,
  onConfirmDeclarations,
  documentTarget,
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

const setup = (options: {
  readonly changeId?: string | null;
  readonly documentTarget?: DocumentTarget;
} = {}) => {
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
      {...(options.documentTarget === undefined
        ? {}
        : { documentTarget: options.documentTarget })}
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
        payload: { changeId: 'change-1', applied: false, appliedCount: 0, reason: 'safety-rejected' },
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
