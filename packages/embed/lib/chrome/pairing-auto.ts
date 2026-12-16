import { PAIR_CODE_TTL_MS } from '@csspicker/shared';
import type { TimerApi } from '../messages/runtime';

// E-23·AC-01 — `/pair?code=` 자동 수령 대기 상태. waiting →(60초)→ failed,
// 성공(PAIRING_UPDATED) 시 succeed(), 재시도·정리 시 reset()/dispose().
// 실패 상태에서만 SidePanel 이 복사 폴백을 노출한다. 토큰 원문은 다루지 않는다(NFR-05).

export type PairingAutoStatus = 'waiting' | 'success' | 'failed';

export type PairingAutoWatchOptions = {
  readonly timeoutMs?: number;
  readonly onStatus?: (status: PairingAutoStatus) => void;
  readonly timers?: TimerApi;
};

export type PairingAutoWatch = {
  start(): void;
  succeed(): void;
  reset(): void;
  dispose(): void;
  status(): PairingAutoStatus;
};

const defaultTimers: TimerApi = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export const createPairingAutoWatch = (options: PairingAutoWatchOptions = {}): PairingAutoWatch => {
  const timers = options.timers ?? defaultTimers;
  const timeoutMs = options.timeoutMs ?? PAIR_CODE_TTL_MS;
  let status: PairingAutoStatus = 'waiting';
  let handle: unknown = null;

  const cancel = (): void => {
    if (handle !== null) {
      timers.clearTimeout(handle);
      handle = null;
    }
  };

  const setStatus = (next: PairingAutoStatus): void => {
    if (status === next) {
      return;
    }
    status = next;
    options.onStatus?.(next);
  };

  return {
    start() {
      cancel();
      setStatus('waiting');
      handle = timers.setTimeout(() => {
        handle = null;
        setStatus('failed');
      }, timeoutMs);
    },
    succeed() {
      cancel();
      setStatus('success');
    },
    reset() {
      cancel();
      setStatus('waiting');
    },
    dispose() {
      cancel();
    },
    status: () => status,
  };
};
