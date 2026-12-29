import { act } from 'react';
import type {
  CssVariableEntry,
  PendingChangeDraftInput,
  PseudoState,
  ReactTarget,
  StylePreviewPatch,
} from '@csspicker/shared';
import { vi } from 'vitest';
import { RUNTIME_MESSAGE_TYPES } from '../../lib/constants';
import { EditStoreProvider } from '../../lib/edit-store/provider';
import type { EditItem } from '../../lib/edit-store/types';
import { useEditStore } from '../../lib/edit-store/use-edit-store';
import { FEATURE_MESSAGE_TYPES } from '../../lib/messages/types';
import { PREVIEW_STYLE_SELECTOR } from '../../lib/preview/engine';
import { testReactTarget, testStyleContext } from '../../lib/testing/edit-item';
import { cleanupDom, render, type RenderResult } from '../../lib/testing/render';
import { UI_TERMS } from '../../lib/ui-terms';
import type { EmbedDaemonClient } from '../auth-client';
import { EmbedAuthMode } from '../config';
import { InspectorPanel } from '../InspectorPanel';
import { createEmbedSession, type EmbedSession } from '../session';

// INT-20261225-011034 — 패널을 실제 모듈로 띄우는 테스트 도구.

export const changesOf = (item: EditItem | undefined): Record<string, string> =>
  Object.fromEntries((item?.changes ?? []).map(({ property, after }) => [property, after]));

let mounted: RenderResult | null = null;
let session: EmbedSession | null = null;

/** 각 테스트 뒤에 부른다. */
export const cleanupPanel = (): void => {
  mounted?.unmount();
  mounted = null;
  session?.destroy();
  session = null;
  cleanupDom();
  document.head.replaceChildren();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
};

export const settle = (action: () => void): Promise<void> =>
  act(async () => {
    action();
  });

const targetOf = (slotSelector: string): ReactTarget => ({ ...testReactTarget, slotSelector });

export const setup = async ({
  withParent = true,
  instanceCount = null,
  aiPatches = [{ target: 'self', declarations: [{ property: 'opacity', value: '0.5' }] }],
  collectsUnparsed = false,
  cssVariables = [],
}: {
  readonly withParent?: boolean;
  readonly instanceCount?: number | null;
  readonly aiPatches?: readonly StylePreviewPatch[];
  /** 데몬에 연결되고 실패한 문장 모으기를 켠 것으로 한다. */
  readonly collectsUnparsed?: boolean;
  /** 선택한 요소에서 모은 변수. 값은 두 버튼에 직접 둔다. */
  readonly cssVariables?: readonly CssVariableEntry[];
} = {}) => {
  const page = document.createElement('main');
  const box = document.createElement('section');
  box.setAttribute('data-cp-mount', 'i-box');
  for (const [name, label] of [
    ['i-one', '가'],
    ['i-two', '나'],
  ] as const) {
    const button = document.createElement('button');
    button.setAttribute('data-cp-mount', name);
    button.textContent = label;
    for (const { name: variable, value } of cssVariables) {
      button.style.setProperty(variable, value);
    }
    box.append(button);
  }
  page.append(box);
  document.body.append(page);
  const requests: string[] = [];
  const unparsed: string[][] = [];
  let socket: { onopen: (() => void) | null } | undefined;
  if (collectsUnparsed) {
    vi.stubGlobal(
      'WebSocket',
      class {
        onopen = null;
        onmessage = null;
        onclose = null;
        close = (): void => undefined;
        constructor() {
          socket = this;
        }
      },
    );
  }
  const generated: unknown[] = [];
  let held: Promise<void> | undefined;
  const sent: PendingChangeDraftInput[] = [];
  const client: EmbedDaemonClient = {
    handleDaemonRequest: async (message) => {
      requests.push(String(message['path']));
      if (message['path'] === '/style-previews/generate') {
        generated.push(message['body']);
      }
      if (message['path'] === '/style-previews/unparsed') {
        if (message['method'] === 'POST') {
          const { entries } = message['body'] as { entries: { text: string }[] };
          unparsed.push(entries.map(({ text }) => text));
        }
        return { kind: 'ok', status: 200, data: { enabled: collectsUnparsed, entries: [] } };
      }
      if (message['method'] === 'DELETE') {
        return { kind: 'ok', status: 200, data: { deleted: true } };
      }
      if (message['path'] === '/changes' && message['method'] === 'POST') {
        const { items: posted } = message['body'] as { items: PendingChangeDraftInput[] };
        const changes = posted.map((item) => ({
          ...item,
          id: `server-${item.clientChangeId}`,
          createdAt: '2026-12-27T00:00:00.000Z',
          status: 'pending',
        }));
        sent.push(...posted);
        return { kind: 'ok', status: 201, data: { changes } };
      }
      if (message['path'] === '/style-previews/generate') {
        await held;
      }
      return {
        kind: 'ok',
        status: 200,
        data:
          message['path'] === '/style-previews/config'
            ? { configured: true, provider: 'anthropic', model: 'm' }
            : {
                patches: aiPatches,
                droppedCount: 0,
              },
      };
    },
    requestJson: () => new Promise(() => undefined),
    wsConnectInfo: () =>
      collectsUnparsed
        ? Promise.resolve({ url: 'ws://localhost:5173/ws', protocols: [] })
        : new Promise(() => undefined),
    refreshBootstrapToken: async () => true,
  };
  session = createEmbedSession({ win: window, doc: document, client });
  const { runtime } = session;
  let items: readonly EditItem[] = [];
  let store: ReturnType<typeof useEditStore> | null = null;
  const Probe = () => {
    store = useEditStore();
    items = store.state.items;
    return null;
  };
  const view = render(
    <EditStoreProvider runtime={runtime}>
      <Probe />
      <InspectorPanel
        config={{
          authMode: EmbedAuthMode.PROXY,
          apiBase: '/api',
          wsUrl: 'ws://localhost:5173/ws',
          defaultDock: 'floating',
        }}
        runtime={runtime}
        client={client}
        pageUrl="http://localhost:5173/"
      />
    </EditStoreProvider>,
  );
  mounted = view;
  if (collectsUnparsed) {
    await settle(() => undefined);
    await settle(() => socket?.onopen?.());
  }
  const { container } = view;
  let picks = 0;
  const pick = async (name: string): Promise<void> => {
    picks += 1;
    const pickId = `pick-${picks}`;
    await settle(() =>
      runtime.emitToPanel({
        type: RUNTIME_MESSAGE_TYPES.PICK_RESULT,
        payload: {
          requestId: pickId,
          ok: true,
          reactTarget: targetOf(name),
          styleContext: testStyleContext,
          warnings: [],
        },
      }),
    );
    await settle(() =>
      runtime.emitToPanel({
        type: FEATURE_MESSAGE_TYPES.EDIT_CONTEXT_RESULT,
        payload: {
          pickId,
          viewportWidth: 1280,
          colorScheme: 'light',
          rootFontSizePx: 16,
          cssVariables,
          instanceCount,
          instanceCountTruncated: false,
          authored: [{ property: 'background-color', before: 'white', beforeComputed: 'white' }],
          computed: [],
          ...(withParent
            ? { parent: { reactTarget: targetOf('box'), authored: [], computed: [] } }
            : {}),
          portalBoundaryIndexes: [],
          targetKeySet: [`i-${name}`],
        },
      }),
    );
  };
  await pick('one');
  const one = page.querySelector('[data-cp-mount="i-one"]') as HTMLElement;
  const find = (name: string): HTMLButtonElement | undefined =>
    Array.from(container.querySelectorAll('button')).find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent)?.trim() === name,
    );
  const textarea = (): HTMLTextAreaElement =>
    container.querySelector('#edit-style-request') as HTMLTextAreaElement;
  const click = (name: string): Promise<void> => settle(() => find(name)?.click());
  const type = (value: string): Promise<void> =>
    settle(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(
        textarea(),
        value,
      );
      textarea().dispatchEvent(new Event('input', { bubbles: true }));
    });
  return {
    /** AI 응답을 붙잡는다. 돌려준 함수를 부르면 놓아준다. */
    holdAi: (): (() => Promise<void>) => {
      let release = (): void => undefined;
      held = new Promise((resolve) => {
        release = resolve;
      });
      return async () => {
        await settle(release);
        held = undefined;
      };
    },
    /** 고급 옵션에서 이 항목의 상태를 고른 것으로 한다. */
    setState: (pseudoState: PseudoState): Promise<void> =>
      settle(() =>
        (store as unknown as ReturnType<typeof useEditStore>).updateDraft(
          items[0]?.changeId ?? '',
          { pseudoState },
        ),
      ),
    page,
    runtime,
    one,
    pick,
    click,
    type,
    textarea,
    generated,
    sent,
    requests,
    /** 실패한 문장 목록에 저장하라고 보낸 구절. */
    unparsed,
    find,
    gapText: () =>
      container.querySelector<HTMLInputElement>('[aria-label="요소 사이 간격"]')?.value,
    setGap: async (value: string): Promise<void> => {
      const input = container.querySelector('[aria-label="요소 사이 간격"]') as HTMLInputElement;
      await settle(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
          input,
          value,
        );
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    },
    chooseScope: (scope: string): Promise<void> =>
      settle(() =>
        container.querySelector<HTMLInputElement>(`[data-scope-option="${scope}"] input`)?.click(),
      ),
    preview: async (value: string): Promise<void> => {
      await type(value);
      await click('미리보기 적용');
    },
    confirm: async (value: string): Promise<void> => {
      await type(value);
      await click('미리보기 적용');
      await click('확정');
    },
    /** 다른 요소를 골라 색 묶음을 가져온 것으로 한다. */
    copyStyle: async (color: Readonly<Record<string, string>>): Promise<void> => {
      await settle(() =>
        container.querySelector<HTMLElement>('[data-style-reference] button')?.click(),
      );
      await settle(() =>
        runtime.emitToPanel({
          type: FEATURE_MESSAGE_TYPES.STYLE_REFERENCE_RESULT,
          payload: {
            ok: true,
            changeId: items[0]?.changeId,
            groups: { color },
            reference: { location: null, classTokens: [], tokens: [], previewed: false },
            differentKind: false,
          },
        }),
      );
    },
    /** 편집 패널이 아니라 대기열의 전송 버튼. */
    sendAll: () =>
      settle(() =>
        Array.from(
          container.querySelectorAll<HTMLButtonElement>('[aria-label="변경 대기열"] button'),
        )
          .find((button) => button.textContent === UI_TERMS.sendAll)
          ?.click(),
      ),
    byState: () =>
      Object.fromEntries(
        items.map((item) => [item.styleContext.pseudoState ?? 'default', changesOf(item)]),
      ),
    instanceCheck: () =>
      container
        .querySelector('[data-instance-badge]')
        ?.parentElement?.querySelector<HTMLInputElement>('input') ?? null,
    status: () => container.querySelector('[data-style-request-preview-status]')?.textContent ?? '',
    text: () => container.textContent ?? '',
    /** 확정 전 상태 규칙만 모은다. */
    stateRules: () =>
      (document.querySelector(PREVIEW_STYLE_SELECTOR)?.textContent ?? '')
        .split('}')
        .filter((rule) => rule.includes('__state__:')),
    items: () => items,
    store: () => store as unknown as ReturnType<typeof useEditStore>,
  };
};
