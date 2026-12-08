import type { ChromeTabInfo } from './api';

// FR-01 — 활성 탭 조회 결과에서 활성 탭 id 를 판정한다.
// SidePanel 은 활성 탭 기준으로 Pick·프리뷰·목록을 필터링한다.

export const activeTabIdOf = (tabs: readonly ChromeTabInfo[]): number | null => {
  for (const tab of tabs) {
    if (typeof tab.id === 'number') {
      return tab.id;
    }
  }
  return null;
};
