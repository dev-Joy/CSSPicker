import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { normalizeOriginKey } from '@csspicker/shared';
import type { ChromeTabsApi } from '../chrome/api';
import type { SyncResolved } from '../daemon-client/resync';
import { swallow, type RuntimeSend } from '../messages/runtime';
import { createDaemonAdapter, type ProjectRootDeps } from './daemon-adapter';
import { createEditEffects, type EditEffects } from './effects';
import { editReducer } from './reducer';
import { selectVisibleItems } from './selectors';
import { EditStoreContext, type EditStore, type ProjectRootActionOutcome } from './store-context';
import { INITIAL_EDIT_STATE, type EditAction, type EditItem } from './types';
import type { BatchDeps } from './batch';
import { AUTH_FAILED_MESSAGE, CHECK_CONNECTION, RELOAD_LOSES_DRAFTS } from '../error-messages';
import { newChangeId } from '../ids/uuid';
import { UI_TERMS } from '../ui-terms';

// spec §6.2 — 편집 스토어 Provider. useReducer(editReducer) + dispatchWithEffects 로
// 상태 변경과 프리뷰·전송 부수효과를 같은 경로에 묶고, 데몬 WS·탭 수명주기 콜백을 노출한다.
// 컴포넌트 파일 규칙(react/only-export-components)에 따라 컴포넌트 외 값은 export 하지 않는다.

type ProviderTabs = Pick<ChromeTabsApi, 'onActivated' | 'onRemoved'>;

/**
 * B1 — 브라우저 API 는 SidePanel 엔트리(App)가 명시 주입한다.
 * 확장 호스트가 `browser` 를 auto-import 심볼로만 주입하고 전역 `browser` 는 채우지 않으므로,
 * Provider 가 전역을 직접 읽으면 실브라우저에서 모든 ② 메시지가 no-op 이 된다.
 * 미주입 시에는 안전하게 no-op 으로 동작한다.
 */
const NOOP_RUNTIME: RuntimeSend = { sendMessage: () => Promise.resolve(undefined) };

const resendOf = (item: EditItem): EditItem => ({
  changeId: newChangeId(),
  tabId: item.tabId,
  frameId: item.frameId,
  origin: item.origin,
  pageUrl: item.pageUrl,
  status: 'draft',
  reactTarget: item.reactTarget,
  ...(item.pickedPlace === undefined ? {} : { pickedPlace: item.pickedPlace }),
  ...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget }),
  ...(item.styleProps === undefined ? {} : { styleProps: item.styleProps }),
  styleContext: item.styleContext,
  baseline: item.baseline,
  ...(item.layoutBaseline === undefined ? {} : { layoutBaseline: item.layoutBaseline }),
  edits: item.edits,
  ...(item.layoutEdits === undefined ? {} : { layoutEdits: item.layoutEdits }),
  ...(item.placed === undefined ? {} : { placed: item.placed }),
  ...(item.tokenValues === undefined ? {} : { tokenValues: item.tokenValues }),
  units: item.units,
  changes: item.changes,
  ...(item.rawCss === undefined ? {} : { rawCss: item.rawCss }),
  ...(item.note === undefined ? {} : { note: item.note }),
  ...(item.styleRequest === undefined ? {} : { styleRequest: item.styleRequest }),
  ...(item.styleReference === undefined ? {} : { styleReference: item.styleReference }),
  ...(item.parentTarget === undefined ? {} : { parentTarget: item.parentTarget }),
  ...(item.parentChange === undefined ? {} : { parentChange: item.parentChange }),
  ...(item.structuredRequests === undefined ? {} : { structuredRequests: item.structuredRequests }),
  ...(item.structuredParent === undefined ? {} : { structuredParent: item.structuredParent }),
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
  ...(item.kind === undefined ? {} : { kind: item.kind }),
  ...(item.domMove === undefined ? {} : { domMove: item.domMove }),
});

const hasProjectRootDeps = (
  value: BatchDeps & Partial<ProjectRootDeps>,
): value is BatchDeps & ProjectRootDeps =>
  typeof value.getProjectRoots === 'function' &&
  typeof value.getProjectRootCandidates === 'function' &&
  typeof value.bindProjectRoot === 'function' &&
  typeof value.deleteProjectRoot === 'function';

const ROOT_PATH_REJECTED = `이 폴더로 고정할 수 없습니다. 실제로 있는 ${UI_TERMS.projectFolder}의 전체 경로를 입력하세요. 홈 폴더와 최상위 폴더는 쓸 수 없습니다.`;
const ROOT_ORIGIN_REJECTED =
  '이 페이지 주소에서는 폴더를 고정할 수 없습니다. localhost 또는 127.0.0.1 주소로 페이지를 열고 다시 시도하세요.';
const ROOT_REQUEST_REJECTED =
  '데몬이 요청을 받지 않았습니다. 입력한 경로를 확인한 뒤 다시 시도하세요. 자세한 원인은 브라우저 콘솔에 있습니다.';
const ROOT_NETWORK_FAILED = `로컬 서버(데몬)와 통신하지 못했습니다. ${CHECK_CONNECTION} 다시 시도하세요.`;
const ROOT_LIST_FAILED = `고정된 폴더 목록을 불러오지 못했습니다. ${CHECK_CONNECTION} 페이지를 새로고침하세요. ${RELOAD_LOSES_DRAFTS}`;

const rootOutcomeMessage = (outcome: {
  readonly kind: 'pairing-required' | 'invalid' | 'network';
  readonly issues?: readonly string[];
}): string => {
  switch (outcome.kind) {
    case 'pairing-required':
      return AUTH_FAILED_MESSAGE;
    case 'invalid': {
      const issues = outcome.issues ?? [];
      if (issues.some((issue) => issue.startsWith('projectRoot:'))) return ROOT_PATH_REJECTED;
      if (issues.some((issue) => issue.startsWith('origin:'))) return ROOT_ORIGIN_REJECTED;
      return ROOT_REQUEST_REJECTED;
    }
    default:
      return ROOT_NETWORK_FAILED;
  }
};

export type EditStoreProviderProps = {
  readonly children: ReactNode;
  readonly runtime?: RuntimeSend;
  readonly batch?: BatchDeps & Partial<ProjectRootDeps>;
  readonly tabs?: ProviderTabs;
};

export function EditStoreProvider({ children, runtime, batch, tabs }: EditStoreProviderProps) {
  const [state, reactDispatch] = useReducer(editReducer, INITIAL_EDIT_STATE);
  const stateRef = useRef(state);

  const resolvedRuntime = useMemo(() => runtime ?? NOOP_RUNTIME, [runtime]);
  const resolvedBatch = useMemo(
    () => batch ?? createDaemonAdapter(resolvedRuntime),
    [batch, resolvedRuntime],
  );
  const rootDeps = useMemo<ProjectRootDeps>(
    () =>
      batch !== undefined && hasProjectRootDeps(batch)
        ? batch
        : createDaemonAdapter(resolvedRuntime),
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

  const dispatch = useCallback((action: EditAction) => {
    // 리듀서를 한 번만 계산해 부수효과와 stateRef 가 같은 결과를 공유한다.
    const next = editReducer(stateRef.current, action);
    effectsRef.current?.handle(action, next);
    stateRef.current = next;
    reactDispatch(action);
  }, []);

  useEffect(() => {
    effectsRef.current = createEditEffects({
      getState: () => stateRef.current,
      // 부수효과도 동일 경로로 보내 send/success 재키잉이 sendPending 과 중복되지 않게 한다.
      dispatch,
      sendFeature,
      batch: resolvedBatch,
    });
  }, [dispatch, sendFeature, resolvedBatch]);

  const tabsApi = tabs;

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
      const current = stateRef.current;
      // FR-09.2 — 전송 중 dom_move 개별 삭제는 무시한다(DOM 원복과 전송 결과가 어긋나지 않게).
      if (
        current.sending &&
        current.items.some((item) => item.changeId === changeId && item.kind === 'dom_move')
      ) {
        return;
      }
      dispatch({ type: 'item/remove', changeId });
    },
    [dispatch],
  );

  const toggleAllTabs = useCallback(() => {
    dispatch({ type: 'view/toggleAllTabs' });
  }, [dispatch]);

  const resetTab = useCallback(
    (tabId?: number) => {
      // FR-09.2 — 전송 중에는 Reset 을 무시한다.
      if (stateRef.current.sending) {
        return;
      }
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

  const refreshProjectRoots = useCallback(async (): Promise<void> => {
    dispatch({ type: 'projectRoots/loadStart' });
    const outcome = await rootDeps.getProjectRoots();
    if (outcome.kind === 'ok') {
      dispatch({ type: 'projectRoots/loaded', bindings: outcome.bindings });
      return;
    }
    dispatch({
      type: 'projectRoots/loadFailed',
      message: outcome.kind === 'pairing-required' ? AUTH_FAILED_MESSAGE : ROOT_LIST_FAILED,
    });
  }, [dispatch, rootDeps]);

  const loadRootCandidates = useCallback(
    async (rawOrigin: string): Promise<void> => {
      const key = normalizeOriginKey(rawOrigin) ?? rawOrigin;
      dispatch({ type: 'projectRootCandidates/loadStart', origin: key });
      const outcome = await rootDeps.getProjectRootCandidates(key);
      if (outcome.kind === 'ok') {
        dispatch({
          type: 'projectRootCandidates/loaded',
          origin: key,
          resolution: outcome.resolution,
          candidates: outcome.candidates,
        });
        return;
      }
      dispatch({
        type: 'projectRootCandidates/loadFailed',
        origin: key,
        message: rootOutcomeMessage(outcome),
      });
    },
    [dispatch, rootDeps],
  );

  const bindRoot = useCallback(
    async (rawOrigin: string, projectRoot: string): Promise<ProjectRootActionOutcome> => {
      const key = normalizeOriginKey(rawOrigin) ?? rawOrigin;
      const outcome = await rootDeps.bindProjectRoot(key, projectRoot);
      if (outcome.kind !== 'ok') {
        return { kind: 'error', message: rootOutcomeMessage(outcome) };
      }
      await refreshProjectRoots();
      await loadRootCandidates(key);
      return { kind: 'ok' };
    },
    [rootDeps, refreshProjectRoots, loadRootCandidates],
  );

  const releaseRoot = useCallback(
    async (rawOrigin: string): Promise<ProjectRootActionOutcome> => {
      const key = normalizeOriginKey(rawOrigin) ?? rawOrigin;
      const outcome = await rootDeps.deleteProjectRoot(key);
      if (outcome.kind !== 'ok') {
        return { kind: 'error', message: rootOutcomeMessage(outcome) };
      }
      if (!outcome.deleted) {
        // E-07: deleted:false 는 성공으로 삼키지 않고 UI 오류 안내만 한다(상태 왜곡 금지).
        return {
          kind: 'error',
          message: `고정 해제할 폴더가 없습니다. 이미 해제되었을 수 있으니 페이지를 새로고침해 목록을 확인하세요. ${RELOAD_LOSES_DRAFTS}`,
        };
      }
      await refreshProjectRoots();
      await loadRootCandidates(key);
      return { kind: 'ok' };
    },
    [rootDeps, refreshProjectRoots, loadRootCandidates],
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
      refreshProjectRoots,
      loadRootCandidates,
      bindRoot,
      releaseRoot,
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
      refreshProjectRoots,
      loadRootCandidates,
      bindRoot,
      releaseRoot,
    ],
  );

  return <EditStoreContext.Provider value={value}>{children}</EditStoreContext.Provider>;
}
