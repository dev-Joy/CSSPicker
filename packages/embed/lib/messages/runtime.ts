// chrome.runtime·tabs 메시징의 최소 duck type 과 응답 타임아웃 정규화.
// 오류 원문(message)에는 토큰이 섞일 수 있으므로 보존·로깅하지 않고 reason 만 노출한다(NFR-05).

export type RuntimeSend = {
  sendMessage(message: unknown): Promise<unknown>;
};

export type TabsSend = {
  sendMessage(
    tabId: number,
    message: unknown,
    options?: { readonly frameId?: number },
  ): Promise<unknown>;
};

export type TimerApi = {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type SendOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: 'timeout' | 'error' };

export const defaultTimers: TimerApi = {
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/**
 * 응답 없음(수신 측 부재·SW 절전 등)을 상한 시간으로 끊고, 실패는 정규화한다.
 * 에러 메시지는 반환·기록하지 않는다(토큰 비노출).
 */
export const withTimeout = async <T>(
  task: Promise<T>,
  ms: number,
  timers: TimerApi = defaultTimers,
): Promise<SendOutcome<T>> => {
  let handle: unknown = null;
  const timeout = new Promise<SendOutcome<T>>((resolve) => {
    handle = timers.setTimeout(() => resolve({ ok: false, reason: 'timeout' }), ms);
  });
  const settled = task.then<SendOutcome<T>, SendOutcome<T>>(
    (value) => ({ ok: true, value }),
    () => ({ ok: false, reason: 'error' }),
  );
  try {
    return await Promise.race([settled, timeout]);
  } finally {
    if (handle !== null) {
      timers.clearTimeout(handle);
    }
  }
};

/** fire-and-forget 포워딩용 — 실패해도 다음 메시지 처리에 영향을 주지 않는다. */
export const swallow = (task: Promise<unknown>): void => {
  void task.catch(() => undefined);
};

/** 동기 throw(확장 컨텍스트 종료 등)와 비동기 거부를 모두 삼키는 fire-and-forget 호출. */
export const fireAndForget = (fn: () => unknown): void => {
  try {
    void Promise.resolve(fn()).catch(() => undefined);
  } catch {
    // 확장 컨텍스트 종료 등 — 무시한다.
  }
};
