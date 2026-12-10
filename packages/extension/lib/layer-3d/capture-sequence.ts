import type { LayerRect } from '@csspicker/shared';

// FR-14·E-16 — 캡처 시퀀스: hide → rAF 1프레임 → capture → finally restore.
// 실패(쿼터·비활성 탭·chrome:// 등) 시 그리드 폴백으로 수렴하고 baseScreenshotDataUrl 은 만들지 않는다.
// dirty 판정·디바운스 재캡처 스케줄러도 함께 제공한다(AC-09).

export type CaptureErrorKind =
  | 'capture-failed'
  | 'quota'
  | 'unsupported'
  /** INT-20261206-005147 E-02 — 대상 탭이 창의 활성 탭이 아님(SW TARGET_TAB_NOT_ACTIVE). */
  | 'target-tab-not-active'
  /** INT-20261206-005147 D-05 — activeTab 권한 소멸(SW ACTIVE_TAB_PERMISSION_EXPIRED). */
  | 'permission-expired';

export type CaptureSequenceResult = {
  readonly dataUrl?: string;
  readonly fallback: 'none' | 'grid-pattern';
  readonly error?: CaptureErrorKind;
  /** INT-20261209-165953 FR-01 — 분류 코드가 아닌 원 오류 메시지 요약(≤160자, 메모리 전용). */
  readonly errorDetail?: string;
};

export type CaptureSequenceDeps = {
  hide(): void | Promise<void>;
  requestCapture(): string | null | undefined | Promise<string | null | undefined>;
  restore(): void | Promise<void>;
  nextFrame(): void | Promise<void>;
};

const ERROR_DETAIL_MAX_LENGTH = 160;

/** SW 분류 코드 문자열이 아닌 비어 있지 않은 원 오류 메시지만 요약(앞 160자)으로 남긴다. */
const errorDetailOf = (cause: unknown): string | undefined => {
  const message = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : '';
  if (
    message.length === 0 ||
    message === 'TARGET_TAB_NOT_ACTIVE' ||
    message === 'ACTIVE_TAB_PERMISSION_EXPIRED'
  ) {
    return undefined;
  }
  return message.slice(0, ERROR_DETAIL_MAX_LENGTH);
};

const classifyFailure = (cause: unknown): CaptureErrorKind => {
  const message = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : '';
  if (message === 'TARGET_TAB_NOT_ACTIVE') {
    return 'target-tab-not-active';
  }
  if (message === 'ACTIVE_TAB_PERMISSION_EXPIRED') {
    return 'permission-expired';
  }
  const lower = message.toLowerCase();
  if (lower.includes('quota') || lower.includes('max_capture_visible_tab')) {
    return 'quota';
  }
  if (
    lower.includes('unsupported') ||
    lower.includes('chrome://') ||
    lower.includes('chrome-extension://')
  ) {
    return 'unsupported';
  }
  return 'capture-failed';
};

export const runCaptureSequence = async (
  deps: CaptureSequenceDeps,
): Promise<CaptureSequenceResult> => {
  let dataUrl: string | null = null;
  let error: CaptureErrorKind | undefined;
  let errorDetail: string | undefined;

  try {
    await deps.hide();
    await deps.nextFrame();
    try {
      const captured = await deps.requestCapture();
      dataUrl = typeof captured === 'string' && captured.length > 0 ? captured : null;
      if (dataUrl === null) {
        error = 'capture-failed';
      }
    } catch (cause) {
      error = classifyFailure(cause);
      errorDetail = errorDetailOf(cause);
    }
  } catch {
    error = 'capture-failed';
  } finally {
    try {
      await deps.restore();
    } catch {
      // finally 복원 실패는 캡처 결과를 덮어쓰지 않는다 — 상태는 다음 hide/restore 에서 재동기화된다.
    }
  }

  if (dataUrl !== null) {
    return { dataUrl, fallback: 'none' };
  }
  if (error === undefined) {
    return { fallback: 'grid-pattern' };
  }
  return errorDetail === undefined
    ? { fallback: 'grid-pattern', error }
    : { fallback: 'grid-pattern', error, errorDetail };
};

export const RECAPTURE_DEBOUNCE_MS = 500 as const;

/** rect 변화가 tolerance 를 초과하면 dirty. null 전환도 dirty 로 본다(FR-14). */
export const isDirtyByRect = (
  previous: LayerRect | null,
  next: LayerRect | null,
  tolerance: number = 2,
): boolean => {
  if (previous === null || next === null) {
    return previous !== next;
  }
  return (
    Math.abs(previous.x - next.x) > tolerance ||
    Math.abs(previous.y - next.y) > tolerance ||
    Math.abs(previous.width - next.width) > tolerance ||
    Math.abs(previous.height - next.height) > tolerance
  );
};

export type RecaptureSchedulerDeps = {
  schedule(callback: () => void, delayMs: number): unknown;
  cancel(handle: unknown): void;
  delayMs?: number;
};

export type RecaptureScheduler = {
  /** 연속 요청은 하나로 합쳐져 delayMs 후 마지막 작업 1회만 실행된다. */
  request(task?: () => void): void;
  cancel(): void;
  isPending(): boolean;
  /** 테스트/즉시 실행용 — 대기 작업을 지금 실행한다. */
  flush(): void;
};

export const createRecaptureScheduler = (deps: RecaptureSchedulerDeps): RecaptureScheduler => {
  const delayMs = deps.delayMs ?? RECAPTURE_DEBOUNCE_MS;
  let handle: unknown = null;
  let pending = false;
  let task: (() => void) | null = null;

  const cancel = (): void => {
    if (handle !== null) {
      deps.cancel(handle);
    }
    handle = null;
    pending = false;
    task = null;
  };

  const run = (): void => {
    handle = null;
    pending = false;
    const current = task;
    task = null;
    current?.();
  };

  return {
    request(nextTask) {
      if (nextTask !== undefined) {
        task = nextTask;
      }
      if (pending) {
        return; // 디바운스 — 마지막 작업만 남긴다.
      }
      pending = true;
      handle = deps.schedule(run, delayMs);
    },
    cancel,
    isPending: () => pending,
    flush() {
      const current = task;
      if (handle !== null) {
        deps.cancel(handle);
      }
      handle = null;
      pending = false;
      task = null;
      current?.();
    },
  };
};
