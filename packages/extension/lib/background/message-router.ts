import { RUNTIME_MESSAGE_TYPES } from '../constants';
import { daemonFetch, type DaemonFetchResult, type FetchLike } from '../daemon-client/daemon-fetch';
import { loadPairing, type StorageLike } from '../daemon-client/pairing-store';

// FR-07 — Background Service Worker 라우팅(단발 HTTP·captureVisibleTab·tab:removed). 장수명 WS 없음(§6.4.1).
// chrome.* 접근은 entrypoints/background.ts 어댑터가 주입한다.

export type MessageSenderLike = {
  readonly tab?: { readonly id?: number; readonly windowId?: number };
  readonly frameId?: number;
};

export type TabSessionRegistry = {
  register(tabId: number, frameId: number, nonce: string): void;
  remove(tabId: number): boolean;
  has(tabId: number): boolean;
};

/** ① 소유 탭 상태(프레임별 세션 nonce). 탭 종료 시 정리한다. */
export const createTabSessionRegistry = (): TabSessionRegistry => {
  const sessions = new Map<number, Map<number, string>>();
  return {
    register(tabId, frameId, nonce) {
      const frames = sessions.get(tabId) ?? new Map<number, string>();
      frames.set(frameId, nonce);
      sessions.set(tabId, frames);
    },
    remove: (tabId) => sessions.delete(tabId),
    has: (tabId) => sessions.has(tabId),
  };
};

export type BackgroundDeps = {
  readonly storage: StorageLike;
  readonly fetchFn: FetchLike;
  readonly captureVisibleTab: (windowId: number | undefined) => Promise<string>;
  /** 확장 페이지(SidePanel 등)로 내부 이벤트 발행. */
  readonly broadcast: (message: unknown) => Promise<void>;
  readonly sessions: TabSessionRegistry;
};

export type CaptureResult =
  | { readonly kind: 'ok'; readonly dataUrl: string }
  | { readonly kind: 'error' };

const METHODS = ['GET', 'POST', 'PUT', 'DELETE'] as const;
type Method = (typeof METHODS)[number];

const isMethod = (value: unknown): value is Method =>
  typeof value === 'string' && (METHODS as readonly string[]).includes(value);

const handleDaemonRequest = async (
  record: Record<string, unknown>,
  deps: BackgroundDeps,
): Promise<DaemonFetchResult<unknown>> => {
  if (
    typeof record.path !== 'string' ||
    (record.method !== undefined && !isMethod(record.method))
  ) {
    return { kind: 'error', status: 0 };
  }
  const pairing = await loadPairing(deps.storage);
  return daemonFetch(
    record.path,
    {
      ...(record.method === undefined ? {} : { method: record.method }),
      ...(record.body === undefined ? {} : { body: record.body }),
    },
    { pairing, fetchFn: deps.fetchFn },
  );
};

const handleCapture = async (
  record: Record<string, unknown>,
  sender: MessageSenderLike,
  deps: BackgroundDeps,
): Promise<CaptureResult> => {
  const windowId = typeof record.windowId === 'number' ? record.windowId : sender.tab?.windowId;
  try {
    return { kind: 'ok', dataUrl: await deps.captureVisibleTab(windowId) };
  } catch {
    return { kind: 'error' };
  }
};

/** 처리 대상이 아니면 null(다른 리스너·SidePanel 이 처리). */
export const handleRuntimeMessage = (
  message: unknown,
  sender: MessageSenderLike,
  deps: BackgroundDeps,
): Promise<unknown> | null => {
  if (typeof message !== 'object' || message === null) {
    return null;
  }
  const record = message as Record<string, unknown>;
  switch (record.type) {
    case RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST:
      return handleDaemonRequest(record, deps);
    case RUNTIME_MESSAGE_TYPES.CAPTURE_VISIBLE_TAB:
      return handleCapture(record, sender, deps);
    case RUNTIME_MESSAGE_TYPES.BRIDGE_SESSION: {
      const tabId = sender.tab?.id;
      if (typeof tabId === 'number' && typeof record.nonce === 'string') {
        deps.sessions.register(tabId, sender.frameId ?? 0, record.nonce);
      }
      return Promise.resolve({ kind: 'ok' });
    }
    default:
      return null;
  }
};

/** chrome.tabs.onRemoved → 탭 세션 정리 + `tab:removed { tabId }` 발행(② 드래프트·debugger 정리 트리거). */
export const handleTabRemoved = async (tabId: number, deps: BackgroundDeps): Promise<void> => {
  deps.sessions.remove(tabId);
  try {
    await deps.broadcast({ type: RUNTIME_MESSAGE_TYPES.TAB_REMOVED, tabId });
  } catch {
    // 수신 측(SidePanel)이 없으면 무시한다.
  }
};
