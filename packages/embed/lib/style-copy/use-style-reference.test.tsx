import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StyleReferencePicker } from '../../components/StyleReferencePicker';
import { createBaseline } from '../diff/baseline';
import { editReducer } from '../edit-store/reducer';
import {
  INITIAL_EDIT_STATE,
  draftInputOf,
  type DraftPatch,
  type EditItem,
} from '../edit-store/types';
import { clearedUnitsOf } from '../plain-controls/draft-patch';
import { createEditItem } from '../testing/edit-item';
import { cleanupDom, render } from '../testing/render';
import { useStyleReference, type StyleReferenceController } from './use-style-reference';

const SUCCESS = {
  ok: true,
  changeId: 'c1',
  groups: { color: { color: 'red' }, spacing: { 'padding-top': '4px' } },
  reference: { location: null, classTokens: [], tokens: [], previewed: false },
  differentKind: false,
};

const setup = (initial = createEditItem({ changeId: 'c1', edits: { color: 'green' } })) => {
  let item: EditItem | null = initial;
  let latest: StyleReferenceController;
  let listener: (message: unknown) => void = () => undefined;
  const sent: { type: string; payload: Record<string, unknown> }[] = [];
  const onStart = vi.fn();
  const updateDraft = (changeId: string, patch: DraftPatch): void => {
    const state = { ...INITIAL_EDIT_STATE, items: item === null ? [] : [item] };
    item = editReducer(state, { type: 'draft/update', changeId, patch }).items[0] ?? null;
  };
  const sendMessage = (message: unknown): Promise<unknown> => {
    sent.push(message as (typeof sent)[number]);
    return Promise.resolve(undefined);
  };
  const subscribe = (next: typeof listener) => {
    listener = next;
    return () => undefined;
  };
  const Harness = () => {
    latest = useStyleReference({ item, sendMessage, subscribe, updateDraft, onStart });
    return <StyleReferencePicker view={latest} />;
  };
  const view = render(<Harness />);
  const refresh = (): void => view.rerender(<Harness />);
  return {
    container: view.container,
    sent,
    onStart,
    item: () => item,
    reset: () => act(() => latest.reset()),
    select: (next: EditItem | null) => {
      item = next;
      refresh();
    },
    edit: (patch: DraftPatch) => {
      updateDraft('c1', patch);
      refresh();
    },
    emit: (payload: unknown, type = 'STYLE_REFERENCE_RESULT') => {
      act(() => listener({ type, payload }));
      refresh();
    },
    click: (selector: string) => {
      act(() => view.container.querySelector<HTMLElement>(selector)?.click());
      refresh();
    },
    status: () => view.container.querySelector('[role="status"]')?.textContent,
    button: () => view.container.querySelector('button')?.textContent,
  };
};

let h: ReturnType<typeof setup>;
beforeEach(() => {
  h = setup();
});
afterEach(cleanupDom);

/** 임의 순서 검사의 시작 seed. 렌더가 많아 한 테스트에 몰면 병렬 실행 때 제한 시간을 넘겨서 나눴다. */
const SEEDS = [
  7, 1794349056, 785884928, 1908113408, 606415104, 1498726912, 1301430528, 1093406464, 1187615488,
  1368418816,
];
const RUNS_PER_SEED = 10;
const box = (index: number): string => `label:nth-of-type(${index}) input`;

describe('useStyleReference and StyleReferencePicker (INT-20261225-011037)', () => {
  it('starts picking with the selected element and stops when pressed again (FR-1·FR-3)', () => {
    expect(h.button()).toBe('다른 요소 스타일 가져오기');
    h.click('button');
    expect(h.onStart).toHaveBeenCalledTimes(1);
    expect(h.sent[0]).toMatchObject({
      type: 'OVERLAY_PICK_MODE',
      payload: {
        enabled: true,
        purpose: 'reference',
        changeId: 'c1',
        targets: { scope: 'instance' },
      },
    });
    expect(h.status()).toBe('기준이 될 요소를 고르세요. Esc로 취소');
    h.click('button');
    expect(h.sent[1]?.payload).toMatchObject({ enabled: false });
    expect(h.status()).toBe('');
    h.emit(SUCCESS);
    expect(h.item()?.edits).toEqual({ color: 'green' });
  });

  it('applies, toggles and cancels the copied groups (AC-2·AC-3·AC-6)', () => {
    h.click('button');
    h.emit(SUCCESS);
    expect(h.container.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(4);
    expect(h.item()?.edits).toEqual({ color: 'red', 'padding-top': '4px' });
    h.click(box(1));
    expect(h.item()?.edits).toEqual({ color: 'green', 'padding-top': '4px' });
    expect(h.item()?.styleReference?.groups).toEqual({ spacing: SUCCESS.groups.spacing });
    h.click(box(3));
    expect(h.item()?.edits).toEqual({ color: 'green' });
    h.click(box(1));
    h.edit({ edits: { color: 'black' } });
    h.click(box(1));
    expect(h.item()?.edits).toEqual({ color: 'black' });
    expect(h.button()).toBe('가져오기 취소');
    h.click('button');
    expect(h.item()?.styleReference).toBeUndefined();
    expect(h.container.querySelector('input')).toBeNull();
  });

  it('explains previewed and different kinds (AC-7·AC-8)', () => {
    h.click('button');
    h.emit({
      ...SUCCESS,
      reference: { ...SUCCESS.reference, previewed: true },
      differentKind: true,
    });
    expect(h.status()).toContain('아직 반영되지 않은 미리보기 값입니다');
    expect(h.status()).toContain('종류가 다른 요소입니다. 필요 없는 묶음은 끄세요');
  });

  it.each([
    ['same-element', '같은 요소입니다'],
    ['not-found', '요소를 찾지 못했습니다'],
  ])('ends with no change on %s', (reason, text) => {
    h.click('button');
    h.emit({ ok: false, changeId: 'c1', reason });
    expect(h.status()).toBe(text);
    expect(h.button()).toBe('다른 요소 스타일 가져오기');
    expect(h.item()?.edits).toEqual({ color: 'green' });
  });

  it('says so when both already look the same (AC-4)', () => {
    h.click('button');
    h.emit({ ...SUCCESS, groups: {} });
    expect(h.status()).toBe('이미 같은 모양입니다');
    expect(h.item()?.styleReference).toBeUndefined();
  });

  it('keeps waiting after hover-wait', () => {
    h.click('button');
    h.emit({ ok: false, changeId: 'c1', reason: 'hover-wait' });
    expect(h.status()).toBe('마우스를 기준 요소에서 떼어 주세요');
    h.emit(SUCCESS);
    expect(h.item()?.edits['color']).toBe('red');
  });

  it('returns to idle on Escape and ignores results of another item', () => {
    h.click('button');
    h.emit({ enabled: false }, 'PICK_STATE');
    expect(h.status()).toBe('');
    h.click('button');
    h.emit({ ...SUCCESS, changeId: 'c2' });
    expect(h.item()?.edits).toEqual({ color: 'green' });
  });

  it('stops picking when the selection changes or another mode starts (§7-4)', () => {
    h.click('button');
    h.select(createEditItem({ changeId: 'c2' }));
    expect(h.sent.at(-1)?.payload).toMatchObject({ enabled: false });
    expect(h.status()).toBe('');
    const count = h.sent.length;
    h.reset();
    expect(h.sent).toHaveLength(count);
    h.click('button');
    h.reset();
    expect(h.sent.at(-1)?.payload).toMatchObject({ enabled: false });
  });
});

/** 비교용 편집 상태. edits 는 순서까지 본다. */
const stateOf = (item: EditItem | null) => ({
  edits: Object.entries(item?.edits ?? {}),
  units: Object.entries(item?.units ?? {})
    .filter(([, unit]) => unit !== undefined)
    .sort(),
  changes: item?.changes,
  styleReference: item?.styleReference,
});

/** 요청문으로 확정한 선언의 patch(InspectorPanel onConfirmDeclarations 와 같다). */
const confirmOf = (property: string, value: string): DraftPatch => ({
  edits: { [property]: value },
  units: clearedUnitsOf(property) ?? {},
  appendEdits: true,
});

describe('earlier edits and Raw CSS', () => {
  const NOTICE = 'Raw CSS에 적은 속성은 Raw CSS 값이 적용됩니다';

  it('sends the changed properties with the request', () => {
    h.click('button');
    expect(h.sent[0]?.payload).toMatchObject({ edited: ['color'] });
  });

  it('explains while Raw CSS covers an enabled copied property', () => {
    h.edit({ rawCss: 'COLOR: blue; padding: 1px' });
    h.click('button');
    h.emit(SUCCESS);
    expect(h.status()).toBe(NOTICE);
    h.click(box(3));
    expect(h.status()).toBe(NOTICE);
    h.click(box(1));
    expect(h.status()).toBe('');
    h.click(box(3));
    expect(h.status()).toBe(NOTICE);
    h.edit({ rawCss: 'margin: 1px; /* padding: 1px */ background-color: red' });
    expect(h.status()).toBe('');
    h.edit({ rawCss: 'padding: 1px' });
    expect(h.status()).toBe(NOTICE);
    h.edit({ rawCss: '' });
    expect(h.status()).toBe('');
  });

  it('explains a Raw CSS corner of a copied border-radius after the other messages', () => {
    h.edit({ rawCss: 'border-top-left-radius: 1px' });
    h.click('button');
    h.emit({
      ...SUCCESS,
      groups: { border: { 'border-radius': '9px' } },
      differentKind: true,
    });
    expect(h.status()).toBe(`종류가 다른 요소입니다. 필요 없는 묶음은 끄세요${NOTICE}`);
    h.click('button');
    expect(h.status()).toBe('');
  });
});

describe('copying again into an item that already has a copy (FR-7·FR-13)', () => {
  const baseline = createBaseline(
    [],
    [
      { property: 'padding', beforeComputed: '10px' },
      { property: 'padding-top', beforeComputed: '10px' },
    ],
  );
  const FIRST = {
    ...SUCCESS,
    groups: { color: { color: 'red' }, spacing: { 'padding-top': '10px' } },
    reference: {
      ...SUCCESS.reference,
      selector: '#first',
      tokens: [{ property: 'color', token: 'var(--first)' }],
    },
  };
  const SECOND = {
    ...SUCCESS,
    groups: { color: { color: 'blue' }, spacing: { 'padding-top': '3px' } },
    reference: { ...SUCCESS.reference, selector: '#second' },
  };
  /** 다른 항목에서 가져오기를 시작했다가 돌아온다. */
  const visitOther = (): void => {
    const item = h.item();
    h.select(createEditItem({ changeId: 'c2' }));
    h.click('button');
    h.select(item);
  };
  beforeEach(() => {
    h.select(createEditItem({ changeId: 'c1', edits: { padding: '20px' }, changes: [], baseline }));
    h.click('button');
    h.emit(FIRST);
    h.edit(confirmOf('font-size', '9px'));
  });

  it('returns to the first copy when the second one is cancelled', () => {
    const before = stateOf(h.item());
    visitOther();
    expect(h.button()).toBe('다른 요소 스타일 가져오기');
    h.click('button');
    h.emit(SECOND);
    expect(h.item()?.edits).toMatchObject({ color: 'blue', 'padding-top': '3px' });
    expect(h.item()?.styleReference?.source.selector).toBe('#second');
    h.click('button');
    expect(stateOf(h.item())).toEqual(before);
    expect(draftInputOf(h.item() as EditItem)).toMatchObject({
      styleReference: {
        selector: '#first',
        groups: ['color', 'spacing'],
        tokens: [{ property: 'color', token: 'var(--first)' }],
      },
    });
  });

  it('sends the first reference while every group of the second copy is off', () => {
    visitOther();
    h.click('button');
    h.emit(SECOND);
    h.click(box(1));
    h.click(box(3));
    const sent = () => draftInputOf(h.item() as EditItem);
    expect(sent()).toMatchObject({
      styleReference: { selector: '#first', groups: ['color', 'spacing'] },
    });
    h.click(box(1));
    expect(sent()).toMatchObject({ styleReference: { selector: '#second', groups: ['color'] } });
  });

  it('keeps values edited directly after the second copy and records both (§7-3)', () => {
    visitOther();
    h.click('button');
    h.emit(SECOND);
    h.edit(confirmOf('color', 'green'));
    h.click('button');
    expect(Object.entries(h.item()?.edits ?? {})).toEqual([
      ['padding', '20px'],
      ['padding-top', '10px'],
      ['font-size', '9px'],
      ['color', 'green'],
    ]);
    expect(h.item()?.styleReference).toMatchObject({
      source: { selector: '#first' },
      direct: ['font-size', 'color'],
    });
  });
});

describe('direct edits after copying (FR-7·§7-3)', () => {
  const start = (edits: Record<string, string>, groups: Record<string, Record<string, string>>) => {
    h.select(createEditItem({ changeId: 'c1', edits, changes: [] }));
    h.click('button');
    h.emit({ ...SUCCESS, groups: { color: { color: 'red' }, ...groups } });
  };

  it.each([
    ['padding', '20px', { spacing: { 'padding-top': '6px', 'padding-right': '30px' } }, 3],
    ['border', '2px solid red', { border: { 'border-top-width': '6px' } }, 4],
    ['border-width', '2px', { border: { 'border-top-width': '6px' } }, 4],
    ['border-color', 'red', { border: { 'border-left-color': 'blue' } }, 4],
    ['border-radius', '8px', { border: { 'border-radius': '3px' } }, 4],
  ])('keeps %s confirmed again with its earlier value', (property, value, groups, own) => {
    start({ [property]: value }, groups);
    h.edit(confirmOf(property, value));
    const effective = (): string[] =>
      (h.item()?.changes ?? [])
        .filter((change) => change.property !== 'color')
        .map((change) => `${change.property}: ${change.after}`);
    expect(effective()).toEqual([`${property}: ${value}`]);
    // 관계없는 색 묶음, 자기 묶음을 끄고 켜기를 거쳐도 그대로다.
    for (const index of [1, own, 1, own]) {
      h.click(box(index));
      expect(effective()).toEqual([`${property}: ${value}`]);
    }
  });

  it('keeps a copied value the user confirmed when its group is turned off', () => {
    start({}, { spacing: { 'padding-top': '6px' } });
    h.edit(confirmOf('padding-top', '6px'));
    h.click(box(3));
    expect(h.item()?.edits).toMatchObject({ 'padding-top': '6px' });
  });

  it.each(SEEDS)('shows direct, copied, then earlier edits in any order (seed %i)', (start) => {
    const SIDES = ['top', 'right', 'bottom', 'left'];
    const PARTS = ['width', 'style', 'color'];
    const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'].map(
      (corner) => `border-${corner}-radius`,
    );
    const PADDINGS = SIDES.map((side) => `padding-${side}`);
    const BORDERS = SIDES.flatMap((side) => PARTS.map((part) => `border-${side}-${part}`));
    const longhandsOf = (property: string, value: string): [string, string][] => {
      if (property === 'padding') return PADDINGS.map((name) => [name, value]);
      if (property === 'border-radius') return CORNERS.map((name) => [name, value]);
      if (property === 'border') {
        return BORDERS.map((name, index) => [name, value.split(' ')[index % 3] as string]);
      }
      const part = /^border-(width|style|color)$/.exec(property)?.[1];
      return part === undefined
        ? [[property, value]]
        : SIDES.map((side) => [`border-${side}-${part}`, value]);
    };
    const ORIGINAL: Record<string, string> = {
      color: 'black',
      padding: '10px',
      border: '1px solid black',
      'border-width': '1px',
      'border-color': 'black',
      'border-radius': '4px',
    };
    const expand = (entries: readonly (readonly [string, string])[]) =>
      Object.fromEntries(entries.flatMap(([property, value]) => longhandsOf(property, value)));
    const original = expand(Object.entries(ORIGINAL));
    const baseline = createBaseline(
      [],
      Object.entries({ ...ORIGINAL, ...original }).map(([property, beforeComputed]) => ({
        property,
        beforeComputed,
      })),
    );
    const LENGTHS = ['1', '4', '10', '20'];
    const COLORS = ['black', 'red', 'blue'];
    let seed = start;
    const pick = <T,>(values: readonly T[]): T => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      return values[Math.floor((seed / 2_147_483_648) * values.length)] as T;
    };
    const valueOf = (property: string): string =>
      property === 'border'
        ? `${pick(LENGTHS)}px solid ${pick(COLORS)}`
        : property.endsWith('color')
          ? pick(COLORS)
          : `${pick(LENGTHS)}px`;
    const EDITABLE = [
      ...Object.keys(ORIGINAL),
      'padding-top',
      'padding-left',
      'border-top-width',
      'border-top-left-radius',
    ];
    const GROUPS = { color: ['color'], spacing: PADDINGS, border: [...BORDERS, 'border-radius'] };

    for (let run = 0; run < RUNS_PER_SEED; run += 1) {
      cleanupDom();
      h = setup(createEditItem({ changeId: 'c1', edits: {}, changes: [], baseline }));
      let base = original;
      let direct: Record<string, string> = {};
      let copied: Record<string, Record<string, string>> | null = null;
      let enabled: string[] = [];
      let beforeCopy = stateOf(h.item());
      let other = createEditItem({ changeId: 'c2' });
      const expected = (): Record<string, string> => ({
        ...base,
        ...expand(enabled.flatMap((group) => Object.entries(copied?.[group] ?? {}))),
        ...direct,
      });
      const editsOf = (): [string, string][] => {
        const { edits, units } = h.item() as EditItem;
        return Object.entries(edits).map(([name, value]) => [name, value + (units[name] ?? '')]);
      };
      const log: string[] = [];
      for (let step = 0; step < 12; step += 1) {
        const action = pick([
          'edit',
          'edit',
          'copy',
          'toggle',
          'toggle',
          'toggle',
          'cancel',
          'visit',
        ]);
        if (action === 'edit') {
          const property = pick(EDITABLE);
          const value = valueOf(property);
          const slider = /^\d+px$/.test(value) && pick([true, false]);
          log.push(`${slider ? 'slider' : 'confirm'} ${property}: ${value}`);
          h.edit(
            slider
              ? { edits: { [property]: value.slice(0, -2) }, units: { [property]: 'px' } }
              : confirmOf(property, value),
          );
          if (copied === null) {
            // 가져오지 않은 항목의 순서 규칙은 이 기능의 대상이 아니다(AC-15).
            base = { ...original, ...expand(editsOf()) };
          } else {
            direct = { ...direct, ...expand([[property, value]]) };
          }
        } else if (action === 'copy' && copied === null) {
          const now = expected();
          const groups: Record<string, Record<string, string>> = {};
          for (const [group, properties] of Object.entries(GROUPS)) {
            for (const property of properties) {
              if (property.endsWith('style')) continue;
              const value = valueOf(property);
              if (longhandsOf(property, value).some(([name]) => now[name] !== value)) {
                (groups[group] ??= {})[property] = value;
              }
            }
          }
          if (Object.keys(groups).length === 0) continue;
          log.push(`copy ${JSON.stringify(groups)}`);
          beforeCopy = stateOf(h.item());
          h.click('button');
          h.emit({
            ...SUCCESS,
            groups,
            reference: { ...SUCCESS.reference, selector: `#s${step}` },
          });
          copied = groups;
          enabled = Object.keys(GROUPS);
        } else if (action === 'toggle' && copied !== null) {
          const group = pick(Object.keys(GROUPS));
          log.push(`toggle ${group}`);
          h.click(box({ color: 1, spacing: 3, border: 4 }[group] as number));
          enabled = enabled.includes(group)
            ? enabled.filter((other) => other !== group)
            : [...enabled, group];
        } else if (action === 'cancel' && copied !== null) {
          log.push('cancel');
          const added = h.item()?.styleReference?.direct ?? [];
          h.click('button');
          const { styleReference: prior } = beforeCopy;
          if (added.length === 0) {
            expect(stateOf(h.item()), log.join('\n')).toEqual(beforeCopy);
          } else {
            const kept = (prior?.direct ?? []).filter((property) => !added.includes(property));
            expect(h.item()?.styleReference, log.join('\n')).toEqual(
              prior && { ...prior, direct: [...kept, ...added] },
            );
          }
          base = { ...base, ...direct };
          [copied, enabled, direct] = [null, [], {}];
        } else if (action === 'visit') {
          // 다른 항목에서 가져오기를 시작하거나 마치고 돌아오면, 지금 값이 다음 가져오기의 이전 편집이다.
          const item = h.item();
          const before = stateOf(item);
          const finish = pick([true, false]);
          log.push(`visit ${finish}`);
          h.select(other);
          if (h.button() !== '다른 요소 스타일 가져오기') h.click('button');
          h.click('button');
          if (finish) h.emit({ ...SUCCESS, changeId: 'c2' });
          other = h.item() as EditItem;
          h.select(item);
          expect(stateOf(h.item()), log.join('\n')).toEqual(before);
          base = expected();
          [copied, enabled, direct] = [null, [], {}];
        }
        // 취소한 뒤에는 원래 값과 같은 편집이 기존처럼 전송에서 빠지므로 편집 값으로 본다.
        const shown =
          copied === null
            ? editsOf()
            : (h.item()?.changes ?? []).map(({ property, after }) => [property, after] as const);
        expect({ ...original, ...expand(shown) }, log.join('\n')).toEqual(expected());
      }
    }
  });
});
