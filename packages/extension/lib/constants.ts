// spec §6.7 [초안] — host_permissions·content script matches 공통 로컬 dev Origin
export const LOCAL_MATCHES = [
  'http://127.0.0.1/*',
  'http://localhost/*',
  'http://[::1]/*',
] as const;

/** MAIN world 스크립트 기동 신호(ISOLATED 가 수신 시 NONCE_HANDSHAKE 재전송). DOM 이벤트는 두 world 가 공유한다. */
export const MAIN_READY_EVENT = '__csspicker_main_ready__' as const;

/** chrome.storage.session 페어링 저장 키(값: { port, token }). */
export const PAIRING_STORAGE_KEY = 'csspicker.pairing' as const;

/** `:hover` 고정 시 대상 요소에 부여하는 속성(FR-09). 프리뷰 규칙·DOM 조작이 공유한다. */
export const FORCE_HOVER_ATTR = 'data-cp-force-hover' as const;

/** Extension 내부 chrome.runtime 메시지 타입(① 소유, 데몬·MAIN↔ISOLATED 계약 아님). */
export const RUNTIME_MESSAGE_TYPES = {
  DAEMON_REQUEST: 'csspicker:daemon-request',
  CAPTURE_VISIBLE_TAB: 'csspicker:capture-visible-tab',
  BRIDGE_SESSION: 'csspicker:bridge-session',
  PICK_REQUEST: 'csspicker:pick-request',
  PICK_RESULT: 'csspicker:pick-result',
  TAB_REMOVED: 'tab:removed',
  /** D-23 — `/pair` content script → SW 토큰 수령 메시지. */
  PAIR_TOKEN: 'csspicker:pair-token',
  /** D-23 — SW 저장 성공 공지(연결 재시작 트리거). */
  PAIRING_UPDATED: 'csspicker:pairing-updated',
} as const;

export type RuntimeMessageType = (typeof RUNTIME_MESSAGE_TYPES)[keyof typeof RUNTIME_MESSAGE_TYPES];
