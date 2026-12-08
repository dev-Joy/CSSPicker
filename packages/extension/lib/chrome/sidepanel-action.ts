import type { ChromeSidePanelApi } from './api';

/**
 * 툴바 action 클릭 시 SidePanel 을 열도록 동작을 설정한다.
 * action 미선언·API 미지원 환경에서는 실패하며, 이는 best-effort 로 삼켜 Service Worker 기동을 막지 않는다.
 */
export const enableActionOpensSidePanel = async (
  api: Pick<ChromeSidePanelApi, 'setPanelBehavior'> | undefined,
): Promise<void> => {
  try {
    await api?.setPanelBehavior({ openPanelOnActionClick: true });
  } catch {
    // best-effort: 동작 설정 실패는 Service Worker 기동을 막지 않는다.
  }
};
