import {
  DEBUGGER_PROTOCOL_VERSION,
  reasonOfAttachError,
  type DebuggerAttachFailureReason,
  type DebuggerLike,
} from './chrome-api';

// INT-20261210-222227 FR-04 — 탭별 chrome.debugger attach 공유 소유자.
// hover-pin·preview-emulation 은 같은 attach 를 공유하고, 마지막 사용자가 release 할 때만 detach 한다.
// 외부 detach(디버깅 배너 취소·DevTools·탭 닫힘)는 단일 리스너가 수신해 보유 클라이언트별로 분배한다.
// 의도적 detach 는 expectedDetaches 로 억제해 클라이언트 콜백을 호출하지 않는다.

export type DebuggerClient = 'hover-pin' | 'preview-emulation';

export type DebuggerAttachmentResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: DebuggerAttachFailureReason };

export type DebuggerDetachListener = (tabId: number, reason: string) => void;

export type DebuggerAttachmentManagerOptions = { readonly debugger: DebuggerLike };

export type DebuggerAttachmentManager = {
  acquire(tabId: number, client: DebuggerClient): Promise<DebuggerAttachmentResult>;
  release(tabId: number, client: DebuggerClient): Promise<void>;
  holds(tabId: number, client: DebuggerClient): boolean;
  clientsOf(tabId: number): readonly DebuggerClient[];
  sendCommand(tabId: number, method: string, params?: unknown): Promise<unknown>;
  subscribe(client: DebuggerClient, listener: DebuggerDetachListener): () => void;
  dispose(): void;
};

export const createDebuggerAttachmentManager = (
  options: DebuggerAttachmentManagerOptions,
): DebuggerAttachmentManager => {
  const { debugger: debuggerApi } = options;
  const attached = new Map<number, Set<DebuggerClient>>();
  const pending = new Map<number, Promise<DebuggerAttachmentResult>>();
  const expectedDetaches = new Set<number>();
  const subscribers = new Map<DebuggerClient, Set<DebuggerDetachListener>>();

  const detachSafely = async (tabId: number): Promise<void> => {
    expectedDetaches.add(tabId);
    try {
      await debuggerApi.detach({ tabId });
    } catch {
      // detach 실패는 호출측 흐름을 막지 않는다.
    }
    expectedDetaches.delete(tabId);
  };

  const listener = (source: { readonly tabId?: number }, reason: string): void => {
    const tabId = source.tabId;
    if (tabId === undefined) {
      return;
    }
    if (expectedDetaches.delete(tabId)) {
      return;
    }
    const holders = attached.get(tabId);
    if (holders === undefined) {
      return;
    }
    attached.delete(tabId);
    pending.delete(tabId);
    for (const client of Array.from(holders)) {
      const listeners = subscribers.get(client);
      if (listeners === undefined) {
        continue;
      }
      for (const notify of listeners) {
        notify(tabId, reason);
      }
    }
  };
  debuggerApi.onDetach?.addListener(listener);

  const attachOnce = async (tabId: number): Promise<DebuggerAttachmentResult> => {
    try {
      await debuggerApi.attach({ tabId }, DEBUGGER_PROTOCOL_VERSION);
      attached.set(tabId, new Set());
      return { ok: true };
    } catch (error) {
      // attach 실패 시 이전 세션 잔여(DevTools 충돌 등)를 남기지 않도록 detach 를 1회 시도한다.
      await detachSafely(tabId);
      return { ok: false, reason: reasonOfAttachError(error) };
    }
  };

  const acquire = async (
    tabId: number,
    client: DebuggerClient,
  ): Promise<DebuggerAttachmentResult> => {
    const holders = attached.get(tabId);
    if (holders !== undefined) {
      holders.add(client);
      return { ok: true };
    }

    const inFlight = pending.get(tabId) ?? attachOnce(tabId);
    pending.set(tabId, inFlight);
    let result: DebuggerAttachmentResult;
    try {
      result = await inFlight;
    } finally {
      if (pending.get(tabId) === inFlight) {
        pending.delete(tabId);
      }
    }
    if (result.ok) {
      const current = attached.get(tabId) ?? new Set<DebuggerClient>();
      attached.set(tabId, current);
      current.add(client);
    }
    return result;
  };

  const release = async (tabId: number, client: DebuggerClient): Promise<void> => {
    const holders = attached.get(tabId);
    if (holders === undefined) {
      return;
    }
    holders.delete(client);
    if (holders.size > 0) {
      return;
    }
    attached.delete(tabId);
    await detachSafely(tabId);
  };

  return {
    acquire,
    release,
    holds(tabId, client) {
      return attached.get(tabId)?.has(client) ?? false;
    },
    clientsOf(tabId) {
      return Array.from(attached.get(tabId) ?? []);
    },
    sendCommand(tabId, method, params) {
      return debuggerApi.sendCommand({ tabId }, method, params);
    },
    subscribe(client, subscribeListener) {
      const listeners = subscribers.get(client) ?? new Set<DebuggerDetachListener>();
      subscribers.set(client, listeners);
      listeners.add(subscribeListener);
      return () => {
        const current = subscribers.get(client);
        if (current === undefined) {
          return;
        }
        current.delete(subscribeListener);
        if (current.size === 0) {
          subscribers.delete(client);
        }
      };
    },
    dispose() {
      debuggerApi.onDetach?.removeListener(listener);
      attached.clear();
      pending.clear();
      expectedDetaches.clear();
      subscribers.clear();
    },
  };
};
