import { describe, expect, it } from 'vitest';
import {
  CONTROL_LABELS,
  DEFAULT_VALUES,
  LABEL_MODE_OPTIONS,
  LINK_LAYOUT_LABELS,
  LINK_LAYOUT_OPTIONS,
  NUMBER_CONTROLS,
  SHADOW_LABELS,
  SHADOW_OPTIONS,
  SHADOW_VALUE_OF,
  labelModeOfLabel,
  linkLayoutOfLabel,
  shadowLevelOf,
  shadowLevelOfLabel,
} from './catalog';
import { PLAYGROUND_CONTROL_KEYS, SHADOW_LEVELS } from './types';

describe('playground catalog', () => {
  it('keeps the intent example control values as defaults (FR-2)', () => {
    expect(DEFAULT_VALUES.card).toEqual({
      widthPx: 430,
      paddingPx: 38,
      radiusPx: 20,
      shadow: 'strong',
      border: true,
      brandHeader: { enabled: true, title: '', subtitle: '' },
    });
    expect(DEFAULT_VALUES.field).toEqual({
      labelMode: 'top',
      gapPx: 25,
      inputHeightPx: 40,
      inputRadiusPx: 15,
    });
    expect(DEFAULT_VALUES.action).toEqual({
      buttonFullWidth: true,
      buttonRadiusPx: 14,
      accentHue: 266,
      linkLayout: 'vertical',
      linkTopMarginPx: 22,
    });
    expect(DEFAULT_VALUES.previewState).toEqual({
      pwChanged: false,
      loginError: false,
      submitting: false,
    });
  });

  it('maps shadow levels to concrete box-shadow values (A-3)', () => {
    expect(SHADOW_VALUE_OF.strong).toBe('0 20px 48px -8px rgba(15,23,42,0.22)');
    expect(SHADOW_VALUE_OF.none).toBe('none');
    expect(Object.keys(SHADOW_VALUE_OF)).toEqual([...SHADOW_LEVELS]);
  });

  it('defines numeric ranges for the 9 number controls', () => {
    expect(NUMBER_CONTROLS['card.widthPx']).toEqual({ min: 240, max: 960, step: 10, unit: 'px' });
    expect(NUMBER_CONTROLS['card.paddingPx'].max).toBe(80);
    expect(NUMBER_CONTROLS['card.radiusPx'].max).toBe(60);
    expect(NUMBER_CONTROLS['field.gapPx'].max).toBe(60);
    expect(NUMBER_CONTROLS['field.inputHeightPx'].min).toBe(24);
    expect(NUMBER_CONTROLS['field.inputRadiusPx'].max).toBe(40);
    expect(NUMBER_CONTROLS['action.buttonRadiusPx'].max).toBe(60);
    expect(NUMBER_CONTROLS['action.accentHue']).toEqual({ min: 0, max: 360, step: 1, unit: '°' });
    expect(NUMBER_CONTROLS['action.linkTopMarginPx'].max).toBe(80);
  });

  it('labels every control key and every enum option', () => {
    for (const key of PLAYGROUND_CONTROL_KEYS) {
      expect(CONTROL_LABELS[key].length).toBeGreaterThan(0);
    }
    expect(SHADOW_OPTIONS).toEqual(Object.values(SHADOW_LABELS));
    expect(LABEL_MODE_OPTIONS).toEqual([
      '상단 라벨(세로)',
      '인라인 라벨(가로)',
      '라벨 없이 placeholder만',
    ]);
    expect(LINK_LAYOUT_OPTIONS).toEqual(Object.values(LINK_LAYOUT_LABELS));
  });

  it('round-trips Korean enum labels back to values', () => {
    for (const level of SHADOW_LEVELS) {
      expect(shadowLevelOfLabel(SHADOW_LABELS[level])).toBe(level);
    }
    expect(labelModeOfLabel('라벨 없이 placeholder만')).toBe('placeholder');
    expect(linkLayoutOfLabel(LINK_LAYOUT_LABELS.horizontal)).toBe('horizontal');
    expect(shadowLevelOfLabel('알 수 없음')).toBeNull();
    expect(labelModeOfLabel('알 수 없음')).toBeNull();
    expect(linkLayoutOfLabel('알 수 없음')).toBeNull();
  });

  it('derives the shadow level from computed box-shadow regardless of token order (FR-4)', () => {
    expect(shadowLevelOf('none')).toBe('none');
    expect(shadowLevelOf('0 20px 48px -8px rgba(15,23,42,0.22)')).toBe('strong');
    expect(shadowLevelOf('rgba(15, 23, 42, 0.22) 0px 20px 48px -8px')).toBe('strong');
    expect(shadowLevelOf('0 4px 12px -2px rgba(15,23,42,0.08)')).toBe('soft');
    expect(shadowLevelOf('0 10px 28px -6px rgba(15,23,42,0.14)')).toBe('medium');
    expect(shadowLevelOf('rgb(1, 2, 3) 1px 1px 1px 0px')).toBeNull();
    expect(shadowLevelOf('')).toBeNull();
  });
});
