import { HealthResponseSchema } from '@csspicker/shared';
import { RUNTIME_MESSAGE_TYPES } from '../constants';
import { daemonFetch, type DaemonFetchResult, type FetchLike } from '../daemon-client/daemon-fetch';
import { loadPairing, savePairing, type StorageLike } from '../daemon-client/pairing-store';

// FR-07 — Background Service Worker 라우팅(단발 HTTP·captureVisibleTab·tab:removed). 장수명 WS 없음(§6.4.1).
// chrome.* 접근은 entrypoints/background.ts 어댑터가 주입한다.

export type MessageSenderLike = {
  /** INT-20261206-005147 — 발신 확장 ID(외부 확장 거부용). */
  readonly id?: string;
  readonly tab?: { readonly id?: number; readonly windowId?: number };
  readonly frameId?: number;
  /** D-23 — `/pair` content script 출처 검증용. */
  readonly url?: string;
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
  /**
   * INT-20261206-005147 FR-04 — 캡처 직전 대상 탭의 활성 여부·최신 windowId 조회(`tabs.get`).
   * 미주입 시 기존 동작(sender 창 캡처)을 유지한다.
   */
  readonly getTab?: (
    tabId: number,
  ) => Promise<{ readonly active?: boolean; readonly windowId?: number }>;
};

/** INT-20261206-005147 FR-04·D-05 — 캡처 실패 분류 코드. */
export const CAPTURE_ERROR_CODES = {
  TARGET_TAB_NOT_ACTIVE: 'TARGET_TAB_NOT_ACTIVE',
  ACTIVE_TAB_PERMISSION_EXPIRED: 'ACTIVE_TAB_PERMISSION_EXPIRED',
} as const;

export type CaptureErrorCode = (typeof CAPTURE_ERROR_CODES)[keyof typeof CAPTURE_ERROR_CODES];

export type CaptureResult =
  | { readonly kind: 'ok'; readonly dataUrl: string }
  | { readonly kind: 'error'; readonly code?: CaptureErrorCode; readonly detail?: string };

/**
 * captureVisibleTab 권한 오류(activeTab 소멸 등) 판정. Chrome 버전별 문구 차이가 있어
 * 'activeTab'·'<all_urls>'·'permission' 키워드로 판정하고, 불일치 시 일반 실패로 강등된다.
 */
export const isActiveTabPermissionError = (cause: unknown): boolean => {
  const message =
    cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : undefined;
  return message !== undefined && /activeTab|<all_urls>|permission/i.test(message);
};

/** 1..65535 정수 여부(§6.4.3-3). */
const isPort = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 65_535;

/** `sender.url` 이 같은 포트의 `http://127.0.0.1/pair` 일 때만 통과한다(위조 페이지 방어 — E-32). */
const isPairSenderUrl = (url: string | undefined, port: number): boolean => {
  if (typeof url !== 'string') {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === 'http:' &&
    parsed.hostname === '127.0.0.1' &&
    parsed.pathname === '/pair' &&
    Number(parsed.port) === port
  );
};

/**
 * D-23 — `/pair` 토큰 수령: 형식·출처 검증 후 같은 포트 `/health` 1회로 토큰을 확인하고,
 * 성공 시에만 저장 + 연결 재시작 공지를 발행한다(실패 시 기존 페어링 불변, 토큰 비로그 — E-32).
 */
const handlePairToken = async (
  record: Record<string, unknown>,
  sender: MessageSenderLike,
  deps: BackgroundDeps,
): Promise<{ readonly kind: 'ok' } | { readonly kind: 'error' }> => {
  const { port, token } = record;
  if (!isPort(port) || typeof token !== 'string' || token.length === 0) {
    return { kind: 'error' };
  }
  if (!isPairSenderUrl(sender.url, port)) {
    return { kind: 'error' };
  }
  const pairing = { port, token };
  const health = await daemonFetch(
    '/health',
    {},
    {
      pairing,
      fetchFn: deps.fetchFn,
      schema: HealthResponseSchema,
    },
  );
  if (health.kind !== 'ok') {
    return { kind: 'error' }; // 401·service 불일치·스키마 실패·네트워크 오류
  }
  await savePairing(deps.storage, pairing);
  try {
    await deps.broadcast({ type: RUNTIME_MESSAGE_TYPES.PAIRING_UPDATED, pairing: 'ok', port });
  } catch {
    // 수신 측(SidePanel)이 없으면 무시한다(저장은 이미 완료).
  }
  return { kind: 'ok' };
};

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
  // content 발신(sender.tab 존재)은 record.windowId 를 신뢰하지 않는다(하드닝).
  let windowId =
    sender.tab !== undefined
      ? sender.tab.windowId
      : typeof record.windowId === 'number'
        ? record.windowId
        : undefined;
  const targetTabId = sender.tab?.id;
  if (deps.getTab !== undefined && targetTabId !== undefined) {
    try {
      const tab = await deps.getTab(targetTabId);
      if (tab.active !== true) {
        // E-02 — 대상 탭이 비활성이면 타 탭 오캡처를 막기 위해 캡처하지 않는다.
        return { kind: 'error', code: CAPTURE_ERROR_CODES.TARGET_TAB_NOT_ACTIVE };
      }
      // E-01 — 탭이 다른 창으로 이동했으면 최신 windowId 로 캡처한다.
      windowId = tab.windowId ?? windowId;
    } catch {
      return { kind: 'error', detail: 'tab-lookup-failed' };
    }
  }
  try {
    return { kind: 'ok', dataUrl: await deps.captureVisibleTab(windowId) };
  } catch (cause) {
    // INT-20261209-165953 FR-01 — 원 오류 요약(detail)을 함께 회신해 content 가 사유를 분류한다.
    const detail = summarizeCaptureError(cause);
    const withDetail = detail === undefined ? {} : { detail };
    return isActiveTabPermissionError(cause)
      ? {
          kind: 'error',
          code: CAPTURE_ERROR_CODES.ACTIVE_TAB_PERMISSION_EXPIRED,
          ...withDetail,
        }
      : { kind: 'error', ...withDetail };
  }
};

const CAPTURE_ERROR_DETAIL_MAX_LENGTH = 160;

/**
 * INT-20261209-165953 FR-01 — captureVisibleTab 원 오류를 제어문자 제거·trim·160자 절단한 요약으로 만든다.
 * 메모리 전용(storage·로그 기록 금지). 빈 문자열·비문자열 원인은 undefined.
 */
export const summarizeCaptureError = (cause: unknown): string | undefined => {
  const message =
    cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : undefined;
  if (message === undefined) {
    return undefined;
  }
  // oxlint-disable-next-line no-control-regex -- 제어문자 제거가 목적이다.
  const summary = message.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return summary.length === 0 ? undefined : summary.slice(0, CAPTURE_ERROR_DETAIL_MAX_LENGTH);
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
    case RUNTIME_MESSAGE_TYPES.PAIR_TOKEN:
      return handlePairToken(record, sender, deps);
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
