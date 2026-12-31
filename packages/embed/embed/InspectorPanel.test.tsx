import { act } from 'react';
import type { ReactTarget, StyleContext } from '@csspicker/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import type {
  BatchDeps,
  DeleteOutcome,
  PostOutcome,
  ReleaseOutcome,
} from '../lib/edit-store/batch';
import type {
  BindProjectRootOutcome,
  DeleteProjectRootOutcome,
  ProjectRootCandidatesOutcome,
  ProjectRootDeps,
  ProjectRootsOutcome,
} from '../lib/edit-store/daemon-adapter';
import { EditStoreProvider } from '../lib/edit-store/provider';
import { deriveStateItem } from '../lib/edit-store/state-items';
import type { EditStore } from '../lib/edit-store/store-context';
import { useEditStore } from '../lib/edit-store/use-edit-store';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { applyTextPreview } from '../lib/preview/text-preview';
import {
  CHROME_AI_ONBOARDING_HIDDEN_KEY,
  CHROME_AI_PROMPT_DISMISSED_KEY,
} from '../lib/style-request/use-style-request-preview';
import { createPendingChange } from '../lib/testing/edit-item';
import { cleanupDom, render, type RenderResult } from '../lib/testing/render';
import type { EmbedDaemonClient } from './auth-client';
import { EmbedAuthMode, type InspectorEmbedConfig } from './config';
import { createEmbedRuntime, type EmbedRuntime } from './direct-runtime';
import { EMBED_DAEMON_UNREACHABLE_LOG } from './constants';
import { FLOATING_POSITION_STORAGE_KEY } from './inspector-panel/floating-position';
import { InspectorPanel } from './InspectorPanel';

// INT-20261216-151400 AC-3 — 전송 in-flight 동안 embed EditPanel 의 Send 버튼이 비활성인지(호스트 배선) 확인한다.

const CONFIG: InspectorEmbedConfig = {
  authMode: EmbedAuthMode.PROXY,
  apiBase: '/__csspicker/api',
  wsUrl: 'ws://localhost:5173/__csspicker/ws',
  defaultDock: 'floating',
};

const reactTarget: ReactTarget = {
  fiberKey: 'unknown',
  location: { file: '/repo/src/App.tsx', line: 12, column: 5, source: 'debugSource' },
  componentChain: [
    {
      name: 'Layer0',
      isUserCode: true,
      location: { file: '/repo/src/Layer0.tsx', line: 1, column: 1, source: 'debugSource' },
    },
  ],
  slotSelector: ':scope > .slot',
  scope: 'instance',
};

const styleContext: StyleContext = {
  detectedSystem: 'plain-css',
  cssLayers: [],
  hasUnlayeredConflict: false,
  recommendedEdit: 'plain-css-file',
};

let mounted: RenderResult | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  cleanupDom();
  localStorage.clear();
  vi.unstubAllGlobals();
});

/** POST /changes 응답을 영원히 보류해 전송 in-flight(state.sending) 상태를 유지한다. */
const hangingClient = (posted: unknown[]): EmbedDaemonClient => ({
  handleDaemonRequest: vi.fn((message: Record<string, unknown>) => {
    if (message['path'] === '/changes' && message['method'] === 'POST') {
      posted.push(message);
      return new Promise<never>(() => undefined);
    }
    return Promise.resolve({ kind: 'ok' as const, status: 200, data: {} });
  }),
  requestJson: vi.fn(() => new Promise<never>(() => undefined)),
  wsConnectInfo: vi.fn(() => new Promise<never>(() => undefined)),
  refreshBootstrapToken: vi.fn(async () => true),
});

const emit = async (runtime: EmbedRuntime, message: Record<string, unknown>): Promise<void> => {
  await act(async () => {
    runtime.emitToPanel(message);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const editPanelSend = (container: HTMLElement): HTMLButtonElement => {
  const button = Array.from(
    container.querySelectorAll<HTMLButtonElement>('section[aria-label="편집 패널"] button'),
  ).find((candidate) => candidate.textContent === '이 항목만 전송');
  if (button === undefined) {
    throw new Error('edit panel send button not found');
  }
  return button;
};

describe('InspectorPanel — EditPanel send lock while sending (INT-20261216-151400 AC-3)', () => {
  it('disables the EditPanel send button while a send is in flight', async () => {
    const posted: unknown[] = [];
    const client = hangingClient(posted);
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    const { container } = mounted;

    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-1', ok: true, reactTarget, styleContext, warnings: [] },
    });
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId: 'pick-1',
        viewportWidth: 1280,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: [],
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
      },
    });
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, '배경색 토마토로');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(editPanelSend(container).disabled).toBe(false);

    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(posted).toHaveLength(1);
    expect(editPanelSend(container).disabled).toBe(true);
  });
});

describe('InspectorPanel — editing row in the queue (INT-20261224-125449 U-5)', () => {
  const setup = () => {
    const client = hangingClient([]);
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    const { container } = mounted;
    const rows = (selector: string) =>
      Array.from(
        container.querySelectorAll(`section[aria-label="변경 대기열"] [data-change-id]${selector}`),
      );
    return { runtime, container, rows };
  };

  const pick = (runtime: EmbedRuntime, requestId: string) =>
    emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId, ok: true, reactTarget, styleContext, warnings: [] },
    });

  const pickWithDraft = async (runtime: EmbedRuntime, pickId: string) => {
    await pick(runtime, pickId);
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId,
        viewportWidth: 1280,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: [],
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
      },
    });
  };

  const commitDomMove = (runtime: EmbedRuntime) =>
    emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_COMMITTED,
      payload: {
        moveId: 'm1',
        mutation: {
          kind: 'dom_move',
          action: 'reorder',
          movedElementSource: null,
          referenceElementSource: null,
          newPosition: 'after',
          parentSelector: '#list',
          movedSelector: '#a',
          referenceSelector: '#b',
          fromIndex: 0,
          toIndex: 1,
        },
        pageUrl: 'http://localhost:5173/',
        title: 'App',
        historyCounts: { undoCount: 1, redoCount: 0 },
      },
    });

  it('marks the draft open in the edit panel and clears it on a new pick', async () => {
    const { runtime, container, rows } = setup();
    await pickWithDraft(runtime, 'pick-1');
    expect(container.querySelector('section[aria-label="편집 패널"]')).not.toBeNull();
    expect(rows('[aria-current="true"]')).toHaveLength(1);

    await pick(runtime, 'pick-2');
    expect(rows('[aria-current="true"]')).toHaveLength(0);
  });

  it('moves the mark to a DOM move committed while an element is selected', async () => {
    const { runtime, rows } = setup();
    await pickWithDraft(runtime, 'pick-1');
    const [first] = rows('[aria-current="true"]');
    await commitDomMove(runtime);
    const current = rows('[aria-current="true"]');
    expect(current).toHaveLength(1);
    expect(current[0]).not.toBe(first);
  });

  it('marks nothing for a DOM move without a selection', async () => {
    const { runtime, rows } = setup();
    await commitDomMove(runtime);
    expect(rows('')).toHaveLength(1);
    expect(rows('[aria-current="true"]')).toHaveLength(0);
  });

  it('runs move undo and redo keys only outside editable fields (INT-20261224-130821 U-4)', async () => {
    const { runtime, container } = setup();
    const send = vi.spyOn(runtime, 'sendMessage');
    const sentOf = (type: string) =>
      send.mock.calls.filter(([message]) => (message as { type?: unknown }).type === type).length;
    await pickWithDraft(runtime, 'pick-1');
    const panel = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    const press = (target: Element, init: KeyboardEventInit): boolean => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
      act(() => {
        target.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };
    const undo = { key: 'z', ctrlKey: true };
    const redo = { key: 'y', ctrlKey: true };

    // 기록이 없으면 브라우저 기본 동작을 막지 않는다.
    expect(press(panel, undo)).toBe(false);

    await commitDomMove(runtime);
    const input = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(press(input, undo)).toBe(false);
    expect(sentOf(FEATURE_MESSAGE_TYPES.DOM_MOVE_UNDO)).toBe(0);
    expect(press(panel, undo)).toBe(true);
    expect(sentOf(FEATURE_MESSAGE_TYPES.DOM_MOVE_UNDO)).toBe(1);

    expect(press(panel, redo)).toBe(false);
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.DOM_MOVE_HISTORY_UPDATED,
      payload: { tabId: 1, undoCount: 0, redoCount: 1, revertedMoveId: 'm1' },
    });
    expect(press(panel, redo)).toBe(true);
    expect(press(panel, { key: 'Z', ctrlKey: true, shiftKey: true })).toBe(true);
    expect(sentOf(FEATURE_MESSAGE_TYPES.DOM_MOVE_REDO)).toBe(2);
    expect(sentOf(FEATURE_MESSAGE_TYPES.DOM_MOVE_UNDO)).toBe(1);
  });
});

describe('InspectorPanel — first steps guide (INT-20261224-130819 U-1)', () => {
  const setup = async (requestJson: EmbedDaemonClient['requestJson']) => {
    const sockets: { onopen: (() => void) | null }[] = [];
    vi.stubGlobal(
      'WebSocket',
      class {
        onopen: (() => void) | null = null;
        close = (): void => undefined;
        constructor() {
          sockets.push(this);
        }
      },
    );
    const client: EmbedDaemonClient = {
      ...hangingClient([]),
      requestJson,
      wsConnectInfo: vi.fn(async () => ({ url: 'ws://localhost:5173/ws', protocols: [] })),
    };
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    await act(async () => {
      mounted = render(
        <EditStoreProvider runtime={runtime}>
          <InspectorPanel
            config={CONFIG}
            runtime={runtime}
            client={client}
            pageUrl="http://localhost:5173/"
          />
        </EditStoreProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const container = (mounted as RenderResult).container;
    const steps = () =>
      Array.from(container.querySelectorAll('[data-first-steps] li')).map((step) =>
        step.getAttribute('aria-current'),
      );
    const open = () =>
      act(async () => {
        sockets[0]?.onopen?.();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    return { runtime, container, steps, open };
  };

  it('moves the current step from connect to pick and hides once an element is selected', async () => {
    const { runtime, container, steps, open } = await setup(
      () => new Promise<never>(() => undefined),
    );
    expect(steps()).toEqual(['step', null, null, null]);

    await open();
    expect(steps()).toEqual([null, 'step', null, null]);
    expect(container.querySelector('[data-first-steps]')?.textContent).toContain(
      "'요소 선택 시작'을 누르고",
    );

    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-1', ok: true, reactTarget, styleContext, warnings: [] },
    });
    expect(container.querySelector('[data-first-steps]')).toBeNull();
  });

  it('stays on the connect step while authentication is required on an open socket', async () => {
    const { container, steps, open } = await setup(async () => ({ kind: 'pairing-required' }));
    await open();
    expect(container.querySelector('[data-connection="repair-required"]')).not.toBeNull();
    expect(steps()).toEqual(['step', null, null, null]);
  });
});

describe('InspectorPanel — daemon unreachable notice (T-07)', () => {
  it('shows the unreachable banner and logs the console hint exactly once', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const client: EmbedDaemonClient = {
      handleDaemonRequest: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
      requestJson: vi.fn(() => new Promise<never>(() => undefined)),
      wsConnectInfo: vi.fn(async () => {
        throw new Error('connect failed');
      }),
      refreshBootstrapToken: vi.fn(async () => true),
    };
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    await act(async () => {
      mounted = render(
        <EditStoreProvider runtime={runtime}>
          <InspectorPanel
            config={CONFIG}
            runtime={runtime}
            client={client}
            pageUrl="http://localhost:5173/"
          />
        </EditStoreProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const banner = mounted?.container.querySelector('[data-daemon-unreachable]');
    expect(banner?.textContent).toContain('pnpm daemon');
    const hints = info.mock.calls.filter((call) => call[0] === EMBED_DAEMON_UNREACHABLE_LOG);
    expect(hints).toHaveLength(1);
    info.mockRestore();
  });
});

describe('InspectorPanel — project root bindings section (INT-20261217-182318 FR-04·E-07)', () => {
  const binding = {
    origin: 'http://127.0.0.1:5173',
    projectRoot: '/repo',
    source: 'manual-binding' as const,
    updatedAt: '2026-12-17T00:00:00.000Z',
  };

  const createRootBatch = (deleteOutcome: DeleteProjectRootOutcome) =>
    ({
      postChanges: vi.fn(async (): Promise<PostOutcome> => ({
        kind: 'ok',
        response: { changes: [] },
      })),
      deleteChange: vi.fn(async (): Promise<DeleteOutcome> => ({ kind: 'ok', deleted: true })),
      releaseChanges: vi.fn(async (): Promise<ReleaseOutcome> => ({
        kind: 'ok',
        releasedIds: [],
        notFoundIds: [],
      })),
      getProjectRoots: vi.fn(async (): Promise<ProjectRootsOutcome> => ({
        kind: 'ok',
        bindings: [binding],
      })),
      getProjectRootCandidates: vi.fn(
        async (origin: string): Promise<ProjectRootCandidatesOutcome> => ({
          kind: 'ok',
          origin,
          resolution: { source: 'unresolved' },
          candidates: [],
        }),
      ),
      bindProjectRoot: vi.fn(async (): Promise<BindProjectRootOutcome> => ({
        kind: 'ok',
        binding,
      })),
      deleteProjectRoot: vi.fn(async (): Promise<DeleteProjectRootOutcome> => deleteOutcome),
    }) satisfies BatchDeps & ProjectRootDeps;

  const stubClient = (): EmbedDaemonClient => ({
    handleDaemonRequest: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
    requestJson: vi.fn(() => new Promise<never>(() => undefined)),
    wsConnectInfo: vi.fn(() => new Promise<never>(() => undefined)),
    refreshBootstrapToken: vi.fn(async () => true),
  });

  it('shows bindings regardless of resolution and releases them through the store', async () => {
    const client = stubClient();
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    const batch = createRootBatch({ kind: 'ok', deleted: true });
    await act(async () => {
      mounted = render(
        <EditStoreProvider runtime={runtime} batch={batch}>
          <InspectorPanel
            config={CONFIG}
            runtime={runtime}
            client={client}
            pageUrl="http://localhost:5173/"
          />
        </EditStoreProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const section = mounted?.container.querySelector('[data-project-root-bindings]');
    expect(section?.textContent).toContain('http://127.0.0.1:5173');
    expect(section?.textContent).toContain('/repo');
    const release = section?.querySelector(
      '[data-action="release-project-root"]',
    ) as HTMLButtonElement;
    await act(async () => {
      release.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(batch.deleteProjectRoot).toHaveBeenCalledWith('http://127.0.0.1:5173');
    expect(batch.getProjectRoots).toHaveBeenCalledTimes(2);
  });

  it('shows an error notice and keeps state when release reports deleted:false (E-07)', async () => {
    const client = stubClient();
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    const batch = createRootBatch({ kind: 'ok', deleted: false });
    await act(async () => {
      mounted = render(
        <EditStoreProvider runtime={runtime} batch={batch}>
          <InspectorPanel
            config={CONFIG}
            runtime={runtime}
            client={client}
            pageUrl="http://localhost:5173/"
          />
        </EditStoreProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const section = mounted?.container.querySelector('[data-project-root-bindings]');
    const release = section?.querySelector(
      '[data-action="release-project-root"]',
    ) as HTMLButtonElement;
    await act(async () => {
      release.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(mounted?.container.textContent).toContain('고정 해제할 폴더가 없습니다.');
    expect(batch.getProjectRoots).toHaveBeenCalledTimes(1);
    expect(
      mounted?.container.querySelector(
        '[data-project-root-bindings] [data-project-root-binding="/repo"]',
      ),
    ).not.toBeNull();
  });

  it('hides the empty-list text while the list failed to load (INT-20261224-130820)', async () => {
    const renderWith = async (outcome: ProjectRootsOutcome) => {
      const client = stubClient();
      const runtime = createEmbedRuntime({ client, getFeatures: () => null });
      const batch = {
        ...createRootBatch({ kind: 'ok', deleted: true }),
        getProjectRoots: vi.fn(async (): Promise<ProjectRootsOutcome> => outcome),
      };
      let view: RenderResult | undefined;
      await act(async () => {
        view = render(
          <EditStoreProvider runtime={runtime} batch={batch}>
            <InspectorPanel
              config={CONFIG}
              runtime={runtime}
              client={client}
              pageUrl="http://localhost:5173/"
            />
          </EditStoreProvider>,
        );
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      const text = view?.container.querySelector('[data-project-root-bindings]')?.textContent;
      view?.unmount();
      return text;
    };
    const failed = await renderWith({ kind: 'network' });
    expect(failed).toContain('고정된 폴더 목록을 불러오지 못했습니다.');
    expect(failed).not.toContain('고정된 프로젝트 폴더가 없습니다');
    expect(await renderWith({ kind: 'ok', bindings: [] })).toContain(
      '고정된 프로젝트 폴더가 없습니다.',
    );
  });
});

describe('InspectorPanel — send result notices (INT-20261224-130820)', () => {
  type Reply = (message: Record<string, unknown>) => unknown;

  const sendWith = async (reply: Reply): Promise<HTMLElement> => {
    const client: EmbedDaemonClient = {
      ...hangingClient([]),
      handleDaemonRequest: vi.fn(async (message: Record<string, unknown>) =>
        message['path'] === '/changes' && message['method'] === 'POST'
          ? reply(message)
          : { kind: 'ok' as const, status: 200, data: {} },
      ) as EmbedDaemonClient['handleDaemonRequest'],
    };
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    const { container } = mounted;
    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-1', ok: true, reactTarget, styleContext, warnings: [] },
    });
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId: 'pick-1',
        viewportWidth: 1280,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: [],
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
      },
    });
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, '배경색 토마토로');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return container;
  };

  /** 문구가 담긴 알림 요소의 role 목록. */
  const rolesOf = (container: HTMLElement, text: string) =>
    Array.from(container.querySelectorAll('[role="alert"], [role="status"]'))
      .filter((element) => element.textContent?.includes(text))
      .map((element) => element.getAttribute('role'));

  const rejectedWith = (issue: Record<string, unknown>) => ({
    kind: 'error',
    status: 400,
    data: { error: 'invalid-request', issues: [issue] },
  });

  it.each([
    [
      'too many items',
      rejectedWith({ code: 'too_big', path: ['items'], message: 'Too many items' }),
      '한 번에 100건까지 전송할 수 있습니다. 대기열에서 초안을 줄인 뒤 다시 전송하세요.',
    ],
    [
      'an oversized body',
      rejectedWith({ code: 'too_big', message: 'request body exceeds 1048576 bytes' }),
      '자세한 원인은 브라우저 콘솔에 있습니다.',
    ],
    [
      'an invalid field inside an item',
      rejectedWith({ code: 'custom', path: ['items', 0, 'note'], message: 'Too long note' }),
      '자세한 원인은 브라우저 콘솔에 있습니다.',
    ],
    [
      'a network failure',
      { kind: 'error', status: 500, data: {} },
      "패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤 다시 전송하세요. 초안은 그대로 있습니다.",
    ],
    [
      'an authentication failure',
      { kind: 'pairing-required' },
      '로컬 서버(데몬) 인증에 실패했습니다. 페이지를 새로고침하세요.',
    ],
    [
      'an unconfirmed item',
      { kind: 'ok', status: 200, data: { changes: [] } },
      '1건은 전송 여부를 확인하지 못했습니다. 대기열에 초안으로 남은 항목을 다시 전송하세요.',
    ],
  ])('explains %s without the daemon text', async (_name, response, expected) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const container = await sendWith(() => response);
    warn.mockRestore();
    const text = container.textContent;
    expect(rolesOf(container, expected)).toEqual(['alert']);
    expect(text).not.toMatch(/Too many items|request body exceeds|Too long note/);
  });

  it('reports a successful send as a status (INT-20261224-130821 U-5)', async () => {
    const container = await sendWith((message) => {
      const { items } = message['body'] as { items: { clientChangeId: string }[] };
      return {
        kind: 'ok',
        status: 200,
        data: {
          changes: items.map(({ clientChangeId }) => createPendingChange({ clientChangeId })),
        },
      };
    });
    expect(rolesOf(container, '1건을 전송했습니다.')).toEqual(['status']);
  });

  it('clears the previous failure when sending again (INT-20261224-130821 U-5)', async () => {
    const failure = '통신하지 못해 전송하지 못했습니다.';
    let calls = 0;
    const container = await sendWith(() => {
      calls += 1;
      return calls === 1
        ? { kind: 'error', status: 500, data: {} }
        : new Promise<never>(() => undefined);
    });
    expect(rolesOf(container, failure)).toEqual(['alert']);

    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(calls).toBe(2);
    expect(rolesOf(container, failure)).toEqual([]);
  });

  it.each([
    ['restores focus after the browser drops it (null)', null, true],
    ['keeps focus the user moved by input (non-null)', {}, false],
    ['keeps focus when the API is missing (undefined)', undefined, false],
  ] as const)('%s (INT-20261224-130821 AC-8)', async (_name, sourceCapabilities, restored) => {
    let calls = 0;
    const container = await sendWith(() => {
      calls += 1;
      return calls === 1
        ? { kind: 'error', status: 500, data: {} }
        : new Promise<never>(() => undefined);
    });
    // 제품처럼 shadow root 안에 있어야 포커스가 빠졌을 때 root.activeElement 가 null 이 된다.
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.append(container);
    const button = editPanelSend(container);
    await act(async () => {
      button.focus();
      button.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(button.disabled).toBe(true);

    // happy-dom 은 비활성 버튼의 포커스를 빼지 않으므로 잠시 활성으로 돌려 빼고,
    // 브라우저가 비활성 버튼에 보내는 focusout 을 재현한다.
    act(() => {
      button.disabled = false;
      button.blur();
      button.disabled = true;
      expect(shadow.activeElement).toBeNull();
      const event = new FocusEvent('focusout', { bubbles: true, relatedTarget: null });
      Object.defineProperty(event, 'sourceCapabilities', { value: sourceCapabilities });
      button.dispatchEvent(event);
    });
    expect(shadow.activeElement).toBe(
      restored ? container.querySelector('[data-cp-embed-panel]') : null,
    );
  });
});

describe('InspectorPanel — natural language inline style preview (INT-20261218-123839)', () => {
  const okClient = (): EmbedDaemonClient => ({
    handleDaemonRequest: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
    requestJson: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
    wsConnectInfo: vi.fn(async () => ({ url: 'ws://127.0.0.1:49152/ws', protocols: [] })),
    refreshBootstrapToken: vi.fn(async () => true),
  });

  const setupPanel = async (
    options: {
      readonly authored?: readonly {
        readonly property: string;
        readonly before: string | null;
        readonly beforeComputed: string;
      }[];
      readonly parent?: unknown;
      readonly client?: EmbedDaemonClient;
      /** content 기능 회신을 흉내 낸다. */
      readonly respond?: (message: Record<string, unknown>) => unknown;
    } = {},
  ) => {
    const sent: Record<string, unknown>[] = [];
    const client = options.client ?? okClient();
    const runtime = createEmbedRuntime({
      client,
      getFeatures: () => ({
        handleMessage(message: unknown) {
          if (typeof message === 'object' && message !== null) {
            sent.push(message as Record<string, unknown>);
            const reply = options.respond?.(message as Record<string, unknown>);
            if (reply !== undefined) {
              runtime.emitToPanel(reply);
            }
          }
          return true;
        },
      }),
    });
    await act(async () => {
      mounted = render(
        <EditStoreProvider runtime={runtime}>
          <InspectorPanel
            config={CONFIG}
            runtime={runtime}
            client={client}
            pageUrl="http://localhost:5173/"
          />
        </EditStoreProvider>,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-1', ok: true, reactTarget, styleContext, warnings: [] },
    });
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId: 'pick-1',
        viewportWidth: 1280,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: options.authored ?? [],
        ...(options.parent === undefined ? {} : { parent: options.parent }),
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
      },
    });
    return { sent, runtime };
  };

  const messagesOfType = (sent: Record<string, unknown>[], type: string) =>
    sent.filter((message) => message['type'] === type);

  const fireTextarea = (element: HTMLTextAreaElement, value: string): void => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('applies partial preview, shows failures and confirms into edits with existing preview handoff (AC-08·AC-09)', async () => {
    const { sent } = await setupPanel();
    const container = mounted?.container as HTMLElement;
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    const note = container.querySelector('textarea[aria-label="메모"]') as HTMLTextAreaElement;
    await act(async () => {
      (container.querySelector('[data-advanced-toggle="true"]') as HTMLButtonElement).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const rawCss = container.querySelector(
      'textarea[aria-label="직접 CSS 입력"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      fireTextarea(rawCss, 'letter-spacing: 1px;');
      fireTextarea(note, '참고 메모 유지');
      fireTextarea(textarea, 'background-color: tomato, 예쁘게');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const sets = messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET);
    expect(sets).toHaveLength(1);
    const setPayload = sets[0]?.['payload'] as {
      changeId: string;
      declarations: { property: string; value: string }[];
      targets: { scope: string; mountTokens?: string[] };
    };
    expect(setPayload.declarations).toEqual([{ property: 'background-color', value: 'tomato' }]);
    expect(setPayload.targets).toMatchObject({ scope: 'instance', mountTokens: ['i-a'] });
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toContain(
      '부분 적용: 1개 속성 적용',
    );
    expect(container.querySelector('[aria-live="polite"] [data-agent-handoff]')).not.toBeNull();

    const confirm = container.querySelector(
      'button[data-style-request-preview-action="confirm"]',
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(false);
    await act(async () => {
      confirm.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR)).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 1,
      frameId: 0,
      payload: { tabId: 1, changeId: setPayload.changeId },
    });
    const previewSets = messagesOfType(sent, FEATURE_MESSAGE_TYPES.PREVIEW_SET);
    expect(previewSets.length).toBeGreaterThanOrEqual(1);
    const lastPreviewSet = previewSets.at(-1)?.['payload'] as {
      changeId: string;
      cssRule: string;
    };
    expect(lastPreviewSet.changeId).toBe(setPayload.changeId);
    expect(lastPreviewSet.cssRule).toContain('background-color: tomato');
    expect(lastPreviewSet.cssRule).toContain('letter-spacing: 1px');
    expect(container.querySelector('[aria-live="polite"]')?.textContent ?? '').not.toContain(
      '부분 적용',
    );
    expect(
      (container.querySelector('textarea[aria-label="스타일 변경 요청"]') as HTMLTextAreaElement)
        .value,
    ).toBe('background-color: tomato, 예쁘게');
    expect(
      (container.querySelector('textarea[aria-label="메모"]') as HTMLTextAreaElement).value,
    ).toBe('참고 메모 유지');
    expect(
      (container.querySelector('textarea[aria-label="직접 CSS 입력"]') as HTMLTextAreaElement)
        .value,
    ).toBe('letter-spacing: 1px;');
    const prompt = container.querySelector(
      'textarea[aria-label="생성 프롬프트"]',
    ) as HTMLTextAreaElement;
    expect(prompt.value).toContain('background-color: tomato, 예쁘게');
  });

  it('sends CLEAR when cancelling an active preview and on Send without registering edits', async () => {
    const { sent } = await setupPanel();
    const container = mounted?.container as HTMLElement;
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      fireTextarea(textarea, 'background-color: tomato');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const setMessage = messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET)[0];
    const changeId = (setMessage?.['payload'] as { changeId: string } | undefined)?.changeId;

    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="cancel"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR)).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 1,
      frameId: 0,
      payload: { tabId: 1, changeId },
    });

    // 재적용 후 전송 시작 시 인라인 미리보기만 해제되고 암묵적 큐 등록은 없다.
    sent.length = 0;
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    sent.length = 0;
    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const clears = messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR);
    expect(clears.length).toBe(1);
    expect(messagesOfType(sent, FEATURE_MESSAGE_TYPES.PREVIEW_SET)).toHaveLength(0);
  });

  it('clears inline preview on item remove and tab reset via panel unmount (AC-07)', async () => {
    const removed = await setupPanel();
    let container = mounted?.container as HTMLElement;
    let textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      fireTextarea(textarea, 'background-color: tomato');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const setMessage = messagesOfType(
      removed.sent,
      FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET,
    )[0];
    const changeId = (setMessage?.['payload'] as { changeId: string } | undefined)?.changeId;
    const removeButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>('section[aria-label="변경 대기열"] button'),
    ).find((button) => button.textContent?.trim() === '되돌리기') as HTMLButtonElement;
    await act(async () => {
      removeButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      messagesOfType(removed.sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR),
    ).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 1,
      frameId: 0,
      payload: { tabId: 1, changeId },
    });
    (mounted as RenderResult).unmount();
    cleanupDom();

    const reset = await setupPanel();
    container = mounted?.container as HTMLElement;
    textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      fireTextarea(textarea, 'border-radius: 8px');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const resetSetMessage = messagesOfType(
      reset.sent,
      FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET,
    )[0];
    const resetChangeId = (resetSetMessage?.['payload'] as { changeId: string } | undefined)
      ?.changeId;
    const resetButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>('section[aria-label="변경 대기열"] button'),
    ).find((button) => button.textContent?.trim() === '전체 초기화') as HTMLButtonElement;
    await act(async () => {
      resetButton.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      messagesOfType(reset.sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR),
    ).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 1,
      frameId: 0,
      payload: { tabId: 1, changeId: resetChangeId },
    });
  });

  it('honours previewEnabled=false after confirm while inline preview still applies (spec §7)', async () => {
    const { sent } = await setupPanel();
    const container = mounted?.container as HTMLElement;
    const previewCheckbox = container.querySelector(
      'input[aria-label="미리보기"]',
    ) as HTMLInputElement;
    await act(async () => {
      previewCheckbox.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      fireTextarea(textarea, 'border-radius: 8px');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET)).toHaveLength(1);
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="confirm"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const previewSets = messagesOfType(sent, FEATURE_MESSAGE_TYPES.PREVIEW_SET);
    expect(previewSets.at(-1)?.['payload']).toMatchObject({
      cssRule: expect.stringContaining('border-radius: 8px'),
    });
    expect(
      messagesOfType(sent, FEATURE_MESSAGE_TYPES.PREVIEW_TOGGLE_ITEM).at(-1)?.['payload'],
    ).toMatchObject({ enabled: false });
  });

  it('does not add a change when confirmed declaration matches the baseline (spec §7)', async () => {
    const { sent } = await setupPanel({
      authored: [{ property: 'background-color', before: 'tomato', beforeComputed: 'tomato' }],
    });
    const container = mounted?.container as HTMLElement;
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    await act(async () => {
      fireTextarea(textarea, 'background-color: tomato');
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    sent.length = 0;
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="confirm"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(messagesOfType(sent, FEATURE_MESSAGE_TYPES.PREVIEW_SET)).toHaveLength(0);
    expect(
      (container.querySelector('textarea[aria-label="스타일 변경 요청"]') as HTMLTextAreaElement)
        .value,
    ).toBe('background-color: tomato');
  });

  /** 대상 1개에 항상 적용되는 페이지 쪽 응답(컨텍스트 수집·인라인 미리보기). */
  const respondPreview: NonNullable<NonNullable<Parameters<typeof setupPanel>[0]>['respond']> = (
    message,
  ) => {
    const element = { tagName: 'div', width: 1, height: 1, styles: {} };
    const payload = message['payload'] as Record<string, unknown>;
    const base = { changeId: payload['changeId'], requestSeq: payload['requestSeq'] };
    if (message['type'] === FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_REQUEST) {
      return {
        type: FEATURE_MESSAGE_TYPES.STYLE_PREVIEW_CONTEXT_RESULT,
        payload: {
          ...base,
          ok: true,
          context: {
            viewport: { width: 1, height: 1 },
            self: element,
            parent: element,
            parentAllowed: true,
            childCount: 1,
            children: [element],
          },
        },
      };
    }
    if (message['type'] === FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET) {
      const llm =
        payload['llmPatches'] === undefined
          ? {}
          : {
              parentChildCount: 2,
              llm: {
                self: 1,
                parent: 1,
                children: 1,
                droppedCount: 0,
                truncatedChildren: 0,
                parentRejected: false,
              },
            };
      return {
        type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
        payload: { ...base, applied: true, appliedCount: 1, ...llm },
      };
    }
    return undefined;
  };

  const previewThen = async (
    client: EmbedDaemonClient,
    request: string,
  ): Promise<{
    sent: Record<string, unknown>[];
    runtime: EmbedRuntime;
    container: HTMLElement;
  }> => {
    const { sent, runtime } = await setupPanel({ client, respond: respondPreview });
    const container = mounted?.container as HTMLElement;
    await act(async () => {
      fireTextarea(
        container.querySelector('textarea[aria-label="스타일 변경 요청"]') as HTMLTextAreaElement,
        request,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="apply"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    return { sent, runtime, container };
  };

  it('aborts the running generation and clears the preview when the scope changes (INT-20261224-123630 F-4)', async () => {
    const signals: AbortSignal[] = [];
    const answers: ((value: { kind: 'ok'; status: number; data: unknown }) => void)[] = [];
    const client: EmbedDaemonClient = {
      ...okClient(),
      handleDaemonRequest: vi.fn((message: Record<string, unknown>) => {
        if (message['path'] === '/style-previews/generate') {
          signals.push(message['signal'] as AbortSignal);
          return new Promise<never>((resolve) => {
            answers.push(resolve as never);
          });
        }
        const data =
          message['path'] === '/style-previews/config'
            ? { configured: true, provider: 'anthropic', model: 'm' }
            : {};
        return Promise.resolve({ kind: 'ok' as const, status: 200, data });
      }),
    };
    const { sent, container } = await previewThen(
      client,
      'background-color: tomato, 보기 좋게 배치해줘',
    );
    expect(signals).toHaveLength(0);
    await act(async () => {
      (
        container.querySelector(
          'button[data-style-request-preview-action="ai"]',
        ) as HTMLButtonElement
      ).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(signals).toHaveLength(1);
    const setsBefore = messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET).length;

    await act(async () => {
      (container.querySelector('input[value="component"]') as HTMLInputElement).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(signals[0]?.aborted).toBe(true);
    expect(
      messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR).length,
    ).toBeGreaterThan(0);

    await act(async () => {
      answers[0]?.({
        kind: 'ok',
        status: 200,
        data: {
          patches: [{ target: 'parent', declarations: [{ property: 'display', value: 'grid' }] }],
          droppedCount: 0,
        },
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(messagesOfType(sent, FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET)).toHaveLength(
      setsBefore,
    );
  });

  it('clears the selection highlight when the panel collapses (INT-20261224-125447 U-7)', async () => {
    const { sent } = await setupPanel();
    const highlights = () => messagesOfType(sent, FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE);
    expect(highlights()).toHaveLength(0);
    await act(async () => {
      mounted?.container
        .querySelector<HTMLButtonElement>('button[aria-label="CSSPicker 패널 접기"]')
        ?.click();
    });
    expect(highlights().map((message) => message['payload'])).toEqual([
      { tabId: expect.any(Number), nodeId: null },
    ]);
  });

  it.each([
    ['visible', 10, 'Layer0'],
    ['off-screen', -500, null],
  ])('sends the %s layer highlight (INT-20261224-125447 U-7)', async (_name, y, nodeId) => {
    const { sent, runtime } = await setupPanel();
    await act(async () => {
      Array.from(mounted?.container.querySelectorAll('button') ?? [])
        .find((button) => button.textContent?.includes('Layer0'))
        ?.click();
    });
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId: 'pick-1',
        viewportWidth: 1280,
        viewportHeight: 720,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: [],
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
        reactTarget,
        rect: { x: 10, y, width: 100, height: 30 },
      },
    });
    const last = messagesOfType(sent, FEATURE_MESSAGE_TYPES.HIGHLIGHT_2D_NODE).at(-1);
    expect(last?.['payload']).toMatchObject({ nodeId });
  });

  it('clears the preview before requesting another layer context (INT-20261224-123630 F-5)', async () => {
    const { sent, container } = await previewThen(okClient(), 'background-color: tomato');
    sent.length = 0;
    await act(async () => {
      Array.from(container.querySelectorAll('button'))
        .find((button) => button.textContent?.includes('Layer0'))
        ?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(
      sent
        .map((message) => message['type'])
        .filter(
          (type) =>
            type === FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR ||
            type === FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
        ),
    ).toEqual([
      FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
    ]);
  });

  it('clears the preview before requesting the context of a new pick (INT-20261224-123630 F-5)', async () => {
    const { sent, runtime } = await previewThen(okClient(), 'background-color: tomato');
    sent.length = 0;
    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-2', ok: true, reactTarget, styleContext, warnings: [] },
    });
    expect(
      sent
        .map((message) => message['type'])
        .filter(
          (type) =>
            type === FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR ||
            type === FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
        ),
    ).toEqual([
      FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_REQUEST,
    ]);
  });

  it('sends self edits and the original sentence but no parent/children patches (INT-20261224-123630 AC-17)', async () => {
    const REQUEST = 'background-color: tomato, 보기 좋게 배치해줘';
    const requests: { path: unknown; body: unknown }[] = [];
    const client: EmbedDaemonClient = {
      ...okClient(),
      handleDaemonRequest: vi.fn(async (message: Record<string, unknown>) => {
        requests.push({ path: message['path'], body: message['body'] });
        const data =
          message['path'] === '/style-previews/config'
            ? { configured: true, provider: 'anthropic', model: 'm' }
            : message['path'] === '/style-previews/generate'
              ? {
                  patches: [
                    { target: 'self', declarations: [{ property: 'gap', value: '4px' }] },
                    { target: 'parent', declarations: [{ property: 'display', value: 'grid' }] },
                    { target: 'children', declarations: [{ property: 'order', value: '7' }] },
                  ],
                  droppedCount: 0,
                }
              : {};
        return { kind: 'ok' as const, status: 200, data };
      }),
    };
    await setupPanel({ client, respond: respondPreview });
    const container = mounted?.container as HTMLElement;
    const press = async (selector: string): Promise<void> => {
      await act(async () => {
        (container.querySelector(selector) as HTMLButtonElement).click();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    await act(async () => {
      fireTextarea(
        container.querySelector('textarea[aria-label="스타일 변경 요청"]') as HTMLTextAreaElement,
        REQUEST,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await press('button[data-style-request-preview-action="apply"]');
    await press('button[data-style-request-preview-action="ai"]');
    expect(
      container.querySelector('[data-style-preview-llm]')?.getAttribute('data-style-preview-llm'),
    ).toBe('applied');
    await press('button[data-style-request-preview-action="confirm"]');
    const notices = [container.textContent];
    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const posted = requests.find(({ path }) => path === '/changes')?.body as {
      items: { changes: { property: string; after: string }[]; styleRequest?: string }[];
    };
    expect(posted.items).toHaveLength(1);
    expect(posted.items[0]?.changes.map(({ property, after }) => [property, after])).toEqual([
      ['gap', '4px'],
      ['background-color', 'tomato'],
    ]);
    expect(posted.items[0]?.styleRequest).toBe(REQUEST);
    expect(JSON.stringify(posted)).not.toContain('"order"');
    // 부모 위치 정보가 없으면 값을 저장하지 않고 알린다(INT-20261225-011031 FR-12).
    expect(JSON.stringify(posted)).not.toContain('"grid"');
    expect(notices.at(-1)).toContain('부모 위치를 찾지 못해 값은 저장하지 않고');
  });

  it('직접 입력한 선언과 그라데이션을 말한 순서대로 저장하고 미리보기 규칙으로 남긴다 (INT-20261225-011032 AC-4)', async () => {
    const { sent } = await setupPanel({ respond: respondPreview });
    const container = mounted?.container as HTMLElement;
    const textarea = container.querySelector(
      'textarea[aria-label="스타일 변경 요청"]',
    ) as HTMLTextAreaElement;
    const press = async (text: string): Promise<void> => {
      await act(async () => {
        Array.from(container.querySelectorAll('button'))
          .find((entry) => entry.textContent?.startsWith(text))
          ?.click();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    await act(async () => {
      fireTextarea(
        textarea,
        'padding: 20px; padding-top: 5px; background-image: linear-gradient(to bottom, blue, white); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12)',
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await press('미리보기 적용');
    await press('확정');
    expect(messagesOfType(sent, 'PREVIEW_SET').at(-1)?.['payload']).toMatchObject({
      cssRule: expect.stringMatching(
        /padding: 20px !important; padding-top: 5px !important; background-image: linear-gradient\(to bottom, blue, white\) !important; box-shadow: 0 1px 2px rgba\(0, 0, 0, 0\.12\)/,
      ),
    });
    expect(container.querySelector('[data-style-request-choice]')).toBeNull();
  });

  it('saves a layout control as a parent change, sends it and resets it (INT-20261225-011031)', async () => {
    const bodies: unknown[] = [];
    const client: EmbedDaemonClient = {
      ...okClient(),
      handleDaemonRequest: vi.fn(async (message: Record<string, unknown>) => {
        if (message['path'] === '/changes') {
          bodies.push(message['body']);
        }
        return { kind: 'ok' as const, status: 200, data: {} };
      }),
    };
    const { sent } = await setupPanel({
      client,
      parent: { reactTarget, authored: [], computed: [] },
      respond: (message) => {
        if (message['type'] !== 'INLINE_STYLE_PREVIEW_SET') {
          return undefined;
        }
        const { changeId, requestSeq } = message['payload'] as Record<string, unknown>;
        const declarations = [{ property: 'display', value: 'flex', source: '가로' }];
        return {
          type: 'INLINE_STYLE_PREVIEW_RESULT',
          payload: {
            changeId,
            requestSeq,
            applied: true,
            appliedCount: 1,
            parentChildCount: 2,
            layout: {
              target: 'parent',
              declarations: [],
              parentDeclarations: declarations,
              affectedCount: 2,
              notes: [],
              failures: [],
              choices: [],
            },
          },
        };
      },
    });
    const container = mounted?.container as HTMLElement;
    const press = async (text: string): Promise<void> => {
      const button = Array.from(container.querySelectorAll('button')).find(
        (entry) => entry.textContent === text,
      );
      await act(async () => {
        button?.click();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    await press('가로');
    expect(container.textContent).toContain('부모가 바뀝니다 · 함께 있는 요소 2개');
    await press('확정');
    expect(container.textContent).toContain('부모: display: flex');
    expect(messagesOfType(sent, 'PREVIEW_SET').at(-1)?.['payload']).toMatchObject({
      cssRule: '',
      parentCssRule: expect.stringContaining('display: flex !important'),
    });
    await press('처음 값으로');
    expect(container.textContent).not.toContain('부모: display');
    expect(messagesOfType(sent, 'PREVIEW_REMOVE_ITEM')).not.toHaveLength(0);

    await press('가로');
    await press('확정');
    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(bodies).toEqual([
      {
        items: [
          expect.objectContaining({
            changes: [],
            parentChange: expect.objectContaining({
              affectedCount: 2,
              changes: [expect.objectContaining({ property: 'display', after: 'flex' })],
            }),
          }),
        ],
      },
    ]);
  });

  it('sends the later confirmed property after the earlier one so it wins (INT-20261224-123630 FR-19)', async () => {
    const requests: { path: unknown; body: unknown }[] = [];
    const client: EmbedDaemonClient = {
      ...okClient(),
      handleDaemonRequest: vi.fn(async (message: Record<string, unknown>) => {
        requests.push({ path: message['path'], body: message['body'] });
        const data =
          message['path'] === '/style-previews/config'
            ? { configured: true, provider: 'anthropic', model: 'm' }
            : message['path'] === '/style-previews/generate'
              ? {
                  patches: [
                    {
                      target: 'self',
                      declarations: [{ property: 'border', value: '1px solid red' }],
                    },
                  ],
                  droppedCount: 0,
                }
              : {};
        return { kind: 'ok' as const, status: 200, data };
      }),
    };
    await setupPanel({ client, respond: respondPreview });
    const container = mounted?.container as HTMLElement;
    const settle = async (action: () => void): Promise<void> => {
      await act(async () => {
        action();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    const confirmRequest = async (request: string, ...actions: string[]): Promise<void> => {
      await settle(() =>
        fireTextarea(
          container.querySelector('textarea[aria-label="스타일 변경 요청"]') as HTMLTextAreaElement,
          request,
        ),
      );
      for (const action of ['apply', ...actions, 'confirm']) {
        await settle(() =>
          (
            container.querySelector(
              `button[data-style-request-preview-action="${action}"]`,
            ) as HTMLButtonElement
          ).click(),
        );
      }
    };
    await confirmRequest('border-color: blue');
    await confirmRequest('border-color: green, 보기 좋게 배치해줘', 'ai');
    await settle(() => editPanelSend(container).click());

    const posted = requests.find(({ path }) => path === '/changes')?.body as {
      items: { changes: { property: string; after: string }[] }[];
    };
    expect(posted.items[0]?.changes.map(({ property, after }) => [property, after])).toEqual([
      ['border', '1px solid red'],
      ['border-color', 'green'],
    ]);
  });

  it('keeps confirmed % values after a px control edit without dropping other units (INT-20261224-123630 FR-19)', async () => {
    const requests: { path: unknown; body: unknown }[] = [];
    const client: EmbedDaemonClient = {
      ...okClient(),
      handleDaemonRequest: vi.fn(async (message: Record<string, unknown>) => {
        requests.push({ path: message['path'], body: message['body'] });
        return { kind: 'ok' as const, status: 200, data: {} };
      }),
    };
    await setupPanel({
      client,
      respond: respondPreview,
      authored: [
        { property: 'width', before: '430px', beforeComputed: '430px' },
        { property: 'border-radius', before: '8px', beforeComputed: '8px' },
        { property: 'padding-top', before: '4px', beforeComputed: '4px' },
      ],
    });
    const container = mounted?.container as HTMLElement;
    const settle = async (action: () => void): Promise<void> => {
      await act(async () => {
        action();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    };
    const adjust = (label: string, value: string): Promise<void> =>
      settle(() => {
        const input = container.querySelector(`input[aria-label="${label}"]`) as HTMLInputElement;
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
          input,
          value,
        );
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    await adjust('폭', '480');
    await adjust('모서리', '12');
    await adjust('패딩', '20');
    await settle(() =>
      fireTextarea(
        container.querySelector('textarea[aria-label="스타일 변경 요청"]') as HTMLTextAreaElement,
        'width: 100%; padding: 5%',
      ),
    );
    for (const action of ['apply', 'confirm']) {
      await settle(() =>
        (
          container.querySelector(
            `button[data-style-request-preview-action="${action}"]`,
          ) as HTMLButtonElement
        ).click(),
      );
    }
    await settle(() => editPanelSend(container).click());

    const posted = requests.find(({ path }) => path === '/changes')?.body as {
      items: { changes: { property: string; after: string; unit?: string }[] }[];
    };
    expect(
      posted.items[0]?.changes.map(({ property, after, unit }) => [property, after, unit]),
    ).toEqual([
      ['border-radius', '12px', 'px'],
      ['padding-top', '20px', 'px'],
      ['width', '100%', undefined],
      ['padding', '5%', undefined],
    ]);
  });
});

describe('InspectorPanel — applied verification (INT-20261225-011035)', () => {
  const APPLIED = createPendingChange({ id: 'server-1', status: 'applied' });

  /** 패널을 Shadow root 에 띄우고 데몬 소켓을 연다. */
  const setup = async (changes: readonly unknown[] = []) => {
    const sockets: {
      onopen: (() => void) | null;
      onmessage: ((event: { data: unknown }) => void) | null;
      onclose: (() => void) | null;
    }[] = [];
    vi.stubGlobal(
      'WebSocket',
      class {
        onopen = null;
        onmessage = null;
        onclose = null;
        close = (): void => undefined;
        constructor() {
          sockets.push(this);
        }
      },
    );
    const posts: unknown[] = [];
    const asked: string[] = [];
    const client: EmbedDaemonClient = {
      handleDaemonRequest: vi.fn(async (message: Record<string, unknown>) => {
        if (message['path'] !== '/changes' || message['method'] !== 'POST') {
          return { kind: 'ok' as const, status: 200, data: {} };
        }
        posts.push(message);
        const { items } = message['body'] as { items: { clientChangeId: string }[] };
        return {
          kind: 'ok' as const,
          status: 200,
          data: {
            changes: items.map(({ clientChangeId }) => createPendingChange({ clientChangeId })),
          },
        };
      }),
      requestJson: vi.fn(async (path: string) => {
        asked.push(path);
        const data = path.startsWith('/changes?ids=')
          ? { changes, notFoundIds: [] }
          : { changes: [], previews: [] };
        return { kind: 'ok' as const, status: 200, data };
      }),
      wsConnectInfo: vi.fn(async () => ({ url: 'ws://localhost:5173/ws', protocols: [] })),
      refreshBootstrapToken: vi.fn(async () => true),
    };
    const features: unknown[] = [];
    const runtime = createEmbedRuntime({
      client,
      getFeatures: () => ({
        handleMessage(message: unknown) {
          features.push((message as { type: unknown }).type);
          return true;
        },
      }),
    });
    const target = document.createElement('button');
    target.setAttribute('data-cp-mount', 'i-a');
    const host = document.createElement('div');
    document.body.append(target, host);
    const settle = (action: () => void): Promise<void> =>
      act(async () => {
        action();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    await settle(() => {
      mounted = render(
        <EditStoreProvider runtime={runtime}>
          <InspectorPanel
            config={CONFIG}
            runtime={runtime}
            client={client}
            pageUrl="http://localhost:5173/"
          />
        </EditStoreProvider>,
      );
    });
    const { container } = mounted as unknown as RenderResult;
    host.attachShadow({ mode: 'open' }).append(container);
    await settle(() => sockets[0]?.onopen?.());
    return { sockets, posts, asked, features, runtime, target, container, settle };
  };

  const sendPadding = async (panel: Awaited<ReturnType<typeof setup>>): Promise<void> => {
    const { runtime, container, settle } = panel;
    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-1', ok: true, reactTarget, styleContext, warnings: [] },
    });
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId: 'pick-1',
        viewportWidth: 1280,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: [{ property: 'padding-top', before: '4px', beforeComputed: '4px' }],
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
      },
    });
    await settle(() => {
      const input = container.querySelector('input[aria-label="패딩"]') as HTMLInputElement;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '20');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle(() => editPanelSend(container).click());
  };

  const waitForResult = (): Promise<void> =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 600));
    });

  const summaryOf = (container: HTMLElement) =>
    container.querySelector('[data-verify-summary]')?.textContent;

  beforeEach(() => sessionStorage.clear());

  it('checks an applied item after its preview is removed and never sends again', async () => {
    const panel = await setup();
    await sendPadding(panel);
    panel.target.style.paddingTop = '20px';
    const measured = vi.spyOn(panel.target, 'getAnimations').mockImplementation(() => {
      panel.features.push('measured');
      return [];
    });
    await panel.settle(() =>
      panel.sockets[0]?.onmessage?.({
        data: JSON.stringify({
          type: 'change:applied',
          payload: { ids: ['server-1'] },
          emittedAt: '2026-12-25T00:00:00.000Z',
        }),
      }),
    );
    expect(summaryOf(panel.container)).toBe('');
    await waitForResult();
    expect(summaryOf(panel.container)).toBe('1건 중 1건 반영됨');
    expect(measured).toHaveBeenCalledTimes(1);
    expect(panel.features.slice(-2)).toEqual([
      FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM,
      'measured',
    ]);
    expect(panel.posts).toHaveLength(1);
  });

  it('checks an item applied while the socket was closed', async () => {
    const panel = await setup([APPLIED]);
    await sendPadding(panel);
    panel.target.style.paddingTop = '20px';
    await panel.settle(() => panel.sockets[0]?.onopen?.());
    expect(panel.asked).toContain('/changes?ids=server-1');
    await waitForResult();
    expect(summaryOf(panel.container)).toBe('1건 중 1건 반영됨');
  });

  it('asks for the stored item after a reload and shows only the summary', async () => {
    const first = await setup();
    await sendPadding(first);
    mounted?.unmount();
    cleanupDom();

    const second = await setup([APPLIED]);
    second.target.style.paddingTop = '20px';
    expect(second.asked).toContain('/changes?ids=server-1');
    await waitForResult();
    expect(summaryOf(second.container)).toBe('1건 중 1건 반영됨');
    expect(second.container.querySelectorAll('[data-change-id]')).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });
});

describe('InspectorPanel — style reference wiring (INT-20261225-011037)', () => {
  it('starts from the edit panel, keeps the selection and edits the current draft', async () => {
    const client = hangingClient([]);
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    const sendMessage = vi.spyOn(runtime, 'sendMessage');
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    const { container } = mounted;
    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-1', ok: true, reactTarget, styleContext, warnings: [] },
    });
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId: 'pick-1',
        viewportWidth: 1280,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: [],
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
      },
    });
    const button = () => container.querySelector<HTMLElement>('[data-style-reference] button');
    await act(async () => button()?.click());
    const started = sendMessage.mock.calls
      .map(([message]) => message as { type: string; payload: Record<string, unknown> })
      .find(({ payload }) => payload?.['purpose'] === 'reference');
    expect(started?.type).toBe(FEATURE_MESSAGE_TYPES.OVERLAY_PICK_MODE);

    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.STYLE_REFERENCE_RESULT,
      payload: {
        ok: true,
        changeId: started?.payload['changeId'],
        groups: { color: { 'background-color': 'rgb(1, 2, 3)' } },
        reference: { location: null, classTokens: ['btn'], tokens: [], previewed: false },
        differentKind: false,
      },
    });
    expect(button()?.textContent).toBe('가져오기 취소');
    const rows = container.querySelectorAll('section[aria-label="변경 대기열"] [data-change-id]');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain('background-color');
  });
});

describe('InspectorPanel — Chrome AI top install prompt (INT-20261231-100534)', () => {
  const flushAsync = async (): Promise<void> => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  const clientWithExternalLlm = (): EmbedDaemonClient => ({
    handleDaemonRequest: vi.fn((message: Record<string, unknown>) => {
      if (message['path'] === '/style-preview/config' && message['method'] === 'GET') {
        return Promise.resolve({
          kind: 'ok' as const,
          status: 200,
          data: { enabled: true, provider: 'openai', model: 'gpt-4o-mini' },
        });
      }
      return Promise.resolve({ kind: 'ok' as const, status: 200, data: {} });
    }),
    requestJson: vi.fn(() => new Promise<never>(() => undefined)),
    wsConnectInfo: vi.fn(() => new Promise<never>(() => undefined)),
    refreshBootstrapToken: vi.fn(async () => true),
  });

  it('shows top prompt for downloadable/no-api and compact status badge for available/unavailable before element selection', async () => {
    vi.stubGlobal('LanguageModel', {
      availability: vi.fn(async () => 'downloadable'),
      create: vi.fn(),
    });
    const client = clientWithExternalLlm();
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    await flushAsync();
    expect(
      mounted.container.querySelector('[data-chrome-ai-install-prompt="downloadable"]'),
    ).not.toBeNull();
    mounted.unmount();
    mounted = null;

    vi.stubGlobal('LanguageModel', undefined);
    const noApiRuntime = createEmbedRuntime({ client, getFeatures: () => null });
    mounted = render(
      <EditStoreProvider runtime={noApiRuntime}>
        <InspectorPanel
          config={CONFIG}
          runtime={noApiRuntime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    await flushAsync();
    expect(
      mounted.container.querySelector('[data-chrome-ai-install-prompt="no-api"]'),
    ).not.toBeNull();
    mounted.unmount();
    mounted = null;

    for (const [status, expectedLabel] of [
      ['available', 'Chrome AI 준비됨'],
      ['unavailable', 'Chrome AI 사용 불가'],
    ] as const) {
      vi.stubGlobal('LanguageModel', {
        availability: vi.fn(async () => status),
        create: vi.fn(),
      });
      const statusRuntime = createEmbedRuntime({ client, getFeatures: () => null });
      mounted = render(
        <EditStoreProvider runtime={statusRuntime}>
          <InspectorPanel
            config={CONFIG}
            runtime={statusRuntime}
            client={client}
            pageUrl="http://localhost:5173/"
          />
        </EditStoreProvider>,
      );
      await flushAsync();
      expect(mounted.container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
      const badge = mounted.container.querySelector(
        `[data-chrome-ai-status-badge="${status}"]`,
      ) as HTMLButtonElement;
      expect(badge).not.toBeNull();
      expect(badge.textContent).toContain(expectedLabel);

      act(() => {
        badge.click();
      });
      expect(
        mounted.container.querySelector(`[data-chrome-ai-status-guide="${status}"]`)?.textContent,
      ).toContain(
        '내부 디버그 페이지 사용 설정 후 chrome://on-device-internals에서 모델 상태(Model Status)를 확인하세요',
      );
      mounted.unmount();
      mounted = null;
    }
  });

  it('keeps ChromeAiStatusChip re-entry available after permanently dismissing the top prompt', async () => {
    vi.stubGlobal('LanguageModel', {
      availability: vi.fn(async () => 'downloadable'),
      create: vi.fn(),
    });
    const client = hangingClient([]);
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    await flushAsync();

    const dismissButton = mounted.container.querySelector(
      '[data-chrome-ai-prompt-dismiss="true"]',
    ) as HTMLButtonElement;
    expect(dismissButton).not.toBeNull();
    act(() => {
      dismissButton.click();
    });

    expect(mounted.container.querySelector('[data-chrome-ai-install-prompt]')).toBeNull();
    expect(localStorage.getItem(CHROME_AI_PROMPT_DISMISSED_KEY)).toBe('1');
    expect(localStorage.getItem(CHROME_AI_ONBOARDING_HIDDEN_KEY)).toBeNull();

    await emit(runtime, {
      type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
      payload: { requestId: 'pick-1', ok: true, reactTarget, styleContext, warnings: [] },
    });
    await emit(runtime, {
      type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
      payload: {
        pickId: 'pick-1',
        viewportWidth: 1280,
        colorScheme: 'light',
        rootFontSizePx: 16,
        cssVariables: [],
        instanceCount: null,
        instanceCountTruncated: false,
        authored: [],
        portalBoundaryIndexes: [],
        targetKeySet: ['i-a'],
      },
    });

    expect(mounted.container.querySelector('[data-chrome-ai-chip="downloadable"]')).not.toBeNull();
  });
});

describe('InspectorPanel — floating panel drag move (INT-20261231-114121)', () => {
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;

  const setViewport = (width: number, height: number): void => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  };

  beforeEach(() => {
    setViewport(1280, 800);
  });

  afterEach(() => {
    setViewport(originalInnerWidth, originalInnerHeight);
  });

  const mountPanel = () => {
    const client = hangingClient([]);
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    return { container: mounted.container, runtime, client };
  };

  const mockPanelRect = (
    panel: HTMLElement,
    rect: { left: number; top: number; width: number; height: number },
  ) =>
    vi.spyOn(panel, 'getBoundingClientRect').mockImplementation(() => {
      const left = panel.style.left ? Number.parseFloat(panel.style.left) : rect.left;
      const top = panel.style.top ? Number.parseFloat(panel.style.top) : rect.top;
      return {
        x: left,
        y: top,
        left,
        top,
        width: rect.width,
        height: rect.height,
        right: left + rect.width,
        bottom: top + rect.height,
        toJSON: () => ({}),
      };
    });

  const dispatchPointer = (
    target: EventTarget,
    type: string,
    init: {
      clientX?: number;
      clientY?: number;
      button?: number;
      pointerId?: number;
      pointerType?: string;
    } = {},
  ): void => {
    const EventCtor = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    const event = new EventCtor(type, {
      bubbles: true,
      cancelable: true,
      clientX: init.clientX ?? 0,
      clientY: init.clientY ?? 0,
      button: init.button ?? 0,
    });
    if (!('pointerId' in event) || (event as PointerEvent).pointerId !== (init.pointerId ?? 1)) {
      Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
    }
    if (
      !('pointerType' in event) ||
      (event as PointerEvent).pointerType !== (init.pointerType ?? 'mouse')
    ) {
      Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'mouse' });
    }
    act(() => {
      target.dispatchEvent(event);
    });
  };

  it('shows drag handle and grip only in floating mode and keeps FAB unaffected', () => {
    const { container } = mountPanel();
    const panel = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    const fab = container.querySelector('[data-cp-embed-fab]') as HTMLElement;

    expect(panel.querySelector('[data-cp-embed-drag-handle]')).not.toBeNull();
    expect(panel.querySelector('[data-cp-embed-drag-grip]')).not.toBeNull();
    expect(fab.hasAttribute('data-cp-embed-drag-handle')).toBe(false);

    const rightButton = container.querySelector(
      '[data-cp-embed-dock="right"]',
    ) as HTMLButtonElement;
    act(() => {
      rightButton.click();
    });
    expect(panel.getAttribute('data-dock')).toBe('right');
    expect(panel.querySelector('[data-cp-embed-drag-handle]')).toBeNull();
    expect(panel.querySelector('[data-cp-embed-drag-grip]')).toBeNull();

    const bottomButton = container.querySelector(
      '[data-cp-embed-dock="bottom"]',
    ) as HTMLButtonElement;
    act(() => {
      bottomButton.click();
    });
    expect(panel.getAttribute('data-dock')).toBe('bottom');
    expect(panel.querySelector('[data-cp-embed-drag-handle]')).toBeNull();
    expect(panel.querySelector('[data-cp-embed-drag-grip]')).toBeNull();
  });

  it('moves the panel after crossing the 4px threshold, clamps live, and persists only on pointerup', () => {
    const { container } = mountPanel();
    const panel = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    const header = container.querySelector('[data-cp-embed-drag-handle]') as HTMLElement;
    mockPanelRect(panel, { left: 844, top: 236, width: 420, height: 500 });

    dispatchPointer(header, 'pointerdown', { clientX: 900, clientY: 260, button: 0 });
    dispatchPointer(window, 'pointermove', { clientX: 902, clientY: 261 });
    expect(panel.getAttribute('data-dragging')).toBeNull();
    expect(panel.style.left).toBe('');
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBeNull();

    dispatchPointer(window, 'pointermove', { clientX: 700, clientY: 160 });
    expect(panel.getAttribute('data-dragging')).toBe('true');
    expect(panel.style.left).toBe('644px');
    expect(panel.style.top).toBe('136px');
    expect(panel.style.right).toBe('auto');
    expect(panel.style.bottom).toBe('auto');
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBeNull();

    // 화면 밖으로 끌어도 8px 여백 안에 클램핑된다.
    dispatchPointer(window, 'pointermove', { clientX: -500, clientY: -500 });
    expect(panel.style.left).toBe('8px');
    expect(panel.style.top).toBe('8px');

    dispatchPointer(window, 'pointerup', { clientX: -500, clientY: -500 });
    expect(panel.getAttribute('data-dragging')).toBeNull();
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBe('{"x":8,"y":8}');
  });

  it('ignores non-primary mouse buttons and interactive header controls', () => {
    const { container } = mountPanel();
    const panel = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    const header = container.querySelector('[data-cp-embed-drag-handle]') as HTMLElement;
    const dockRight = container.querySelector('[data-cp-embed-dock="right"]') as HTMLButtonElement;
    mockPanelRect(panel, { left: 844, top: 236, width: 420, height: 500 });

    dispatchPointer(header, 'pointerdown', { clientX: 900, clientY: 260, button: 2 });
    dispatchPointer(window, 'pointermove', { clientX: 700, clientY: 160 });
    dispatchPointer(window, 'pointerup', { clientX: 700, clientY: 160 });
    expect(panel.style.left).toBe('');
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBeNull();

    // 도킹 버튼에서 시작된 pointerdown 은 드래그를 시작하지 않는다.
    dispatchPointer(dockRight, 'pointerdown', { clientX: 950, clientY: 260, button: 0 });
    dispatchPointer(window, 'pointermove', { clientX: 750, clientY: 160 });
    dispatchPointer(window, 'pointerup', { clientX: 750, clientY: 160 });
    expect(panel.style.left).toBe('');
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBeNull();
  });

  it('resets to default position on header double-click but ignores button double-click', () => {
    localStorage.setItem(FLOATING_POSITION_STORAGE_KEY, JSON.stringify({ x: 120, y: 90 }));
    const { container } = mountPanel();
    const panel = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    const header = container.querySelector('[data-cp-embed-drag-handle]') as HTMLElement;
    const collapseButton = container.querySelector('[data-cp-embed-collapse]') as HTMLButtonElement;

    expect(panel.style.left).toBe('120px');
    expect(panel.style.top).toBe('90px');

    act(() => {
      collapseButton.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    expect(panel.style.left).toBe('120px');
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).not.toBeNull();

    act(() => {
      header.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    });
    expect(panel.style.left).toBe('');
    expect(panel.style.top).toBe('');
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBeNull();
  });

  it('preserves position across collapse/reopen, dock switching, and remount, and clamps on resize', () => {
    localStorage.setItem(FLOATING_POSITION_STORAGE_KEY, JSON.stringify({ x: 300, y: 200 }));
    const { container } = mountPanel();
    const panel = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    mockPanelRect(panel, { left: 300, top: 200, width: 420, height: 400 });

    expect(panel.style.left).toBe('300px');
    expect(panel.style.top).toBe('200px');

    // 도킹 전환 시 인라인 위치가 제거되고 floating 복귀 시 복원된다.
    const dockRight = container.querySelector('[data-cp-embed-dock="right"]') as HTMLButtonElement;
    const dockFloating = container.querySelector(
      '[data-cp-embed-dock="floating"]',
    ) as HTMLButtonElement;
    act(() => {
      dockRight.click();
    });
    expect(panel.style.left).toBe('');
    act(() => {
      dockFloating.click();
    });
    expect(panel.style.left).toBe('300px');
    expect(panel.style.top).toBe('200px');

    // 접었다 다시 열어도 위치가 유지된다.
    const collapseButton = container.querySelector('[data-cp-embed-collapse]') as HTMLButtonElement;
    const fab = container.querySelector('[data-cp-embed-fab]') as HTMLButtonElement;
    act(() => {
      collapseButton.click();
    });
    expect(container.querySelector('[data-cp-embed-panel]')).toBeNull();
    act(() => {
      fab.click();
    });
    const reopened = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    mockPanelRect(reopened, { left: 300, top: 200, width: 420, height: 400 });
    expect(reopened.style.left).toBe('300px');
    expect(reopened.style.top).toBe('200px');

    // 창 축소 시 새 뷰포트 안으로 자동 클램핑 및 저장 갱신된다.
    setViewport(600, 500);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(reopened.style.left).toBe('172px');
    expect(reopened.style.top).toBe('92px');
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBe('{"x":172,"y":92}');

    // 재마운트 시 저장된 위치를 복원한다.
    mounted?.unmount();
    mounted = null;
    const remounted = mountPanel();
    const remountedPanel = remounted.container.querySelector(
      '[data-cp-embed-panel]',
    ) as HTMLElement;
    expect(remountedPanel.style.left).toBe('172px');
    expect(remountedPanel.style.top).toBe('92px');
  });

  it('cleans up dragging without persisting on pointercancel or window blur', () => {
    const { container } = mountPanel();
    const panel = container.querySelector('[data-cp-embed-panel]') as HTMLElement;
    const header = container.querySelector('[data-cp-embed-drag-handle]') as HTMLElement;
    mockPanelRect(panel, { left: 844, top: 236, width: 420, height: 500 });

    dispatchPointer(header, 'pointerdown', { clientX: 900, clientY: 260, button: 0 });
    dispatchPointer(window, 'pointermove', { clientX: 800, clientY: 200 });
    expect(panel.getAttribute('data-dragging')).toBe('true');

    dispatchPointer(window, 'pointercancel', { clientX: 800, clientY: 200 });
    expect(panel.getAttribute('data-dragging')).toBeNull();
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBeNull();

    dispatchPointer(header, 'pointerdown', { clientX: 800, clientY: 200, button: 0 });
    dispatchPointer(window, 'pointermove', { clientX: 700, clientY: 150 });
    expect(panel.getAttribute('data-dragging')).toBe('true');

    act(() => {
      window.dispatchEvent(new Event('blur'));
    });
    expect(panel.getAttribute('data-dragging')).toBeNull();
    expect(localStorage.getItem(FLOATING_POSITION_STORAGE_KEY)).toBeNull();
  });
});

describe('InspectorPanel — selective & single send (INT-20261231-135323 AC-4·AC-5·AC-6·AC-7)', () => {
  const setupSelective = async () => {
    const postedBatches: string[][] = [];
    const sentFeatures: { readonly type: string; readonly payload: unknown }[] = [];
    let storeRef: EditStore | null = null;
    const StoreProbe = () => {
      storeRef = useEditStore();
      return null;
    };
    const client: EmbedDaemonClient = {
      handleDaemonRequest: vi.fn(async (message: Record<string, unknown>) => {
        if (message['path'] === '/changes' && message['method'] === 'POST') {
          const { items } = message['body'] as { items: { clientChangeId: string }[] };
          postedBatches.push(items.map((item) => item.clientChangeId));
          return {
            kind: 'ok' as const,
            status: 200,
            data: {
              changes: items.map(({ clientChangeId }, index) =>
                createPendingChange({
                  id: `server-${postedBatches.length}-${index}`,
                  clientChangeId,
                }),
              ),
            },
          };
        }
        return { kind: 'ok' as const, status: 200, data: {} };
      }),
      requestJson: vi.fn(() => new Promise<never>(() => undefined)),
      wsConnectInfo: vi.fn(() => new Promise<never>(() => undefined)),
      refreshBootstrapToken: vi.fn(async () => true),
    };
    const runtime = createEmbedRuntime({
      client,
      getFeatures: () => ({
        handleMessage(message: unknown) {
          if (typeof message === 'object' && message !== null && 'type' in message) {
            const record = message as { type: string; payload?: unknown };
            sentFeatures.push({ type: record.type, payload: record.payload });
          }
          return true;
        },
      }),
    });
    mounted = render(
      <EditStoreProvider runtime={runtime}>
        <StoreProbe />
        <InspectorPanel
          config={CONFIG}
          runtime={runtime}
          client={client}
          pageUrl="http://localhost:5173/"
        />
      </EditStoreProvider>,
    );
    const { container } = mounted;

    const pickAndEdit = async (pickId: string, slot: string, styleRequest: string) => {
      await emit(runtime, {
        type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
        payload: {
          requestId: pickId,
          ok: true,
          reactTarget: { ...reactTarget, slotSelector: slot },
          styleContext,
          warnings: [],
        },
      });
      await emit(runtime, {
        type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
        payload: {
          pickId,
          viewportWidth: 1280,
          colorScheme: 'light',
          rootFontSizePx: 16,
          cssVariables: [],
          instanceCount: null,
          instanceCountTruncated: false,
          authored: [],
          portalBoundaryIndexes: [],
          targetKeySet: [`i-${pickId}`],
        },
      });
      const textarea = container.querySelector(
        'textarea[aria-label="스타일 변경 요청"]',
      ) as HTMLTextAreaElement;
      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
        setter?.call(textarea, styleRequest);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
      return storeRef!.state.items[storeRef!.state.items.length - 1]!;
    };

    return {
      container,
      postedBatches,
      sentFeatures,
      getStore: () => storeRef!,
      pickAndEdit,
    };
  };

  it('sends target + derived drafts from EditPanel, preserves unsent drafts/previews, and closes EditPanel (AC-6·AC-7·D-09)', async () => {
    const { container, postedBatches, sentFeatures, getStore, pickAndEdit } =
      await setupSelective();

    const otherDraft = await pickAndEdit('pick-other', '.slot-other', '배경색 파랑');
    const mainDraft = await pickAndEdit('pick-main', '.slot-main', '배경색 토마토로');

    // Add a derived :hover draft linked to mainDraft.
    const derivedHover = {
      ...deriveStateItem(mainDraft, 'hover', '7d4e2f10-3b6c-4a8d-9e1f-2a3b4c5d6e7f'),
      styleRequest: '글자색 흰색',
    };
    await act(async () => {
      getStore().dispatch({ type: 'draft/add', item: derivedHover });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    sentFeatures.length = 0;

    await act(async () => {
      editPanelSend(container).click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(postedBatches).toEqual([[mainDraft.changeId, derivedHover.changeId]]);
    expect(container.textContent).toContain('2건을 전송했습니다.');
    // D-09: EditPanel closes after send.
    expect(container.querySelector('section[aria-label="편집 패널"]')).toBeNull();
    // Unsent draft stays in draft status and its preview is not rekeyed or removed.
    const remaining = getStore().state.items.find((item) => item.changeId === otherDraft.changeId);
    expect(remaining?.status).toBe('draft');
    const rekeyedFromIds = sentFeatures
      .filter((message) => message.type === FEATURE_MESSAGE_TYPES.PREVIEW_REKEY)
      .map((message) => (message.payload as { fromId: string }).fromId);
    expect(rekeyedFromIds).toEqual([mainDraft.changeId, derivedHover.changeId]);
    expect(
      sentFeatures.filter((message) => message.type === FEATURE_MESSAGE_TYPES.PREVIEW_REMOVE_ITEM),
    ).toEqual([]);
  });

  it('sends only that single row from BatchQueue, closes EditPanel, and preserves unsent text preview when sending unrelated drafts (AC-5·AC-7·E-5)', async () => {
    const { container, postedBatches, sentFeatures, getStore, pickAndEdit } =
      await setupSelective();

    const firstDraft = await pickAndEdit('pick-1', '.slot-1', '배경색 파랑');
    const derivedOfFirst = {
      ...deriveStateItem(firstDraft, 'hover', '1a2b3c4d-5e6f-4a8b-9c0d-1e2f3a4b5c6d'),
      styleRequest: '글자색 노랑',
    };
    await act(async () => {
      getStore().dispatch({ type: 'draft/add', item: derivedOfFirst });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const openDraft = await pickAndEdit('pick-2', '.slot-2', '배경색 초록');
    sentFeatures.length = 0;

    // Click single-send on firstDraft row in BatchQueue (NOT EditPanel).
    const firstRowSingleSend = container.querySelector(
      `[data-change-id="${firstDraft.changeId}"] [data-action="send-single"]`,
    ) as HTMLButtonElement;
    await act(async () => {
      firstRowSingleSend.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    // Only firstDraft is sent — NOT its derived draft and NOT openDraft.
    expect(postedBatches).toEqual([[firstDraft.changeId]]);
    expect(container.textContent).toContain('1건을 전송했습니다.');
    // Unsent drafts remain draft and their previews are untouched.
    expect(
      getStore().state.items.find((item) => item.changeId === derivedOfFirst.changeId)?.status,
    ).toBe('draft');
    expect(
      getStore().state.items.find((item) => item.changeId === openDraft.changeId)?.status,
    ).toBe('draft');
    expect(
      sentFeatures
        .filter((message) => message.type === FEATURE_MESSAGE_TYPES.PREVIEW_REKEY)
        .map((message) => (message.payload as { fromId: string }).fromId),
    ).toEqual([firstDraft.changeId]);
    // D-09: EditPanel closes after send.
    expect(container.querySelector('section[aria-label="편집 패널"]')).toBeNull();

    // E-5: With EditPanel closed, sending an unrelated style draft does NOT revert an active text preview.
    const previewEl = document.createElement('button');
    previewEl.textContent = '원래 글자';
    document.body.append(previewEl);
    expect(applyTextPreview(document, { element: previewEl, after: '미리보기 글자' }).ok).toBe(
      true,
    );
    const openRowSingleSend = container.querySelector(
      `[data-change-id="${openDraft.changeId}"] [data-action="send-single"]`,
    ) as HTMLButtonElement;
    await act(async () => {
      openRowSingleSend.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(previewEl.textContent).toBe('미리보기 글자');
  });

  it('sends only checked drafts from BatchQueue header and reverts text preview when the previewed draft is sent (AC-4·AC-7)', async () => {
    const { container, postedBatches, getStore, pickAndEdit } = await setupSelective();

    const draftA = await pickAndEdit('pick-a', '.slot-a', '배경색 파랑');
    const draftB = await pickAndEdit('pick-b', '.slot-b', '배경색 빨강');

    // Apply text preview for the currently open draftB.
    const previewEl = document.createElement('span');
    previewEl.textContent = '기존 문구';
    document.body.append(previewEl);
    expect(applyTextPreview(document, { element: previewEl, after: '바뀐 문구' }).ok).toBe(true);
    expect(previewEl.textContent).toBe('바뀐 문구');

    // Uncheck draftA so only draftB is selected.
    const draftACheckbox = container.querySelector(
      `[data-change-id="${draftA.changeId}"] [data-action="select-draft"]`,
    ) as HTMLInputElement;
    await act(async () => {
      draftACheckbox.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const headerSend = container.querySelector(
      '[data-action="send-selected"]',
    ) as HTMLButtonElement;
    expect(headerSend.textContent).toBe('선택한 1건 전송');

    await act(async () => {
      headerSend.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(postedBatches).toEqual([[draftB.changeId]]);
    expect(getStore().state.items.find((item) => item.changeId === draftA.changeId)?.status).toBe(
      'draft',
    );
    // Text preview belonged to sent draftB, so it IS reverted.
    expect(previewEl.textContent).toBe('기존 문구');
    expect(container.querySelector('section[aria-label="편집 패널"]')).toBeNull();
  });
});
