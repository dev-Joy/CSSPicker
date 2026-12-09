import type { ViewerContainerMode } from '@csspicker/shared';

// INT-20261206-005147 FR-05·NFR-04 — Active-View-Only Subscription.
// SidePanel·Overlay·별도 창 중 화면에 노출된 1곳만 3D 스냅샷을 적용·재캡처한다.

export type Layer3DViewHost = 'sidepanel' | 'window';

/**
 * - sidepanel: 바인딩(현재) 탭의 결과만, 그리고 해당 탭이 별도 창('window') 모드가 아닐 때만 소비한다
 *   (Overlay 는 SidePanel 이 스냅샷을 공급하므로 소비 대상).
 * - window: 자기 바인딩 tabId 의 결과만 소비한다.
 */
export const shouldConsumeSnapshot = (
  view: Layer3DViewHost,
  mode: ViewerContainerMode,
  msgTabId: number | null | undefined,
  boundTabId: number | null | undefined,
): boolean => {
  if (msgTabId === null || msgTabId === undefined || msgTabId !== boundTabId) {
    return false;
  }
  return view === 'window' || mode !== 'window';
};
