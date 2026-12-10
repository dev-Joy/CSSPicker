import type { Detached3DWindowStatus } from '../messages/types';
import type { CaptureErrorKind } from './capture-sequence';

// INT-20261206-005147 FR-06·E-02~E-04·E-12 — 별도 3D 창 상태 배너 순수 매핑.
// invalidates=true 면 창은 스냅샷·복제 DOM 참조를 즉시 폐기(controller.reset)하고 캡처·편집을 비활성화한다.

export type DetachedWindowBannerSource =
  | Detached3DWindowStatus
  | CaptureErrorKind
  /** 대상 탭 수명 Port 단절(네비게이션·권한 이탈 추정). */
  | 'port-disconnected';

export type DetachedWindowBanner = {
  readonly message: string;
  readonly invalidates: boolean;
};

export const TARGET_CLOSED_TEXT = '대상 탭이 닫혔습니다' as const;
export const TARGET_NAVIGATED_TEXT =
  '대상 페이지가 이동되었거나 접근 권한을 벗어났습니다. SidePanel에서 다시 열어 재연결해 주세요' as const;
export const TARGET_NOT_ACTIVE_TEXT = '원본 탭을 활성화한 뒤 다시 캡처해 주세요' as const;
export const PERMISSION_EXPIRED_TEXT =
  '배경 캡처 권한(activeTab)이 없거나 만료되었습니다. 대상 탭에서 확장 아이콘을 클릭해 권한을 부여한 뒤 [스냅샷 갱신]을 누르거나, 배경 캡처 없이 계속 볼 수 있습니다' as const;

export const bannerOf = (source: DetachedWindowBannerSource): DetachedWindowBanner | null => {
  switch (source) {
    case 'target-closed':
      return { message: TARGET_CLOSED_TEXT, invalidates: true };
    case 'target-navigated':
    case 'port-disconnected':
      return { message: TARGET_NAVIGATED_TEXT, invalidates: true };
    case 'target-inactive':
    case 'target-tab-not-active':
      return { message: TARGET_NOT_ACTIVE_TEXT, invalidates: false };
    case 'permission-expired':
      return { message: PERMISSION_EXPIRED_TEXT, invalidates: false };
    default:
      return null;
  }
};
