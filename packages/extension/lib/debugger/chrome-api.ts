// INT-20261210-222227 — chrome.debugger 공용 타입·오류 분류(hover-pin·에뮬레이션이 같은 attach 를 공유).
// hover-pin/chrome-debugger.ts 는 이 모듈을 재export 해 기존 import 표면을 유지한다.

export const DEBUGGER_PROTOCOL_VERSION = '1.3' as const;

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

export type DebuggerAttachFailureReason = 'cdp-conflict' | 'attach-failed';

const messageOf = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message.toLowerCase();
  }
  return typeof error === 'string' ? error.toLowerCase() : '';
};

/** DevTools·다른 디버거·Playwright CDP 점유는 충돌로 분류해 폴백 안내를 구분한다(E-05). */
export const reasonOfAttachError = (error: unknown): DebuggerAttachFailureReason => {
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
