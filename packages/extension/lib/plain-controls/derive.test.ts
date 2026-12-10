import { describe, expect, it } from 'vitest';
import { createBaseline } from '../diff/baseline';
import type { AuthoredDeclaration } from '../messages/types';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import {
  activeGroupOf,
  groupMatchCountsOf,
  isPlainControlMatched,
  matchedGroupsOf,
  plainPropertyOf,
  plainRawValueOf,
  plainValuesOf,
} from './derive';

// AC-3 — baseline 매칭 수로 그룹을 정하고 authored 원문에서 컨트롤 값을 도출한다.

const baselineOf = (...declarations: readonly (readonly [string, string])[]) =>
  createBaseline(
    declarations.map(([property, before]): AuthoredDeclaration => ({
      property,
      before,
      beforeComputed: before,
    })),
    [],
  );

const valueOf = (
  baseline: ReturnType<typeof baselineOf>,
  key: Parameters<typeof isPlainControlMatched>[0],
  edits?: Readonly<Record<string, string>>,
) =>
  plainValuesOf(baseline, key.split('.')[0] as 'card' | 'field' | 'action', edits).find(
    (value) => value.key === key,
  );

describe('plain controls derivation', () => {
  it('derives the card controls from authored declarations (AC-3)', () => {
    const baseline = baselineOf(
      ['border-radius', '20px'],
      ['box-shadow', SHADOW_VALUE_OF.strong],
      ['padding', '38px'],
    );
    const card = plainValuesOf(baseline, 'card');

    expect(card.map((value) => value.key)).toEqual([
      'card.paddingPx',
      'card.radiusPx',
      'card.shadow',
    ]);
    expect(card.map((value) => value.value)).toEqual([38, 20, 'strong']);
    expect(card.every((value) => value.unsupportedReason === null)).toBe(true);
  });

  it('renders only the matched control for a width-only element (AC-3)', () => {
    const baseline = baselineOf(['width', '430px']);

    expect(plainValuesOf(baseline, 'card').map((value) => value.key)).toEqual(['card.widthPx']);
    expect(plainValuesOf(baseline, 'field')).toEqual([]);
    // buttonFullWidth 도 width 하나로 매칭되지만 활성 그룹은 동률 시 card 다.
    expect(plainValuesOf(baseline, 'action').map((value) => value.key)).toEqual([
      'action.buttonFullWidth',
    ]);
    expect(activeGroupOf(baseline)).toBe('card');
  });

  it('excludes unmapped properties and reports an empty element', () => {
    const baseline = baselineOf(['display', 'flex'], ['align-items', 'center']);

    expect(groupMatchCountsOf(baseline)).toEqual({ card: 0, field: 0, action: 0 });
    expect(activeGroupOf(baseline)).toBeNull();
    expect(matchedGroupsOf(baseline)).toEqual([]);
    expect(plainValuesOf(baseline, 'card')).toEqual([]);
  });

  it('picks the baseline property first and falls back to the primary candidate (SD-3)', () => {
    expect(plainPropertyOf('card.radiusPx', baselineOf(['border-radius', '20px']))).toBe(
      'border-radius',
    );
    expect(plainPropertyOf('card.radiusPx', baselineOf(['border-top-left-radius', '4px']))).toBe(
      'border-top-left-radius',
    );
    expect(plainPropertyOf('card.widthPx', baselineOf(['color', 'red']))).toBe('width');
  });

  it('marks % and rem authored values as unsupported without overwriting them', () => {
    const percent = valueOf(baselineOf(['width', '50%']), 'card.widthPx');
    expect(percent?.value).toBeNull();
    expect(percent?.unsupportedReason).toBe('% 단위로 지정되어 직접 조정할 수 없습니다');

    const rem = valueOf(baselineOf(['padding', '1.5rem']), 'card.paddingPx');
    expect(rem?.value).toBeNull();
    expect(rem?.unsupportedReason).toBe('rem 단위로 지정되어 직접 조정할 수 없습니다');

    const calc = valueOf(baselineOf(['padding', 'calc(1rem + 8px)']), 'card.paddingPx');
    expect(calc?.value).toBeNull();
    expect(calc?.unsupportedReason).toBe('값을 숫자로 해석할 수 없어 직접 조정할 수 없습니다');
  });

  it('keeps out-of-range numbers editable (slider geometry only is clamped)', () => {
    const padding = valueOf(baselineOf(['padding', '120px']), 'card.paddingPx');
    expect(padding?.value).toBe(120);
    expect(padding?.unsupportedReason).toBeNull();
  });

  it('derives the shadow level and falls back for unmatched shadows', () => {
    const strong = valueOf(baselineOf(['box-shadow', SHADOW_VALUE_OF.strong]), 'card.shadow');
    expect(strong?.value).toBe('strong');
    expect(strong?.fallback).toBe(false);

    const custom = valueOf(
      baselineOf(['box-shadow', '0 1px 2px rgb(0 0 0 / 10%), 0 0 4px rgb(0 0 0 / 5%)']),
      'card.shadow',
    );
    expect(custom?.value).toBeNull();
    expect(custom?.fallback).toBe(true);
  });

  it('derives the border toggle and full width switch from authored strings', () => {
    expect(valueOf(baselineOf(['border', 'none']), 'card.border')?.value).toBe(false);
    expect(valueOf(baselineOf(['border', '0']), 'card.border')?.value).toBe(false);
    expect(valueOf(baselineOf(['border', '0px']), 'card.border')?.value).toBe(false);
    expect(valueOf(baselineOf(['border', '1px solid rgb(0, 0, 0)']), 'card.border')?.value).toBe(
      true,
    );
    expect(valueOf(baselineOf(['width', '100%']), 'action.buttonFullWidth')?.value).toBe(true);
    expect(valueOf(baselineOf(['width', 'auto']), 'action.buttonFullWidth')?.value).toBe(false);
  });

  it('derives the accent hue from an authored hex color', () => {
    const accent = valueOf(baselineOf(['background-color', '#8c48e5']), 'action.accentHue');
    expect(accent?.value).toBe(266);
    expect(accent?.unsupportedReason).toBeNull();

    const token = valueOf(baselineOf(['background-color', 'var(--primary)']), 'action.accentHue');
    expect(token?.value).toBeNull();
    expect(token?.unsupportedReason).toBe('값을 숫자로 해석할 수 없어 직접 조정할 수 없습니다');
  });

  it('prefers edits over the authored value (revert-aware)', () => {
    const baseline = baselineOf(['padding', '38px']);
    expect(plainRawValueOf('card.paddingPx', baseline, { padding: '45' })).toBe('45');
    expect(plainRawValueOf('card.paddingPx', baseline, { padding: '  ' })).toBe('38px');
    expect(valueOf(baseline, 'card.paddingPx', { padding: '45' })?.value).toBe(45);
  });

  it('counts matches per group and resolves ties in card → field → action order', () => {
    const baseline = baselineOf(['border-radius', '20px']);
    expect(groupMatchCountsOf(baseline)).toEqual({ card: 1, field: 1, action: 1 });
    expect(matchedGroupsOf(baseline)).toEqual(['card', 'field', 'action']);
    expect(activeGroupOf(baseline)).toBe('card');

    const actionHeavy = baselineOf(
      ['margin-top', '22px'],
      ['background-color', '#8c48e5'],
      ['height', '40px'],
    );
    expect(groupMatchCountsOf(actionHeavy)).toEqual({ card: 0, field: 1, action: 2 });
    expect(matchedGroupsOf(actionHeavy)).toEqual(['field', 'action']);
    expect(activeGroupOf(actionHeavy)).toBe('action');
  });
});
