import type { DebuggerAttachmentManager } from '../debugger/attachment-manager';
import { isRecord } from '../is-record';

// FR-09·E-05·NFR-05 — chrome.debugger 기반 `:hover` 고정(고급 옵션).
// 필수 `debugger` 권한은 설치 시 부여되므로 런타임 권한 요청 코드를 두지 않는다(AC-06).
// attach 수명주기는 탭별 공유 관리자(attachment-manager)가 소유한다 — 에뮬레이션과 같은 attach 를 공유한다.
// attach 실패·CDP 충돌·노드 미탐지 시 예외를 삼키고 안전 release 후 폴백 사유만 돌려준다.

export { DEBUGGER_PROTOCOL_VERSION } from '../debugger/chrome-api';
export type { DebuggerLike, DebuggerTarget, DebuggerOnDetach } from '../debugger/chrome-api';

export type HoverPinFallbackReason =
  | 'attach-failed'
  | 'cdp-conflict'
  | 'selector-not-found'
  | 'debugger-detached'
  | 'unavailable';

export type HoverPinAttachResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: HoverPinFallbackReason };

export type ForceHoverSessionOptions = {
  readonly attachments: DebuggerAttachmentManager;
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

const swallowAsync = async (task: () => Promise<unknown>): Promise<void> => {
  try {
    await task();
  } catch {
    // detach 실패는 폴백 흐름을 막지 않는다.
  }
};

export const createForceHoverSession = (options: ForceHoverSessionOptions): ForceHoverSession => {
  const { attachments } = options;
  const sessions = new Map<number, { readonly nodeId: number }>();

  const unsubscribe = attachments.subscribe('hover-pin', (tabId, reason) => {
    const had = sessions.delete(tabId);
    if (had) {
      options.onDetach?.(tabId, reason);
    }
  });

  const releaseOne = async (tabId: number): Promise<void> => {
    const session = sessions.get(tabId);
    sessions.delete(tabId);
    if (session !== undefined) {
      try {
        await attachments.sendCommand(tabId, 'CSS.forcePseudoState', {
          nodeId: session.nodeId,
          forcedPseudoClasses: [],
        });
      } catch {
        // 강제 상태 해제 실패는 release 로 정리한다.
      }
    }
    await attachments.release(tabId, 'hover-pin');
  };

  return {
    async attach(tabId, selector) {
      const acquired = await attachments.acquire(tabId, 'hover-pin');
      if (!acquired.ok) {
        return { ok: false, reason: acquired.reason };
      }

      let nodeId: number | null = null;
      try {
        // forcePseudoState 전에 DOM/CSS 도메인을 활성화한다(실패는 무시).
        await swallowAsync(() => attachments.sendCommand(tabId, 'DOM.enable'));
        await swallowAsync(() => attachments.sendCommand(tabId, 'CSS.enable'));
        const documentResult = await attachments.sendCommand(tabId, 'DOM.getDocument', {
          depth: -1,
        });
        const rootId = nodeIdOfDocument(documentResult);
        if (rootId === null) {
          await attachments.release(tabId, 'hover-pin');
          return { ok: false, reason: 'attach-failed' };
        }
        const queryResult = await attachments.sendCommand(tabId, 'DOM.querySelectorAll', {
          nodeId: rootId,
          selector,
        });
        nodeId = firstNodeIdOf(queryResult);
      } catch {
        await attachments.release(tabId, 'hover-pin');
        return { ok: false, reason: 'attach-failed' };
      }

      if (nodeId === null) {
        await attachments.release(tabId, 'hover-pin');
        return { ok: false, reason: 'selector-not-found' };
      }

      try {
        await attachments.sendCommand(tabId, 'CSS.forcePseudoState', {
          nodeId,
          forcedPseudoClasses: ['hover'],
        });
      } catch {
        await attachments.release(tabId, 'hover-pin');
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
      unsubscribe();
      sessions.clear();
    },
  };
};
