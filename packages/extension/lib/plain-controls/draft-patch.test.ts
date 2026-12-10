import { describe, expect, it } from 'vitest';
import { createBaseline } from '../diff/baseline';
import { editReducer } from '../edit-store/reducer';
import { INITIAL_EDIT_STATE } from '../edit-store/types';
import type { DraftPatch, EditItem } from '../edit-store/types';
import type { AuthoredDeclaration } from '../messages/types';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import { hueToHex } from '../playground/hue-to-hex';
import { createEditItem } from '../testing/edit-item';
import { patchOfPlainChange } from './draft-patch';

// AC-4·AC-5 — 컨트롤 변경이 §6.4 표대로 DraftPatch(edits/units)로 변환된다.

const baselineOf = (...declarations: readonly (readonly [string, string])[]) =>
  createBaseline(
    declarations.map(([property, before]): AuthoredDeclaration => ({
      property,
      before,
      beforeComputed: before,
    })),
    [],
  );

/** 실제 reducer 경로(item/update)로 패치를 순차 적용해 최종 EditItem 을 얻는다. */
const applyPatches = (item: EditItem, ...patches: readonly DraftPatch[]): EditItem =>
  patches.reduce<EditItem>((current, patch) => {
    const next = editReducer(
      { ...INITIAL_EDIT_STATE, items: [current] },
      { type: 'item/update', changeId: current.changeId, patch },
    );
    return next.items[0] ?? current;
  }, item);

const changeOf = (item: EditItem, property: string) =>
  item.changes.find((change) => change.property === property);

describe('patchOfPlainChange', () => {
  it('writes px numbers with the px unit', () => {
    expect(patchOfPlainChange('card.widthPx', 480, baselineOf(['width', '430px']))).toEqual({
      edits: { width: '480' },
      units: { width: 'px' },
    });
  });

  it('keeps the baseline property when the shorthand is absent (SD-3)', () => {
    expect(
      patchOfPlainChange('card.radiusPx', 12, baselineOf(['border-top-left-radius', '4px'])),
    ).toEqual({
      edits: { 'border-top-left-radius': '12' },
      units: { 'border-top-left-radius': 'px' },
    });
    expect(patchOfPlainChange('card.radiusPx', 12, baselineOf(['border-radius', '4px']))).toEqual({
      edits: { 'border-radius': '12' },
      units: { 'border-radius': 'px' },
    });
  });

  it('adds the primary candidate when the baseline has no match', () => {
    expect(patchOfPlainChange('field.gapPx', 25, baselineOf(['display', 'flex']))).toEqual({
      edits: { 'margin-bottom': '25' },
      units: { 'margin-bottom': 'px' },
    });
  });

  it('maps the shadow level to its box-shadow value', () => {
    expect(patchOfPlainChange('card.shadow', 'strong', baselineOf(['box-shadow', 'none']))).toEqual(
      {
        edits: { 'box-shadow': SHADOW_VALUE_OF.strong },
      },
    );
  });

  it('maps the border toggle to 1px solid / none', () => {
    expect(patchOfPlainChange('card.border', false, baselineOf(['border', '1px solid']))).toEqual({
      edits: { border: 'none' },
    });
    expect(patchOfPlainChange('card.border', true, baselineOf(['border', 'none']))).toEqual({
      edits: { border: '1px solid' },
    });
  });

  it('writes a valid border-width longhand when the shorthand is absent', () => {
    expect(patchOfPlainChange('card.border', false, baselineOf(['border-width', '1px']))).toEqual({
      edits: { 'border-width': '0' },
    });
    expect(patchOfPlainChange('card.border', true, baselineOf(['border-width', '0px']))).toEqual({
      edits: { 'border-width': '1px' },
    });
  });

  it('maps the full width switch to 100% / auto', () => {
    // width 는 card.widthPx(px) 와 공유하므로 잔존 px 단위를 중화한다(§6.4·D-1).
    expect(
      patchOfPlainChange('action.buttonFullWidth', false, baselineOf(['width', '100%'])),
    ).toEqual({ edits: { width: 'auto' }, units: { width: undefined } });
    expect(
      patchOfPlainChange('action.buttonFullWidth', true, baselineOf(['width', 'auto'])),
    ).toEqual({ edits: { width: '100%' }, units: { width: undefined } });
  });

  it('converts the accent hue to hex without a unit', () => {
    const patch = patchOfPlainChange('action.accentHue', 266, baselineOf(['color', '#000000']));
    expect(patch).toEqual({ edits: { color: '#8c48e5' } });
    expect(patch.units).toBeUndefined();
  });
});

describe('patchOfPlainChange — 공유 속성의 잔존 단위 중화 (D-1)', () => {
  it('keeps 100% verbatim after a px slider wrote the same width property', () => {
    const baseline = baselineOf(['width', '430px']);
    const item = createEditItem({ baseline, changes: [] });

    const next = applyPatches(
      item,
      patchOfPlainChange('card.widthPx', 500, baseline),
      patchOfPlainChange('action.buttonFullWidth', true, baseline),
    );

    expect(next.units['width']).toBeUndefined();
    const change = changeOf(next, 'width');
    expect(change?.after).toBe('100%');
    expect(change?.unit).toBeUndefined();
  });

  it('restores the px unit when the boolean control is followed by the slider', () => {
    const baseline = baselineOf(['width', '430px']);
    const item = createEditItem({ baseline, changes: [] });

    const next = applyPatches(
      item,
      patchOfPlainChange('action.buttonFullWidth', true, baseline),
      patchOfPlainChange('card.widthPx', 500, baseline),
    );

    const change = changeOf(next, 'width');
    expect(change?.after).toBe('500px');
    expect(change?.unit).toBe('px');
  });

  it('leaves shadow·border·hex values untouched by a stale unit', () => {
    const baseline = baselineOf(
      ['box-shadow', 'none'],
      ['border', '1px solid'],
      ['background-color', '#000000'],
    );
    // 방어적 픽스처 — 위 세 속성에 이전 수치 컨트롤의 px 단위가 남아 있는 상태를 가정한다.
    // (실제로는 px 수치 컨트롤과 겹치지 않아 `units` 는 표대로 생략되고, 값이 비수치라
    //  applyUnit 이 null 을 돌려주어 after 문자열이 그대로 유지된다.)
    const item = createEditItem({
      baseline,
      changes: [],
      units: { 'box-shadow': 'px', border: 'px', 'background-color': 'px' },
    });

    const next = applyPatches(
      item,
      patchOfPlainChange('card.shadow', 'strong', baseline),
      patchOfPlainChange('card.border', false, baseline),
      patchOfPlainChange('action.accentHue', 266, baseline),
    );

    expect(changeOf(next, 'box-shadow')?.after).toBe(SHADOW_VALUE_OF.strong);
    expect(changeOf(next, 'border')?.after).toBe('none');
    expect(changeOf(next, 'background-color')?.after).toBe(hueToHex(266));
  });
});

describe('patchOfPlainChange — hex 원복 (D-2)', () => {
  it('keeps the authored hex spelling so returning to the baseline hue is not a change', () => {
    const baseline = baselineOf(['background-color', '#8C48E5']);
    const item = createEditItem({ baseline, changes: [] });

    const patch = patchOfPlainChange('action.accentHue', 266, baseline);
    expect(patch).toEqual({ edits: { 'background-color': '#8C48E5' } });
    expect(applyPatches(item, patch).changes).toEqual([]);

    const moved = applyPatches(item, patchOfPlainChange('action.accentHue', 300, baseline));
    expect(changeOf(moved, 'background-color')?.after).toBe(hueToHex(300));
  });
});
