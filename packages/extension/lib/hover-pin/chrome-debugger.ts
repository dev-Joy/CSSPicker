// FR-09·E-05·NFR-05 — chrome.debugger 기반 `:hover` 고정(고급 옵션).
// 필수 `debugger` 권한은 설치 시 부여되므로 런타임 권한 요청 코드를 두지 않는다(AC-06).
// attach 실패·CDP 충돌·노드 미탐지 시 예외를 삼키고 안전 detach 후 폴백 사유만 돌려준다.

export const DEBUGGER_PROTOCOL_VERSION = '1.3' as const;

export type HoverPinFallbackReason =
  | 'attach-failed'
  | 'cdp-conflict'
  | 'selector-not-found'
  | 'debugger-detached'
  | 'unavailable';

export type HoverPinAttachResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: HoverPinFallbackReason };

export type DebuggerTarget = { readonly tabId: number };

export type DebuggerOnDetach = {
  addListener(listener: (source: { readonly tabId?: number }, reason: string) => void): void;
  removeListener(listener: (source: { readonly tabId?: number }, reason: string) => void): void;
};

export type DebuggerLike = {
  attach(target: DebuggerTarget, requiredVersion: string): Promise<void>;
  detach(target: DebuggerTarget): Promise<void>;
  sendCommand(target: DebuggerTarget, method: string, params?: unknown): Promise<unknown>;
  readonly onDetach?: DebuggerOnDetach;
};

export type ForceHoverSessionOptions = {
  readonly debugger: DebuggerLike;
  /** 외부(Chrome·사용자) detach 시 폴백 신호. 직접 release 한 경우는 호출하지 않는다. */
  readonly onDetach?: (tabId: number, reason: string) => void;
};

export type ForceHoverSession = {
  attach(tabId: number, selector: string): Promise<HoverPinAttachResult>;
  release(tabId: number): Promise<void>;
  releaseAll(): Promise<void>;
  /** 활성 세션이 있는 탭 목록(테스트·정리용). */
  activeTabIds(): number[];
  dispose(): void;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const nodeIdOfDocument = (result: unknown): number | null => {
  if (!isRecord(result) || !isRecord(result['root'])) {
    return null;
  }
  const nodeId = result['root']['nodeId'];
  return typeof nodeId === 'number' && Number.isInteger(nodeId) ? nodeId : null;
};

const firstNodeIdOf = (result: unknown): number | null => {
  if (!isRecord(result) || !Array.isArray(result['nodeIds'])) {
    return null;
  }
  const nodeId = result['nodeIds'][0];
  return typeof nodeId === 'number' && Number.isInteger(nodeId) ? nodeId : null;
};

const messageOf = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message.toLowerCase();
  }
  return typeof error === 'string' ? error.toLowerCase() : '';
};

/** DevTools·다른 디버거·Playwright CDP 점유는 충돌로 분류해 폴백 안내를 구분한다(E-05). */
const reasonOfAttachError = (error: unknown): HoverPinFallbackReason => {
  const message = messageOf(error);
  if (
    message.includes('already attached') ||
    message.includes('another debugger') ||
    message.includes('devtools') ||
    message.includes('debugger is already')
  ) {
    return 'cdp-conflict';
  }
  return 'attach-failed';
};

const swallowAsync = async (task: () => Promise<unknown>): Promise<void> => {
  try {
    await task();
  } catch {
    // detach 실패는 폴백 흐름을 막지 않는다.
  }
};

export const createForceHoverSession = (options: ForceHoverSessionOptions): ForceHoverSession => {
  const { debugger: debuggerApi } = options;
  const sessions = new Map<number, { readonly nodeId: number }>();
  const expectedDetaches = new Set<number>();

  const detachSafely = async (tabId: number): Promise<void> => {
    expectedDetaches.add(tabId);
    await swallowAsync(() => debuggerApi.detach({ tabId }));
    expectedDetaches.delete(tabId);
  };

  const listener = (source: { readonly tabId?: number }, reason: string): void => {
    const tabId = source.tabId;
    if (tabId === undefined) {
      return;
    }
    const expected = expectedDetaches.delete(tabId);
    const had = sessions.delete(tabId);
    if (!expected && had) {
      options.onDetach?.(tabId, reason);
    }
  };
  debuggerApi.onDetach?.addListener(listener);

  const releaseOne = async (tabId: number): Promise<void> => {
    const session = sessions.get(tabId);
    sessions.delete(tabId);
    if (session !== undefined) {
      try {
        await debuggerApi.sendCommand({ tabId }, 'CSS.forcePseudoState', {
          nodeId: session.nodeId,
          forcedPseudoClasses: [],
        });
      } catch {
        // 강제 상태 해제 실패는 detach 로 정리한다.
      }
    }
    await detachSafely(tabId);
  };

  return {
    async attach(tabId, selector) {
      try {
        await debuggerApi.attach({ tabId }, DEBUGGER_PROTOCOL_VERSION);
      } catch (error) {
        // attach 가 실패해도 이전 세션 잔여(DevTools 충돌 등)를 남기지 않도록 detach 를 시도한다.
        await detachSafely(tabId);
        return { ok: false, reason: reasonOfAttachError(error) };
      }

      let nodeId: number | null = null;
      try {
        // forcePseudoState 전에 DOM/CSS 도메인을 활성화한다(실패는 무시).
        await swallowAsync(() => debuggerApi.sendCommand({ tabId }, 'DOM.enable'));
        await swallowAsync(() => debuggerApi.sendCommand({ tabId }, 'CSS.enable'));
        const documentResult = await debuggerApi.sendCommand({ tabId }, 'DOM.getDocument', {
          depth: -1,
        });
        const rootId = nodeIdOfDocument(documentResult);
        if (rootId === null) {
          await detachSafely(tabId);
          return { ok: false, reason: 'attach-failed' };
        }
        const queryResult = await debuggerApi.sendCommand({ tabId }, 'DOM.querySelectorAll', {
          nodeId: rootId,
          selector,
        });
        nodeId = firstNodeIdOf(queryResult);
      } catch {
        await detachSafely(tabId);
        return { ok: false, reason: 'attach-failed' };
      }

      if (nodeId === null) {
        await detachSafely(tabId);
        return { ok: false, reason: 'selector-not-found' };
      }

      try {
        await debuggerApi.sendCommand({ tabId }, 'CSS.forcePseudoState', {
          nodeId,
          forcedPseudoClasses: ['hover'],
        });
      } catch {
        await detachSafely(tabId);
        return { ok: false, reason: 'attach-failed' };
      }

      sessions.set(tabId, { nodeId });
      return { ok: true };
    },

    async release(tabId) {
      await releaseOne(tabId);
    },

    async releaseAll() {
      for (const tabId of Array.from(sessions.keys())) {
        await releaseOne(tabId);
      }
    },

    activeTabIds() {
      return Array.from(sessions.keys());
    },

    dispose() {
      debuggerApi.onDetach?.removeListener(listener);
      sessions.clear();
    },
  };
};
