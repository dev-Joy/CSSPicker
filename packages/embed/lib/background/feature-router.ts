import type { PreviewEmulationService } from '../debugger/preview-emulation';
import type { ForceHoverSession } from '../hover-pin/chrome-debugger';
import {
  createFeatureRouter,
  type FeatureRouter,
  type FeatureRouterDeps,
} from '../messages/background-router';

// FR-09·NFR-05 — background.ts 의 실제 ② 라우터 배선.
// 탭 정리 훅(clearTabState)을 반드시 주입해 onTabRemoved/onTabNavigated 에서 hover 세션이 해제되게 한다.
// 테스트는 이 팩토리를 그대로 사용해 mock 주입이 아닌 실제 배선을 검증한다.

export type BackgroundFeatureRouterDeps = {
  readonly tabs: FeatureRouterDeps['tabs'];
  readonly broadcast: FeatureRouterDeps['broadcast'];
  readonly hover?: ForceHoverSession;
  /** INT-20261210-222227 — 미리보기 배경·뷰포트 에뮬레이션 서비스. */
  readonly previewEmulation?: PreviewEmulationService;
  /** INT-20261206-005147 — 확장 페이지 발신 판정(sender.id·origin 검사)용 런타임 ID. */
  readonly runtimeId?: string;
  readonly extensionOrigin?: string;
};

export const createBackgroundFeatureRouter = (deps: BackgroundFeatureRouterDeps): FeatureRouter =>
  createFeatureRouter({
    tabs: deps.tabs,
    broadcast: deps.broadcast,
    ...(deps.hover === undefined ? {} : { hover: deps.hover }),
    ...(deps.previewEmulation === undefined ? {} : { previewEmulation: deps.previewEmulation }),
    ...(deps.runtimeId === undefined ? {} : { runtimeId: deps.runtimeId }),
    ...(deps.extensionOrigin === undefined ? {} : { extensionOrigin: deps.extensionOrigin }),
    clearTabState: (tabId) => {
      // idempotent — 라우터의 기본 release 와 중복되어도 세션은 이미 제거되어 무해하다.
      void deps.hover?.release(tabId);
    },
  });
