import { describe, expect, it } from 'vitest';
import { DEFAULT_VALUES } from './catalog';
import {
  applyGroupFallbackKeys,
  computedSnapshotForGroup,
  deriveGroupComputed,
  groupValuesDiffer,
  mappedControlKeysOf,
} from './computed-mapping';
import { PLAYGROUND_CONTROL_KEYS } from './types';
import type { PlaygroundGroupTarget, PlaygroundGroupTargets } from './types';

// 그룹 지정 스냅샷 → 컨트롤 값 도출·폴백 키 정리 검증(그룹 스코프 격리·입력/버튼 모서리 반경 공유 폴백 금지 포함).

const groupTarget = (computed: Readonly<Record<string, string>>): PlaygroundGroupTarget => ({
  componentName: '선택 요소',
  file: null,
  computed,
});

describe('deriveGroupComputed', () => {
  it('derives every mapped key of the three groups from their own snapshot', () => {
    const card = deriveGroupComputed('card', {
      width: '612px',
      'padding-top': '24px',
      'border-top-left-radius': '12px',
      'box-shadow': 'rgba(15, 23, 42, 0.22) 0px 20px 48px -8px',
      'border-top-width': '1px',
    });
    expect(card.values).toEqual({
      widthPx: 612,
      paddingPx: 24,
      radiusPx: 12,
      shadow: 'strong',
      border: true,
    });
    expect(card.fallbackKeys).toEqual([]);

    const field = deriveGroupComputed('field', {
      height: '44px',
      'margin-bottom': '18px',
      'border-top-left-radius': '15px',
    });
    expect(field.values).toEqual({ inputHeightPx: 44, gapPx: 18, inputRadiusPx: 15 });
    expect(field.fallbackKeys).toEqual([]);

    const action = deriveGroupComputed('action', { 'border-top-left-radius': '14px' });
    expect(action.values).toEqual({ buttonRadiusPx: 14 });
    expect(action.fallbackKeys).toEqual([]);
  });

  it('keeps group snapshots isolated — a card snapshot alone derives nothing for field/action', () => {
    const groups: PlaygroundGroupTargets = {
      card: groupTarget({ width: '500px', height: '44px', 'border-top-left-radius': '20px' }),
    };
    expect(computedSnapshotForGroup('field', groups, null)).toBeNull();
    expect(computedSnapshotForGroup('action', groups, null)).toBeNull();
    expect(
      deriveGroupComputed('field', computedSnapshotForGroup('field', groups, null)).values,
    ).toEqual({});
    expect(
      deriveGroupComputed('action', computedSnapshotForGroup('action', groups, null)).values,
    ).toEqual({});
  });

  it('공유 스냅샷만으로는 입력·버튼 모서리 반경을 채우지 않는다', () => {
    const shared = {
      'border-top-left-radius': '12px',
      height: '44px',
      'margin-bottom': '18px',
    };
    const fieldSnapshot = computedSnapshotForGroup('field', {}, shared);
    expect(fieldSnapshot).toEqual({ height: '44px', 'margin-bottom': '18px' });
    const field = deriveGroupComputed('field', fieldSnapshot);
    expect(field.values).toEqual({ inputHeightPx: 44, gapPx: 18 });
    expect(field.fallbackKeys).toContain('field.inputRadiusPx');

    const actionSnapshot = computedSnapshotForGroup('action', {}, shared);
    expect(actionSnapshot).toEqual({});
    const action = deriveGroupComputed('action', actionSnapshot);
    expect(action.values).toEqual({});
    expect(action.fallbackKeys).toContain('action.buttonRadiusPx');
  });

  it('prefers the assignment snapshot over the current selection snapshot', () => {
    const groups: PlaygroundGroupTargets = { card: groupTarget({ width: '500px' }) };
    const snapshot = computedSnapshotForGroup('card', groups, {
      width: '612px',
      'padding-top': '30px',
    });
    expect(snapshot).toEqual({ width: '500px' });
    const derived = deriveGroupComputed('card', snapshot);
    expect(derived.values).toEqual({ widthPx: 500 });
    expect(derived.fallbackKeys).toEqual([
      'card.paddingPx',
      'card.radiusPx',
      'card.shadow',
      'card.border',
    ]);
  });

  it('treats an empty assignment snapshot as authoritative (all mapped keys fall back)', () => {
    const snapshot = computedSnapshotForGroup(
      'card',
      { card: groupTarget({}) },
      { width: '612px' },
    );
    expect(snapshot).toEqual({});
    const derived = deriveGroupComputed('card', snapshot);
    expect(derived.values).toEqual({});
    expect(derived.fallbackKeys).toEqual([...mappedControlKeysOf('card')]);
  });

  it('clamps numeric values into the catalog range', () => {
    const derived = deriveGroupComputed('card', {
      width: '2000px',
      'padding-top': '-8px',
      'border-top-left-radius': '12.6px',
    });
    expect(derived.values.widthPx).toBe(960);
    expect(derived.values.paddingPx).toBe(0);
    expect(derived.values.radiusPx).toBe(13);
  });

  it('derives border=false from a 0px width without marking it as fallback', () => {
    const derived = deriveGroupComputed('card', { 'border-top-width': '0px' });
    expect(derived.values).toEqual({ border: false });
    expect(derived.fallbackKeys).not.toContain('card.border');
  });

  it('keeps the fallback for an unknown box-shadow value', () => {
    const derived = deriveGroupComputed('card', {
      'box-shadow': 'rgb(1, 2, 3) 1px 1px 1px 0px',
    });
    expect(derived.values).toEqual({});
    expect(derived.fallbackKeys).toContain('card.shadow');
  });
});

describe('applyGroupFallbackKeys', () => {
  it('replaces the group keys in declaration order and is idempotent', () => {
    const derived = deriveGroupComputed('card', { width: '500px', 'border-top-width': '0px' });
    const once = applyGroupFallbackKeys(PLAYGROUND_CONTROL_KEYS, 'card', derived);
    const twice = applyGroupFallbackKeys(once, 'card', derived);
    expect(twice).toEqual(once);
    expect([...once]).toEqual(
      PLAYGROUND_CONTROL_KEYS.filter((key) => key !== 'card.widthPx' && key !== 'card.border'),
    );
  });

  it('removes stale group fallbacks and adds the newly underivable ones', () => {
    const derived = deriveGroupComputed('card', { width: '500px', 'border-top-width': '0px' });
    const next = applyGroupFallbackKeys(['card.widthPx', 'field.labelMode'], 'card', derived);
    expect(next).not.toContain('card.widthPx');
    expect(next).not.toContain('card.border');
    expect(next).toContain('card.paddingPx');
    expect(next).toContain('field.labelMode');
  });
});

describe('groupValuesDiffer', () => {
  const values = DEFAULT_VALUES.card;

  it('reports no difference for equal or empty patches', () => {
    expect(groupValuesDiffer(values, {})).toBe(false);
    expect(groupValuesDiffer(values, { widthPx: values.widthPx })).toBe(false);
    expect(groupValuesDiffer(values, { brandHeader: { ...values.brandHeader } })).toBe(false);
  });

  it('reports a difference for changed scalars and nested properties', () => {
    expect(groupValuesDiffer(values, { widthPx: values.widthPx + 1 })).toBe(true);
    expect(groupValuesDiffer(values, { shadow: 'soft' })).toBe(true);
    expect(
      groupValuesDiffer(values, { brandHeader: { ...values.brandHeader, title: '로그인' } }),
    ).toBe(true);
  });
});
