// INT-20261210-003123 FR-09·§6.2 — 3영역(트리 240px · 스테이지 flex-1 · 인스펙터 288px) 반응형 밴드 계산.
// 순수 함수만 둔다(DOM import 금지) — 렌더 라이브러리 없이 단위 테스트한다.

export const PANE_BREAKPOINTS = { wide: 1180, medium: 900, narrow: 720 } as const;

export type PaneBand = 'wide' | 'medium' | 'narrow' | 'tiny';

export type PanePrefs = {
  readonly treeOpen: boolean;
  readonly inspectorOpen: boolean;
};

/** 창 폭 → 밴드. 유한하지 않은 값은 가장 좁은 밴드로 취급한다. */
export const paneBandOf = (width: number): PaneBand => {
  if (!Number.isFinite(width)) {
    return 'tiny';
  }
  if (width >= PANE_BREAKPOINTS.wide) {
    return 'wide';
  }
  if (width >= PANE_BREAKPOINTS.medium) {
    return 'medium';
  }
  if (width >= PANE_BREAKPOINTS.narrow) {
    return 'narrow';
  }
  return 'tiny';
};

/**
 * 밴드별 패널 열림 상태.
 * wide: 둘 다 열림 / medium: 인스펙터만 접힘(트리는 사용자 상태 유지) / narrow: 트리만 열림 / tiny: 둘 다 접힘.
 */
export const applyPaneBand = (band: PaneBand, prefs: PanePrefs): PanePrefs => {
  switch (band) {
    case 'wide':
      return { treeOpen: true, inspectorOpen: true };
    case 'medium':
      return { treeOpen: prefs.treeOpen, inspectorOpen: false };
    case 'narrow':
      return { treeOpen: true, inspectorOpen: false };
    default:
      return { treeOpen: false, inspectorOpen: false };
  }
};
