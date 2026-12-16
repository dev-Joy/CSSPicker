import { act, useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../testing/render';
import { createBaseline } from '../diff/baseline';
import { createEditItem, createPendingChange, UUID_A, UUID_B } from '../testing/edit-item';
import type { BatchDeps, DeleteOutcome, PostOutcome, ReleaseOutcome } from './batch';
import { EditStoreProvider } from './provider';
import type { EditStore } from './store-context';
import { useEditStore } from './use-edit-store';
import type { RuntimeSend } from '../messages/runtime';

let store: EditStore | null = null;

function Probe() {
  const value = useEditStore();
  useEffect(() => {
    store = value;
  }, [value]);
  return null;
}

type ActivatedListener = (info: { readonly tabId: number }) => void;
type RemovedListener = (tabId: number) => void;

const createTabs = () => {
  const activated = new Set<ActivatedListener>();
  const removed = new Set<RemovedListener>();
  return {
    api: {
      onActivated: {
        addListener: (listener: ActivatedListener) => activated.add(listener),
        removeListener: (listener: ActivatedListener) => activated.delete(listener),
      },
      onRemoved: {
        addListener: (listener: RemovedListener) => removed.add(listener),
        removeListener: (listener: RemovedListener) => removed.delete(listener),
      },
    },
    activate(tabId: number): void {
      for (const listener of [...activated]) {
        listener({ tabId });
      }
    },
    remove(tabId: number): void {
      for (const listener of [...removed]) {
        listener(tabId);
      }
    },
  };
};

const createBatch = (overrides: Partial<BatchDeps> = {}): BatchDeps => ({
  postChanges: vi.fn(async (): Promise<PostOutcome> => ({ kind: 'ok', response: { changes: [] } })),
  deleteChange: vi.fn(async (): Promise<DeleteOutcome> => ({ kind: 'ok', deleted: true })),
  releaseChanges: vi.fn(async (): Promise<ReleaseOutcome> => ({
    kind: 'ok',
    releasedIds: [],
    notFoundIds: [],
  })),
  ...overrides,
});

type SentMessage = { readonly type: string; readonly payload: unknown };

const setup = (batch: BatchDeps, tabs?: ReturnType<typeof createTabs>) => {
  const sent: SentMessage[] = [];
  const runtime: RuntimeSend = {
    sendMessage: async (message) => {
      if (typeof message === 'object' && message !== null) {
        const record = message as { readonly type?: unknown; readonly payload?: unknown };
        if (typeof record.type === 'string') {
          sent.push({ type: record.type, payload: record.payload });
        }
      }
      return undefined;
    },
  };
  const view = render(
    <EditStoreProvider
      runtime={runtime}
      batch={batch}
      {...(tabs === undefined ? {} : { tabs: tabs.api })}
    >
      <Probe />
    </EditStoreProvider>,
  );
  return { view, sent };
};

const widthItem = (overrides: Parameters<typeof createEditItem>[0] = {}) =>
  createEditItem({
    changeId: UUID_A,
    baseline: createBaseline([{ property: 'width', before: null, beforeComputed: '16px' }], []),
    edits: {},
    units: {},
    changes: [],
    ...overrides,
  });

const sampleChange = {
  property: 'color',
  before: null,
  beforeComputed: 'rgb(0, 0, 0)',
  after: 'red',
};

beforeEach(() => {
  store = null;
});

afterEach(() => {
  cleanupDom();
});

describe('EditStoreProvider', () => {
  it('recomputes changes from edits and removes reverted values', () => {
    const harness = setup(createBatch());
    act(() => store?.dispatch({ type: 'draft/add', item: widthItem() }));
    expect(store?.state.items[0]?.status).toBe('draft');
    expect(harness.sent.filter((message) => message.type === 'PREVIEW_SET')).toHaveLength(0);

    act(() => store?.updateDraft(UUID_A, { edits: { width: '24' }, units: { width: 'px' } }));
    const changed = store?.state.items[0]?.changes ?? [];
    expect(changed).toHaveLength(1);
    expect(changed[0]).toMatchObject({ property: 'width', after: '24px', unit: 'px' });

    const preview = harness.sent.filter((message) => message.type === 'PREVIEW_SET').at(-1);
    expect(preview).toBeDefined();
    if (preview !== undefined) {
      expect((preview.payload as { cssRule: string }).cssRule).toContain('width: 24px');
    }

    act(() => store?.updateDraft(UUID_A, { edits: { width: '16' } }));
    expect(store?.state.items[0]?.changes).toHaveLength(0);
    expect(harness.sent.some((message) => message.type === 'PREVIEW_REMOVE_ITEM')).toBe(true);
  });

  it('blocks note-only, rawCss-escape and unconfirmed instance items from sending', async () => {
    const postChanges = vi.fn(
      async (inputs: readonly { readonly clientChangeId: string }[]): Promise<PostOutcome> => ({
        kind: 'ok',
        response: {
          changes: inputs.map((input) =>
            createPendingChange({
              id: `server-${input.clientChangeId}`,
              clientChangeId: input.clientChangeId,
            }),
          ),
        },
      }),
    );
    setup(createBatch({ postChanges }));
    const impactId = '7d4e2f10-3b6c-4a8d-9e1f-2a3b4c5d6e7f';
    const readyId = '1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d';

    const items = [
      createEditItem({
        changeId: UUID_A,
        baseline: createBaseline([], []),
        changes: [],
        note: '메모만',
      }),
      createEditItem({
        changeId: UUID_B,
        baseline: createBaseline([], []),
        changes: [],
        rawCss: '.x { color: red; }',
      }),
      createEditItem({
        changeId: impactId,
        baseline: createBaseline([], []),
        changes: [sampleChange],
        instanceCount: 20,
        instanceConfirmed: false,
      }),
      createEditItem({
        changeId: readyId,
        baseline: createBaseline([], []),
        changes: [sampleChange],
      }),
    ];
    for (const item of items) {
      act(() => store?.dispatch({ type: 'draft/add', item }));
    }

    await act(async () => {
      await store?.sendPending(101);
    });
    expect(postChanges).toHaveBeenCalledTimes(1);
    const firstCall = postChanges.mock.calls[0]?.[0] as readonly { clientChangeId: string }[];
    expect(firstCall.map((entry) => entry.clientChangeId)).toEqual([readyId]);

    act(() => store?.confirmInstance(impactId));
    await act(async () => {
      await store?.sendPending(101);
    });
    const secondCall = postChanges.mock.calls[1]?.[0] as readonly { clientChangeId: string }[];
    expect(secondCall.map((entry) => entry.clientChangeId)).toEqual([impactId]);
  });

  it('sends sanitized styleRequest-only items, excludes note-only items and keeps styleRequest on resend (INT-20261206-005538)', async () => {
    const postChanges = vi.fn(
      async (inputs: readonly { readonly clientChangeId: string }[]): Promise<PostOutcome> => ({
        kind: 'ok',
        response: {
          changes: inputs.map((input) =>
            createPendingChange({
              id: `server-${input.clientChangeId}`,
              clientChangeId: input.clientChangeId,
            }),
          ),
        },
      }),
    );
    setup(createBatch({ postChanges }));

    const items = [
      createEditItem({
        changeId: UUID_A,
        baseline: createBaseline([], []),
        changes: [],
        styleRequest: ' 토마토\u200B ',
      }),
      createEditItem({
        changeId: UUID_B,
        baseline: createBaseline([], []),
        changes: [],
        note: '배경색 토마토로',
      }),
      createEditItem({
        changeId: 'invisible-style-request',
        baseline: createBaseline([], []),
        changes: [],
        styleRequest: '\u3164\uFE0F',
      }),
    ];
    for (const item of items) {
      act(() => store?.dispatch({ type: 'draft/add', item }));
    }

    await act(async () => {
      await store?.sendPending(101);
    });
    expect(postChanges).toHaveBeenCalledTimes(1);
    const sent = postChanges.mock.calls[0]?.[0] as readonly {
      clientChangeId: string;
      styleRequest?: string;
    }[];
    expect(sent.map((entry) => entry.clientChangeId)).toEqual([UUID_A]);
    expect(sent[0]?.styleRequest).toBe('토마토');
    expect(
      store?.state.items.find((item) => item.changeId === 'invisible-style-request')?.status,
    ).toBe('draft');

    const unknown = createEditItem({
      changeId: 'unknown-item',
      serverId: 'server-unknown',
      status: 'pending',
      baseline: createBaseline([], []),
      changes: [],
      styleRequest: '배경색 토마토로',
    });
    act(() => store?.resendUnknown(unknown));
    const resent = store?.state.items.find(
      (item) => item.status === 'draft' && item.styleRequest === '배경색 토마토로',
    );
    expect(resent).toBeDefined();
    expect(resent?.changeId).not.toBe('unknown-item');
  });

  it('keeps documentTarget on resend (INT-20261211-140648)', () => {
    setup(createBatch());
    const documentTarget = {
      kind: 'single-html' as const,
      documentPath: '/',
      selector: '#cta',
      selectorUnique: true,
      matchCount: 1,
      classTokens: ['btn'],
      styleRules: [],
    };
    const unknown = createEditItem({
      changeId: 'unknown-doc-item',
      serverId: 'server-unknown-doc',
      status: 'pending',
      documentTarget,
    });
    act(() => store?.resendUnknown(unknown));
    const resent = store?.state.items.find(
      (item) => item.status === 'draft' && item.changeId !== 'unknown-doc-item',
    );
    expect(resent?.documentTarget).toEqual(documentTarget);
  });

  it('keeps styleProps on resend (INT-20261211-140650 E-8)', () => {
    setup(createBatch());
    const styleProps = { componentName: 'Button', variant: 'outlined', sx: { p: 2 } };
    const unknown = createEditItem({
      changeId: 'unknown-style-item',
      serverId: 'server-unknown-style',
      status: 'pending',
      styleProps,
    });
    act(() => store?.resendUnknown(unknown));
    const resent = store?.state.items.find(
      (item) => item.status === 'draft' && item.changeId !== 'unknown-style-item',
    );
    expect(resent?.styleProps).toEqual(styleProps);
  });

  it('resets only drafts of the active tab', () => {
    setup(createBatch());
    const draft = createEditItem({ changeId: 'draft', tabId: 101, status: 'draft' });
    const pending = createEditItem({
      changeId: 'pending',
      tabId: 101,
      status: 'pending',
      serverId: 's1',
    });
    act(() => store?.dispatch({ type: 'draft/add', item: draft }));
    act(() => store?.dispatch({ type: 'draft/add', item: pending }));
    act(() => store?.setActiveTab(101));
    act(() => store?.resetTab(101));

    expect(store?.state.items.map((item) => item.changeId)).toEqual(['pending']);
  });

  it('rekeys shuffled POST responses by clientChangeId and keeps list order', async () => {
    const batch = createBatch({
      postChanges: async (inputs): Promise<PostOutcome> => ({
        kind: 'ok',
        response: {
          changes: inputs
            .map((input) =>
              createPendingChange({
                id: `server-${input.clientChangeId}`,
                clientChangeId: input.clientChangeId,
              }),
            )
            .reverse(),
        },
      }),
    });
    setup(batch);
    act(() => store?.dispatch({ type: 'draft/add', item: createEditItem({ changeId: UUID_A }) }));
    act(() => store?.dispatch({ type: 'draft/add', item: createEditItem({ changeId: UUID_B }) }));

    await act(async () => {
      await store?.sendPending(101);
    });
    expect(store?.state.items.map((item) => item.changeId)).toEqual([
      `server-${UUID_A}`,
      `server-${UUID_B}`,
    ]);
    expect(store?.state.items.map((item) => item.status)).toEqual(['pending', 'pending']);
  });

  it('filters by active tab, toggles all-tabs view and cleans drafts on tab removal', () => {
    const tabs = createTabs();
    setup(createBatch(), tabs);
    act(() =>
      store?.dispatch({
        type: 'draft/add',
        item: createEditItem({ changeId: 'draft-101', tabId: 101, status: 'draft' }),
      }),
    );
    act(() =>
      store?.dispatch({
        type: 'draft/add',
        item: createEditItem({
          changeId: 'pending-101',
          tabId: 101,
          status: 'pending',
          serverId: 's1',
        }),
      }),
    );
    act(() =>
      store?.dispatch({
        type: 'draft/add',
        item: createEditItem({ changeId: 'draft-102', tabId: 102, status: 'draft' }),
      }),
    );

    act(() => store?.setActiveTab(101));
    expect(store?.visibleItems.map((item) => item.changeId)).toEqual(['draft-101', 'pending-101']);
    act(() => store?.toggleAllTabs());
    expect(store?.visibleItems).toHaveLength(3);

    act(() => tabs.remove(101));
    expect(store?.state.items.map((item) => item.changeId).sort()).toEqual([
      'draft-102',
      'pending-101',
    ]);
  });

  it('locks claimed Undo and force-releases through POST /changes/release', async () => {
    const deleteChange = vi.fn(async (): Promise<DeleteOutcome> => ({ kind: 'ok', deleted: true }));
    const releaseChanges = vi.fn(async (ids: readonly string[]): Promise<ReleaseOutcome> => ({
      kind: 'ok',
      releasedIds: [...ids],
      notFoundIds: [],
    }));
    setup(createBatch({ deleteChange, releaseChanges }));
    const item = createEditItem({ changeId: 's1', serverId: 's1', status: 'claimed' });
    act(() => store?.dispatch({ type: 'draft/add', item }));

    await act(async () => {
      await store?.undo(item);
    });
    expect(deleteChange).not.toHaveBeenCalled();
    expect(store?.state.items[0]?.status).toBe('claimed');

    await act(async () => {
      await store?.forceReleaseClaimed(item);
    });
    expect(releaseChanges).toHaveBeenCalledWith(['s1']);
  });

  it('reports local unresolved server ids for resync', () => {
    setup(createBatch());
    act(() =>
      store?.dispatch({
        type: 'draft/add',
        item: createEditItem({ changeId: 'a', status: 'pending', serverId: 's1' }),
      }),
    );
    act(() =>
      store?.dispatch({
        type: 'draft/add',
        item: createEditItem({ changeId: 'b', status: 'claimed', serverId: 's2' }),
      }),
    );
    act(() => store?.dispatch({ type: 'draft/add', item: createEditItem({ changeId: 'c' }) }));
    expect(store?.getLocalUnresolvedIds()).toEqual(['s1', 's2']);
  });

  it('uses the injected runtime for PREVIEW_SET and DAEMON_REQUEST (B1)', async () => {
    const sent: SentMessage[] = [];
    const runtime: RuntimeSend = {
      sendMessage: vi.fn(async (message) => {
        const record = message as { readonly type?: unknown; readonly payload?: unknown };
        if (typeof record.type === 'string') {
          sent.push({ type: record.type, payload: record.payload });
        }
        return record.type === 'csspicker:daemon-request'
          ? { kind: 'pairing-required' }
          : undefined;
      }),
    };
    render(
      <EditStoreProvider runtime={runtime}>
        <Probe />
      </EditStoreProvider>,
    );

    act(() => store?.dispatch({ type: 'draft/add', item: createEditItem({ changeId: UUID_A }) }));
    expect(sent.some((message) => message.type === 'PREVIEW_SET')).toBe(true);

    await act(async () => {
      await store?.sendPending(101);
    });
    expect(sent.some((message) => message.type === 'csspicker:daemon-request')).toBe(true);
  });

  it('keeps the content history counts when CLEAR_HISTORY updates history in nested dispatch (AC-5)', () => {
    const sent: SentMessage[] = [];
    const runtime: RuntimeSend = {
      sendMessage: vi.fn(async (message) => {
        const record = message as { readonly type?: unknown; readonly payload?: unknown };
        if (typeof record.type === 'string') {
          sent.push({ type: record.type, payload: record.payload });
        }
        if (record.type === 'DOM_MOVE_CLEAR_HISTORY') {
          // InspectorPanel 과 동일하게 content HISTORY_UPDATED 를 동기 중첩 dispatch 로 반영한다.
          store?.dispatch({
            type: 'domMove/historyUpdated',
            tabId: 101,
            undoCount: 1,
            redoCount: 0,
          });
        }
        return undefined;
      }),
    };
    render(
      <EditStoreProvider runtime={runtime} batch={createBatch()}>
        <Probe />
      </EditStoreProvider>,
    );

    const sentMove = createEditItem({
      changeId: 'move-a',
      tabId: 101,
      kind: 'dom_move',
      changes: [],
    });
    const unsentMove = createEditItem({
      changeId: 'move-b',
      tabId: 101,
      kind: 'dom_move',
      changes: [],
    });
    act(() => store?.dispatch({ type: 'draft/add', item: sentMove }));
    act(() => store?.dispatch({ type: 'draft/add', item: unsentMove }));
    act(() =>
      store?.dispatch({
        type: 'domMove/historyUpdated',
        tabId: 101,
        undoCount: 2,
        redoCount: 0,
      }),
    );
    expect(store?.state.moveHistoryByTab[101]).toEqual({ undoCount: 2, redoCount: 0 });

    act(() =>
      store?.dispatch({
        type: 'send/success',
        pairs: [{ fromId: 'move-a', toId: 'server-a', serverId: 'server-a' }],
      }),
    );

    expect(store?.state.moveHistoryByTab[101]).toEqual({ undoCount: 1, redoCount: 0 });
    expect(sent).toContainEqual({
      type: 'DOM_MOVE_CLEAR_HISTORY',
      payload: { tabId: 101, keepMoveIds: ['move-b'] },
    });
  });

  it('does not fall back to the global browser when runtime is not injected (B1)', () => {
    const spy = vi.fn(async () => undefined);
    const record = globalThis as { browser?: unknown };
    const previous = record.browser;
    record.browser = {
      runtime: { sendMessage: spy },
      tabs: {
        onActivated: { addListener: () => undefined, removeListener: () => undefined },
        onRemoved: { addListener: () => undefined, removeListener: () => undefined },
      },
    };

    try {
      render(
        <EditStoreProvider>
          <Probe />
        </EditStoreProvider>,
      );
      act(() => store?.dispatch({ type: 'draft/add', item: createEditItem({ changeId: UUID_A }) }));
      expect(spy).not.toHaveBeenCalled();
    } finally {
      if (previous === undefined) {
        delete record.browser;
      } else {
        record.browser = previous;
      }
    }
  });
});
