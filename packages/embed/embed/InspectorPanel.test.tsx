import { act } from 'react';
import type { ReactTarget, StyleContext } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { cleanupDom, render, type RenderResult } from '../lib/testing/render';
import type { EmbedDaemonClient } from './auth-client';
import { EmbedAuthMode, type InspectorEmbedConfig } from './config';
import { createEmbedRuntime, type EmbedRuntime } from './direct-runtime';
import { EMBED_DAEMON_UNREACHABLE_LOG } from './constants';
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
  ).find((candidate) => candidate.textContent === 'Pending 일괄 전송');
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
    expect(mounted?.container.textContent).toContain('해제할 바인딩이 없습니다.');
    expect(batch.getProjectRoots).toHaveBeenCalledTimes(1);
    expect(
      mounted?.container.querySelector(
        '[data-project-root-bindings] [data-project-root-binding="/repo"]',
      ),
    ).not.toBeNull();
  });
});
