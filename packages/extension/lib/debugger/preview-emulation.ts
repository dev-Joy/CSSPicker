import type { ColorScheme } from '@csspicker/shared';
import type { DebuggerAttachmentManager } from './attachment-manager';
import {
  FEATURE_MESSAGE_TYPES,
  type PreviewEmulationResult,
  type PreviewViewport,
} from '../messages/types';

// INT-20261210-222227 FR-02·FR-03·FR-07 — 미리보기 배경(Light/Dark)·뷰포트(Mobile 390) CDP 에뮬레이션.
// 상태는 탭별로 유지하고(같은 탭 네비게이션 지속), 명령은 탭별 FIFO 체인으로 직렬화한다(E-10).
// debugger attach 는 관리자와 공유하며, 모든 에뮬레이션이 해제될 때 preview-emulation 참조만 release 한다.
// 결과는 PREVIEW_EMULATION_RESULT 브로드캐스트로 1회 통지한다(실패 무시).

export type PreviewEmulationState = {
  readonly colorScheme: ColorScheme | null;
  readonly viewport: PreviewViewport;
};

export const DEFAULT_PREVIEW_EMULATION_STATE: PreviewEmulationState = {
  colorScheme: null,
  viewport: 'desktop',
};

export type PreviewEmulationDeps = {
  readonly attachments: DebuggerAttachmentManager;
  readonly broadcast: (message: unknown) => Promise<void> | void;
};

export type PreviewEmulationService = {
  apply(tabId: number, next: PreviewEmulationState): Promise<PreviewEmulationResult>;
  stateOf(tabId: number): PreviewEmulationState;
  onTabNavigated(tabId: number): Promise<void>;
  onTabRemoved(tabId: number): void;
  dispose(): void;
};

/** Q-05 확정 — 폭 390, 높이는 창 높이 유지, DPR 은 기기 기본값, mobile 레이아웃 강제. */
const MOBILE_390_DEVICE_METRICS = {
  width: 390,
  height: 0,
  deviceScaleFactor: 0,
  mobile: true,
} as const;

const mediaFeaturesOf = (
  colorScheme: ColorScheme | null,
): readonly { readonly name: string; readonly value: string }[] =>
  colorScheme === null ? [] : [{ name: 'prefers-color-scheme', value: colorScheme }];

const needsEmulation = (state: PreviewEmulationState): boolean =>
  state.colorScheme !== null || state.viewport !== 'desktop';

export const createPreviewEmulationService = (
  deps: PreviewEmulationDeps,
): PreviewEmulationService => {
  const { attachments } = deps;
  const states = new Map<number, PreviewEmulationState>();
  const chains = new Map<number, Promise<unknown>>();

  const broadcastResult = (result: PreviewEmulationResult): void => {
    try {
      void Promise.resolve(
        deps.broadcast({
          type: FEATURE_MESSAGE_TYPES.PREVIEW_EMULATION_RESULT,
          payload: result,
          tabId: result.tabId,
          frameId: 0,
        }),
      ).catch(() => undefined);
    } catch {
      // 브로드캐스트 실패는 상태 흐름을 막지 않는다.
    }
  };

  const sendEmulation = async (tabId: number, state: PreviewEmulationState): Promise<void> => {
    await attachments.sendCommand(tabId, 'Emulation.setEmulatedMedia', {
      features: mediaFeaturesOf(state.colorScheme),
    });
    if (state.viewport === 'desktop') {
      await attachments.sendCommand(tabId, 'Emulation.clearDeviceMetricsOverride');
      return;
    }
    await attachments.sendCommand(tabId, 'Emulation.setDeviceMetricsOverride', {
      ...MOBILE_390_DEVICE_METRICS,
    });
  };

  /** 명령 실패 시 이전 상태 복원 재전송(best-effort). 성공 여부를 돌려준다. */
  const restore = async (tabId: number, previous: PreviewEmulationState): Promise<boolean> => {
    try {
      await sendEmulation(tabId, previous);
      return true;
    } catch {
      return false;
    }
  };

  const runApply = async (
    tabId: number,
    next: PreviewEmulationState,
  ): Promise<PreviewEmulationResult> => {
    const previous = states.get(tabId) ?? DEFAULT_PREVIEW_EMULATION_STATE;

    if (!needsEmulation(next)) {
      if (attachments.holds(tabId, 'preview-emulation')) {
        try {
          await sendEmulation(tabId, DEFAULT_PREVIEW_EMULATION_STATE);
        } catch {
          // 해제 명령 실패는 detach·상태 초기화로 흡수한다.
        }
        await attachments.release(tabId, 'preview-emulation');
      }
      states.delete(tabId);
      return { tabId, ...DEFAULT_PREVIEW_EMULATION_STATE };
    }

    const acquired = await attachments.acquire(tabId, 'preview-emulation');
    if (!acquired.ok) {
      return { tabId, ...previous, error: acquired.reason };
    }

    try {
      await sendEmulation(tabId, next);
    } catch {
      const restored = await restore(tabId, previous);
      if (!restored) {
        await attachments.release(tabId, 'preview-emulation');
        states.delete(tabId);
        return { tabId, ...DEFAULT_PREVIEW_EMULATION_STATE, error: 'command-failed' };
      }
      return { tabId, ...previous, error: 'command-failed' };
    }

    states.set(tabId, next);
    return { tabId, ...next };
  };

  /** 탭별 FIFO 체인 — 빠른 연타 시 마지막 요청 상태로 수렴한다(E-10). */
  const enqueue = <T>(tabId: number, task: () => Promise<T>): Promise<T> => {
    const previous = chains.get(tabId) ?? Promise.resolve();
    const run = previous.then(task, task);
    chains.set(
      tabId,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  };

  const unsubscribe = attachments.subscribe('preview-emulation', (tabId) => {
    const had = states.delete(tabId);
    if (had) {
      broadcastResult({ tabId, ...DEFAULT_PREVIEW_EMULATION_STATE, error: 'detached' });
    }
  });

  return {
    apply(tabId, next) {
      return enqueue(tabId, async () => {
        const result = await runApply(tabId, next);
        broadcastResult(result);
        return result;
      });
    },

    stateOf(tabId) {
      return states.get(tabId) ?? DEFAULT_PREVIEW_EMULATION_STATE;
    },

    async onTabNavigated(tabId) {
      const state = states.get(tabId);
      if (
        state === undefined ||
        !needsEmulation(state) ||
        !attachments.holds(tabId, 'preview-emulation')
      ) {
        return;
      }
      try {
        await sendEmulation(tabId, state);
      } catch {
        // CDP 상태가 네비게이션 후 유지되지 않으면 재적용 실패로 상태를 해제한다(detach 금지).
        states.delete(tabId);
        broadcastResult({ tabId, ...DEFAULT_PREVIEW_EMULATION_STATE, error: 'command-failed' });
      }
    },

    onTabRemoved(tabId) {
      states.delete(tabId);
      chains.delete(tabId);
      void attachments.release(tabId, 'preview-emulation');
    },

    dispose() {
      unsubscribe();
      states.clear();
      chains.clear();
    },
  };
};
