// D-09·E-20 — SidePanel 부재 시 Shadow DOM Overlay 폴백 판정(순수 함수).

export type ChromeWithSidePanel = {
  readonly sidePanel?: unknown;
};

export const hasSidePanel = (source: ChromeWithSidePanel | null | undefined): boolean =>
  typeof source?.sidePanel === 'object' && source.sidePanel !== null;
