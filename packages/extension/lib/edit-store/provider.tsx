import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import type { ChromeTabsApi } from '../chrome/api';
import type { SyncResolved } from '../daemon-client/resync';
import { swallow, type RuntimeSend } from '../messages/runtime';
import { createDaemonAdapter } from './daemon-adapter';
import { createEditEffects, type EditEffects } from './effects';
import { editReducer } from './reducer';
import { selectVisibleItems } from './selectors';
import { EditStoreContext, type EditStore } from './store-context';
import { INITIAL_EDIT_STATE, type EditAction, type EditItem } from './types';
import type { BatchDeps } from './batch';

// spec §6.2 — 편집 스토어 Provider. useReducer(editReducer) + dispatchWithEffects 로
// 상태 변경과 프리뷰·전송 부수효과를 같은 경로에 묶고, 데몬 WS·탭 수명주기 콜백을 노출한다.
// 컴포넌트 파일 규칙(react/only-export-components)에 따라 컴포넌트 외 값은 export 하지 않는다.

type ProviderTabs = Pick<ChromeTabsApi, 'onActivated' | 'onRemoved'>;

type BrowserBridge = {
  readonly runtime?: RuntimeSend;
  readonly tabs?: ProviderTabs;
};

const browserBridge = (): BrowserBridge | undefined =>
  (globalThis as { readonly browser?: BrowserBridge }).browser;

const createBrowserRuntime = (): RuntimeSend => ({
  sendMessage: (message) => {
    const bridge = browserBridge();
    if (bridge?.runtime === undefined) {
      return Promise.resolve(undefined);
    }
    return bridge.runtime.sendMessage(message);
  },
});

const newChangeId = (): string => {
  const source = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  return `draft-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
};

const resendOf = (item: EditItem): EditItem => ({
  changeId: newChangeId(),
  tabId: item.tabId,
  frameId: item.frameId,
  origin: item.origin,
  pageUrl: item.pageUrl,
  status: 'draft',
  reactTarget: item.reactTarget,
  styleContext: item.styleContext,
  baseline: item.baseline,
  edits: item.edits,
  units: item.units,
  changes: item.changes,
  ...(item.rawCss === undefined ? {} : { rawCss: item.rawCss }),
  ...(item.note === undefined ? {} : { note: item.note }),
  instanceCount: item.instanceCount,
  ...(item.instanceCountTruncated === undefined
    ? {}
    : { instanceCountTruncated: item.instanceCountTruncated }),
  ...(item.rootFontSizePx === undefined ? {} : { rootFontSizePx: item.rootFontSizePx }),
  instanceConfirmed: item.instanceCount === null || item.instanceCount < 2,
  previewEnabled: true,
  previewTargets: item.previewTargets,
  ...(item.definitionLocationText === undefined
    ? {}
    : { definitionLocationText: item.definitionLocationText }),
  ...(item.warnings === undefined ? {} : { warnings: item.warnings }),
});

export type EditStoreProviderProps = {
  readonly children: ReactNode;
  readonly runtime?: RuntimeSend;
  readonly batch?: BatchDeps;
  readonly tabs?: ProviderTabs;
};

export function EditStoreProvider({ children, runtime, batch, tabs }: EditStoreProviderProps) {
  const [state, reactDispatch] = useReducer(editReducer, INITIAL_EDIT_STATE);
  const stateRef = useRef(state);

  const applyAction = useCallback((action: EditAction) => {
    stateRef.current = editReducer(stateRef.current, action);
    reactDispatch(action);
  }, []);

  const resolvedRuntime = useMemo(() => runtime ?? createBrowserRuntime(), [runtime]);
  const resolvedBatch = useMemo(
    () => batch ?? createDaemonAdapter(resolvedRuntime),
    [batch, resolvedRuntime],
  );

  const sendFeature = useCallback(
    (type: string, payload: unknown) => {
      const message: Record<string, unknown> = { type, payload };
      if (typeof payload === 'object' && payload !== null) {
        const tabId = (payload as { readonly tabId?: unknown }).tabId;
        if (typeof tabId === 'number') {
          message['tabId'] = tabId;
        }
      }
      try {
        swallow(Promise.resolve(resolvedRuntime.sendMessage(message)));
      } catch {
        // 확장 컨텍스트 종료 등 — 프리뷰 메시지 실패가 편집 상태를 막지 않는다.
      }
    },
    [resolvedRuntime],
  );

  const effectsRef = useRef<EditEffects | null>(null);

  useEffect(() => {
    effectsRef.current = createEditEffects({
      getState: () => stateRef.current,
      dispatch: applyAction,
      sendFeature,
      batch: resolvedBatch,
    });
  }, [applyAction, sendFeature, resolvedBatch]);

  const dispatch = useCallback(
    (action: EditAction) => {
      effectsRef.current?.handle(action);
      applyAction(action);
    },
    [applyAction],
  );

  const tabsApi = tabs ?? browserBridge()?.tabs;

  useEffect(() => {
    if (tabsApi === undefined) {
      return;
    }
    const onActivated = (info: { readonly tabId: number }): void => {
      dispatch({ type: 'tab/activated', tabId: info.tabId });
    };
    const onRemoved = (tabId: number): void => {
      dispatch({ type: 'tab/removed', tabId });
    };
    tabsApi.onActivated.addListener(onActivated);
    tabsApi.onRemoved.addListener(onRemoved);
    return () => {
      tabsApi.onActivated.removeListener?.(onActivated);
      tabsApi.onRemoved.removeListener?.(onRemoved);
    };
  }, [tabsApi, dispatch]);

  const setActiveTab = useCallback(
    (tabId: number | null) => {
      if (tabId !== null) {
        dispatch({ type: 'tab/activated', tabId });
      }
    },
    [dispatch],
  );

  const handleTabRemoved = useCallback(
    (tabId: number) => {
      dispatch({ type: 'tab/removed', tabId });
    },
    [dispatch],
  );

  const updateDraft = useCallback(
    (changeId: string, patch: Parameters<EditStore['updateDraft']>[1]) => {
      dispatch({ type: 'draft/update', changeId, patch });
    },
    [dispatch],
  );

  const togglePreview = useCallback(
    (changeId: string, enabled: boolean) => {
      dispatch({ type: 'item/togglePreview', changeId, enabled });
    },
    [dispatch],
  );

  const confirmInstance = useCallback(
    (changeId: string) => {
      dispatch({ type: 'item/confirmInstance', changeId });
    },
    [dispatch],
  );

  const removeItem = useCallback(
    (changeId: string) => {
      dispatch({ type: 'item/remove', changeId });
    },
    [dispatch],
  );

  const toggleAllTabs = useCallback(() => {
    dispatch({ type: 'view/toggleAllTabs' });
  }, [dispatch]);

  const resetTab = useCallback(
    (tabId?: number) => {
      const target = tabId ?? stateRef.current.activeTabId;
      if (target !== null) {
        dispatch({ type: 'draft/resetTab', tabId: target });
      }
    },
    [dispatch],
  );

  const resendUnknown = useCallback(
    (item: EditItem) => {
      dispatch({ type: 'draft/add', item: resendOf(item) });
    },
    [dispatch],
  );

  const onDaemonEvent = useCallback(
    (event: Parameters<EditStore['onDaemonEvent']>[0]) => {
      dispatch({ type: 'ws/event', event });
    },
    [dispatch],
  );

  const onSyncResolved = useCallback(
    (resolved: SyncResolved) => {
      dispatch({ type: 'sync/resolved', resolved });
    },
    [dispatch],
  );

  const getLocalUnresolvedIds = useCallback(
    (): readonly string[] =>
      stateRef.current.items
        .filter((item) => item.status === 'pending' || item.status === 'claimed')
        .map((item) => item.serverId)
        .filter((id): id is string => id !== undefined),
    [],
  );

  const value = useMemo<EditStore>(
    () => ({
      state,
      visibleItems: selectVisibleItems(state),
      dispatch,
      setActiveTab,
      handleTabRemoved,
      updateDraft,
      togglePreview,
      confirmInstance,
      removeItem,
      toggleAllTabs,
      resetTab,
      sendPending: (tabId) =>
        effectsRef.current?.sendPending(tabId) ?? Promise.resolve({ kind: 'network' }),
      undo: async (item) => {
        await effectsRef.current?.undo(item);
      },
      forceReleaseClaimed: async (item) => {
        await effectsRef.current?.forceReleaseClaimed(item);
      },
      resendUnknown,
      onDaemonEvent,
      onSyncResolved,
      getLocalUnresolvedIds,
    }),
    [
      state,
      dispatch,
      setActiveTab,
      handleTabRemoved,
      updateDraft,
      togglePreview,
      confirmInstance,
      removeItem,
      toggleAllTabs,
      resetTab,
      resendUnknown,
      onDaemonEvent,
      onSyncResolved,
      getLocalUnresolvedIds,
    ],
  );

  return <EditStoreContext.Provider value={value}>{children}</EditStoreContext.Provider>;
}
