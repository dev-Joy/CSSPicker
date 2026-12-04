import type { ViewerContainerMode } from '@csspicker/shared';

// D-09·E-20 — SidePanel 부재 시 Shadow DOM Overlay 폴백 판정(순수 함수).

export type ChromeWithSidePanel = {
  readonly sidePanel?: unknown;
};

export const hasSidePanel = (source: ChromeWithSidePanel | null | undefined): boolean =>
  typeof source?.sidePanel === 'object' && source.sidePanel !== null;

/**
 * 요청 컨테이너가 sidepanel 이어도 API 가 없으면 overlay 로 폴백한다.
 * overlay 요청은 항상 overlay(사용자가 명시 선택한 경우).
 */
export const resolveViewerContainer = (
  requested: ViewerContainerMode,
  sidePanelAvailable: boolean,
): ViewerContainerMode =>
  requested === 'sidepanel' && sidePanelAvailable ? 'sidepanel' : 'overlay';
