import { describe, expect, it } from 'vitest';
import { DEFAULT_VALUES } from './catalog';
import { PRESETS, PRESET_LABELS, applyPreset } from './presets';
import { PRESET_IDS } from './types';
import type { PlaygroundValues } from './types';

// AC-3 — 프리셋 5종 라벨·수치표·"현재 (기본)" 초기값 복원.

const initialValues: PlaygroundValues = {
  card: {
    widthPx: 610,
    paddingPx: 12,
    radiusPx: 3,
    shadow: 'soft',
    border: false,
    brandHeader: { enabled: true, title: 'TeraPlan', subtitle: '로그인' },
  },
  field: { labelMode: 'inline', gapPx: 7, inputHeightPx: 30, inputRadiusPx: 2 },
  action: {
    buttonFullWidth: false,
    buttonRadiusPx: 1,
    accentHue: 10,
    linkLayout: 'horizontal',
    linkTopMarginPx: 3,
  },
  previewState: { pwChanged: true, loginError: true, submitting: true },
};

const expected: Record<(typeof PRESET_IDS)[number], Omit<PlaygroundValues, 'previewState'>> = {
  current: {
    card: initialValues.card,
    field: initialValues.field,
    action: initialValues.action,
  },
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
};

describe('playground presets', () => {
  it('exposes the five preset labels (AC-3)', () => {
    expect(PRESET_IDS.map((id) => PRESET_LABELS[id])).toEqual([
      '현재 (기본)',
      'Modern Minimal',
      'Compact Admin',
      'Soft Elevated',
      'Placeholder Only',
    ]);
    expect(Object.keys(PRESETS)).toEqual([...PRESET_IDS]);
  });

  it('applies the approved value table and keeps previewState (AC-3)', () => {
    for (const id of PRESET_IDS) {
      const applied = applyPreset(id, initialValues, initialValues);
      expect(applied.card).toEqual(expected[id].card);
      expect(applied.field).toEqual(expected[id].field);
      expect(applied.action).toEqual(expected[id].action);
      expect(applied.previewState).toEqual(initialValues.previewState);
    }
  });

  it('keeps the current previewState toggles when a preset is applied', () => {
    const current: PlaygroundValues = {
      ...DEFAULT_VALUES,
      previewState: { pwChanged: false, loginError: true, submitting: false },
    };
    const applied = applyPreset('compactAdmin', initialValues, current);
    expect(applied.previewState).toEqual({ pwChanged: false, loginError: true, submitting: false });
  });

  it('restores the derived initial values for "현재 (기본)" (FR-3·AC-3)', () => {
    const restored = applyPreset('current', initialValues, DEFAULT_VALUES);
    expect(restored).toEqual({ ...initialValues, previewState: DEFAULT_VALUES.previewState });
  });

  it('keeps the catalog defaults in the "current" preset entry', () => {
    expect(PRESETS.current).toBe(DEFAULT_VALUES);
  });
});
