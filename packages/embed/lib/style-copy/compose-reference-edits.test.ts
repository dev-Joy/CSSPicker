import { describe, expect, it } from 'vitest';
import { covers, createBaseline } from '../diff/baseline';
import type { DraftPatch } from '../edit-store/types';
import { editReducer } from '../edit-store/reducer';
import { INITIAL_EDIT_STATE, draftInputOf, type EditItem } from '../edit-store/types';
import { editPromptOf } from '../plain-controls/generate-edit-prompt';
import { createEditItem } from '../testing/edit-item';
import { composeReferenceEdits, styleReferenceOf } from './compose-reference-edits';

const groups = {
  color: { color: 'red', 'background-color': 'blue' },
  spacing: { 'padding-top': '4px' },
} as const;
const base = { edits: { color: 'green', width: '10' }, units: { width: 'px' } } as const;
const compose = (
  current: Pick<EditItem, 'edits' | 'units'>,
  enabled: readonly ('color' | 'spacing')[],
  direct: readonly string[] = [],
) => composeReferenceEdits({ base, current, groups, direct, enabled });

/** reducer 를 실제로 거친 편집 상태. */
const apply = (item: EditItem, patch: DraftPatch): EditItem => {
  const state = { ...INITIAL_EDIT_STATE, items: [item] };
  const next = editReducer(state, { type: 'draft/update', changeId: item.changeId, patch });
  return next.items[0] as EditItem;
};
const START = createEditItem({ status: 'draft', edits: base.edits, units: base.units });

describe('composeReferenceEdits (INT-20261225-011037 FR-7)', () => {
  it('applies enabled groups after the earlier edits', () => {
    expect(compose(base, ['color', 'spacing']).edits).toEqual({
      color: 'red',
      width: '10',
      'background-color': 'blue',
      'padding-top': '4px',
    });
  });

  it('returns to the earlier edits and units however often groups are toggled (AC-3)', () => {
    let item = START;
    for (const enabled of [
      ['color', 'spacing'],
      ['spacing'],
      ['color'],
      [],
      ['color'],
      [],
    ] as const) {
      item = apply(item, compose(item, enabled));
    }
    expect(item.edits).toEqual(base.edits);
    expect(item.units['width']).toBe('px');
    expect(item.changes.find(({ property }) => property === 'width')?.after).toBe('10px');
  });

  it('clears a leftover unit of a copied property and restores it afterwards', () => {
    const withUnit = { edits: { 'padding-top': '2' }, units: { 'padding-top': 'rem' } } as const;
    const input = { base: withUnit, groups, current: withUnit } as const;
    let item = createEditItem({ status: 'draft', ...withUnit });
    item = apply(item, composeReferenceEdits({ ...input, direct: [], enabled: ['spacing'] }));
    expect(item.changes.find(({ property }) => property === 'padding-top')?.after).toBe('4px');
    item = apply(item, composeReferenceEdits({ ...input, current: item, direct: [], enabled: [] }));
    expect(item.units['padding-top']).toBe('rem');
  });

  it('keeps values the user changed afterwards, also through a shorthand (§7-3)', () => {
    let item = apply(START, compose(START, ['color', 'spacing']));
    item = apply(item, { edits: { color: 'black', padding: '9' }, units: { padding: 'px' } });
    item = apply(item, compose(item, ['spacing'], ['color', 'padding']));
    expect(item.edits).toMatchObject({ color: 'black', padding: '9' });
    expect(item.edits).not.toHaveProperty('padding-top');
    item = apply(item, compose(item, [], ['color', 'padding']));
    expect(item.edits).toEqual({ width: '10', color: 'black', padding: '9' });
    expect(item.units['padding']).toBe('px');
  });

  it('puts a later direct edit after the copied longhand so that it wins', () => {
    const item = createEditItem({
      status: 'draft',
      edits: { padding: '1px', 'padding-top': '4px' },
      styleReference: {
        source: {
          location: null,
          classTokens: [],
          tokens: [],
          previewed: false,
        },
        groups: { spacing: { 'padding-top': '4px' } },
      },
    });
    expect(Object.keys(apply(item, { edits: { padding: '9px' } }).edits)).toEqual([
      'padding-top',
      'padding',
    ]);
  });
});

describe('styleReferenceOf and draftInputOf (FR-13)', () => {
  const styleReference = {
    source: {
      location: null,
      classTokens: ['btn'],
      tokens: [
        { property: 'color', token: 'var(--a)' },
        { property: 'background-color', token: 'var(--b)' },
      ],
      previewed: false,
    },
    groups,
  };

  it('sends only groups and tokens whose copied value is still in the changes', () => {
    const item = apply(createEditItem({ status: 'draft' }), {
      edits: { color: 'red', 'background-color': 'black', 'padding-top': '5px' },
      styleReference,
    });
    expect(draftInputOf(item)).toMatchObject({
      styleReference: {
        location: null,
        groups: ['color'],
        tokens: [{ property: 'color', token: 'var(--a)' }],
      },
    });
  });

  it('omits the field when nothing copied is left or the copy is cancelled (AC-15)', () => {
    let item = apply(createEditItem({ status: 'draft', edits: {}, changes: [] }), {
      edits: { width: '3px' },
      styleReference,
    });
    expect('styleReference' in draftInputOf(item)).toBe(false);
    item = apply(item, { edits: { color: 'red' } });
    expect(styleReferenceOf(item)).not.toBeNull();
    item = apply(item, { styleReference: null });
    expect('styleReference' in item).toBe(false);
  });

  it('never adds the reference path to sourcePathHints', () => {
    const location = { file: 'src/Ref.tsx', line: 1, column: 1, source: 'debugSource' as const };
    const item = apply(createEditItem({ status: 'draft' }), {
      edits: { color: 'red' },
      styleReference: { ...styleReference, source: { ...styleReference.source, location } },
    });
    const input = draftInputOf(item);
    expect(input).toMatchObject({ styleReference: { location } });
    expect(input.sourcePathHints ?? []).not.toContain('src/Ref.tsx');
  });
});

describe('changes of a copied style that overlaps a shorthand', () => {
  const source = { location: null, classTokens: [], tokens: [], previewed: false };
  const itemOf = (
    original: Readonly<Record<string, string>>,
    edits: Readonly<Record<string, string>> = {},
  ): EditItem =>
    apply(
      createEditItem({
        status: 'draft',
        changes: [],
        baseline: createBaseline(
          [],
          Object.entries(original).map(([property, beforeComputed]) => ({
            property,
            beforeComputed,
          })),
        ),
      }),
      { edits },
    );
  const copy = (item: EditItem, copied: EditItem['styleReference']): EditItem =>
    apply(item, {
      ...composeReferenceEdits({
        base: item,
        current: item,
        groups: copied?.groups ?? {},
        direct: [],
        enabled: ['spacing', 'border'],
      }),
      ...(copied === undefined ? {} : { styleReference: copied }),
    });
  const changesOf = (item: EditItem): string[] =>
    item.changes.map(({ property, after }) => `${property}: ${after}`);

  it('keeps a copied value equal to the original when an earlier shorthand would win', () => {
    const item = copy(
      itemOf({ padding: '10px', 'padding-top': '10px', width: '5px' }, { padding: '20px' }),
      { source, groups: { spacing: { 'padding-top': '10px' } } },
    );
    expect(changesOf(item)).toEqual(['padding: 20px', 'padding-top: 10px']);
    expect(draftInputOf(item)).toMatchObject({ styleReference: { groups: ['spacing'] } });
    // 덮을 선언이 없는 원복은 지금처럼 뺀다.
    expect(changesOf(apply(item, { edits: { width: '5px' } }))).toEqual(changesOf(item));
  });

  it('keeps a corner set back to its original value after a copied border-radius', () => {
    let item = copy(itemOf({ 'border-top-left-radius': '4px' }), {
      source,
      groups: { border: { 'border-radius': '12px' } },
    });
    item = apply(item, {
      edits: { 'border-top-left-radius': '4' },
      units: { 'border-top-left-radius': 'px' },
    });
    expect(changesOf(item)).toEqual(['border-radius: 12px', 'border-top-left-radius: 4px']);
  });

  it('drops copied values that a later shorthand covers from the changes and the prompt', () => {
    const copied = copy(itemOf({ padding: '10px', 'padding-top': '10px' }), {
      source,
      groups: { spacing: { 'padding-top': '16px', 'padding-left': '16px' } },
    });
    const item = apply(copied, { edits: { padding: '20' }, units: { padding: 'px' } });
    expect(changesOf(item)).toEqual(['padding: 20px']);
    expect('styleReference' in draftInputOf(item)).toBe(false);
    const prompt = editPromptOf(
      { fileName: null, screenLabel: null, componentName: null },
      item.baseline,
      item.edits,
      {
        changedProperties: new Set(item.changes.map(({ property }) => property)),
        copied: styleReferenceOf(item),
      },
    );
    expect(prompt).toContain('padding: 20px');
    expect(prompt).not.toContain('16px');
    // 원래 값으로 되돌리면 남는 변경이 없다.
    expect(changesOf(apply(copied, { edits: { padding: '10px' } }))).toEqual([]);
  });

  it('does not change the output of items without a copy (AC-15)', () => {
    const item = itemOf(
      { padding: '10px', 'padding-top': '10px' },
      { padding: '20px', 'padding-top': '10px', 'border-top-color': 'red', border: 'none' },
    );
    expect(changesOf(item)).toEqual([
      'padding: 20px',
      // 빼면 위쪽도 20px 이 된다(INT-20261225-011032 FR-3).
      'padding-top: 10px',
      'border-top-color: red',
      'border: none',
    ]);
  });
});

describe('covers', () => {
  it.each([
    ['padding', 'padding-left', true],
    ['border', 'border-top-width', true],
    ['border-top', 'border-top-color', true],
    ['border-color', 'border-top-color', true],
    ['border-radius', 'border-top-left-radius', true],
    ['font', 'line-height', true],
    ['background', 'background-color', true],
    ['border', 'border-radius', false],
    ['border-top', 'border-top-left-radius', false],
    ['border-left', 'border-top-color', false],
    ['border-width', 'border-top-color', false],
    ['transform', 'transform-origin', false],
    ['overflow', 'overflow-wrap', false],
    ['padding-top', 'padding', false],
  ])('%s covers %s: %s', (key, property, expected) => {
    expect(covers(key, property)).toBe(expected);
  });
});
