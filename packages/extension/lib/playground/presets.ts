import { DEFAULT_VALUES } from './catalog';
import type { PlaygroundValues, PresetId } from './types';

// INT-20261209-152451 — FR-3 프리셋 5종. "현재 (기본)"은 FR-4 초기값 복원이며,
// 프리셋은 미리보기 상태(previewState)를 변경하지 않는다.

type PresetValues = Omit<PlaygroundValues, 'previewState'>;

export const PRESET_LABELS = {
  current: '현재 (기본)',
  modernMinimal: 'Modern Minimal',
  compactAdmin: 'Compact Admin',
  softElevated: 'Soft Elevated',
  placeholderOnly: 'Placeholder Only',
} as const satisfies Record<PresetId, string>;

/** 프리셋별 수치표(spec §10 Q3 확정값). */
export const PRESETS = {
  current: DEFAULT_VALUES,
  modernMinimal: {
    card: {
      widthPx: 400,
      paddingPx: 32,
      radiusPx: 12,
      shadow: 'soft',
      border: true,
      brandHeader: { enabled: true, title: '', subtitle: '' },
    },
    field: { labelMode: 'top', gapPx: 20, inputHeightPx: 44, inputRadiusPx: 8 },
    action: {
      buttonFullWidth: true,
      buttonRadiusPx: 8,
      accentHue: 220,
      linkLayout: 'vertical',
      linkTopMarginPx: 16,
    },
  },
  compactAdmin: {
    card: {
      widthPx: 360,
      paddingPx: 20,
      radiusPx: 6,
      shadow: 'none',
      border: true,
      brandHeader: { enabled: false, title: '', subtitle: '' },
    },
    field: { labelMode: 'inline', gapPx: 12, inputHeightPx: 32, inputRadiusPx: 4 },
    action: {
      buttonFullWidth: true,
      buttonRadiusPx: 4,
      accentHue: 210,
      linkLayout: 'horizontal',
      linkTopMarginPx: 8,
    },
  },
  softElevated: {
    card: {
      widthPx: 480,
      paddingPx: 40,
      radiusPx: 28,
      shadow: 'medium',
      border: false,
      brandHeader: { enabled: true, title: '', subtitle: '' },
    },
    field: { labelMode: 'top', gapPx: 24, inputHeightPx: 48, inputRadiusPx: 14 },
    action: {
      buttonFullWidth: true,
      buttonRadiusPx: 24,
      accentHue: 285,
      linkLayout: 'vertical',
      linkTopMarginPx: 24,
    },
  },
  placeholderOnly: {
    card: {
      widthPx: 420,
      paddingPx: 36,
      radiusPx: 16,
      shadow: 'none',
      border: true,
      brandHeader: { enabled: false, title: '', subtitle: '' },
    },
    field: { labelMode: 'placeholder', gapPx: 18, inputHeightPx: 44, inputRadiusPx: 10 },
    action: {
      buttonFullWidth: true,
      buttonRadiusPx: 10,
      accentHue: 266,
      linkLayout: 'vertical',
      linkTopMarginPx: 18,
    },
  },
} satisfies Record<PresetId, PresetValues>;

/**
 * 프리셋 적용 — "현재 (기본)"은 초기값(FR-4)으로 복원하고,
 * 미리보기 상태(previewState)는 항상 현재 값을 유지한다.
 */
export const applyPreset = (
  id: PresetId,
  initialValues: PlaygroundValues,
  current: PlaygroundValues,
): PlaygroundValues => {
  if (id === 'current') {
    return { ...initialValues, previewState: current.previewState };
  }
  const preset: PresetValues = PRESETS[id];
  return { ...preset, previewState: current.previewState };
};
