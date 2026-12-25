import type { HoverPinMode } from '@csspicker/shared';
import type { HoverPinFallbackReason } from './chrome-debugger';

// FR-09·E-05 — hover 고정 모드 선택·폴백 안내 문구.
// 기본은 stylesheet-clone 이고, chrome-debugger 는 사용자가 명시 선택했고 사용 가능할 때만 쓴다.

export type HoverPinAvailability = {
  /** 필수 `debugger` 권한은 설치 시 부여 — 런타임 요청 없이 API 가용 여부만 본다. */
  readonly debugger: boolean;
};

export const decideHoverPinMode = (
  requested: HoverPinMode,
  available: HoverPinAvailability,
): HoverPinMode =>
  requested === 'chrome-debugger' && !available.debugger ? 'stylesheet-clone' : requested;

/** E-05 — 폴백 사유를 사용자 안내 배지 문구로 변환한다(토큰·URL 등 민감 정보 없음). */
export const fallbackBadgeText = (reason: HoverPinFallbackReason): string => {
  switch (reason) {
    case 'cdp-conflict':
      return '개발자 도구와 충돌해 기본 방식으로 바꿨습니다.';
    case 'selector-not-found':
      return '대상 요소를 찾지 못해 기본 방식으로 바꿨습니다.';
    case 'debugger-detached':
      return '고급 방식 연결이 끊겨 기본 방식으로 바꿨습니다.';
    case 'unavailable':
      return '이 환경에서는 고급 방식을 쓸 수 없어 기본 방식을 사용합니다.';
    case 'attach-failed':
    default:
      return '고급 방식 연결에 실패해 기본 방식으로 바꿨습니다.';
  }
};

/** chrome.debugger.onDetach reason → 폴백 사유. 사용자 취소도 조용히 폴백한다(E-05). */
export const fallbackReasonFromDetach = (reason: string): HoverPinFallbackReason => {
  switch (reason) {
    case 'replaced_with_devtools':
      return 'cdp-conflict';
    case 'canceled_by_user':
    case 'target_closed':
    default:
      return 'debugger-detached';
  }
};
