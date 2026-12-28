import { STYLE_PREVIEW_PROPERTIES } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { referencePatchOf, type CopiedReference } from '../style-copy/compose-reference-edits';
import { patchOfPlainChange } from '../plain-controls/draft-patch';
import { INLINE_PREVIEW_PROPERTY_SET } from '../style-request/dictionary';
import { createBaseline } from '../diff/baseline';
import { createEditItem, testReactTarget, testStyleContext } from '../testing/edit-item';
import { confirmedPatchOf, savedLayoutOf, savedLayoutStepsOf } from './confirmed-patch';
import { editReducer } from './reducer';
import { placeOf } from './selectors';
import { INITIAL_EDIT_STATE, type DraftPatch, type EditAction, type EditItem } from './types';

// INT-20261225-011033 — `edits` 를 바꾸는 모든 경로에서 밀기 기록(`placed`)이 값과 함께 유지·제거되는지 본다.
// 다시 보내기는 provider.test.tsx 에서 본다.

const reduce = (item: EditItem, action: EditAction): EditItem | undefined =>
  editReducer({ ...INITIAL_EDIT_STATE, items: [item] }, action).items[0];
const update = (item: EditItem, patch: DraftPatch): EditItem =>
  reduce(item, { type: 'draft/update', changeId: item.changeId, patch }) as EditItem;

const PUSHED = update(
  createEditItem({ changes: [] }),
  confirmedPatchOf([
    { property: 'margin-left', value: 'auto', axis: 'horizontal' },
    { property: 'align-self', value: 'flex-end', axis: 'vertical' },
  ]),
);
const BOTH = { 'margin-left': 'horizontal', 'align-self': 'vertical' };
const ONLY_ALIGN = { 'align-self': 'vertical' };

const copyFrom = ({ edits, units, styleReference }: EditItem): CopiedReference => ({
  groups: { color: { color: 'red' }, spacing: { 'padding-left': '30px' } },
  reference: { location: null, classTokens: [], selector: '#ref', tokens: [], previewed: false },
  base: { edits, units, styleReference },
  enabled: null,
});
const copy = (item: EditItem) => {
  const copied = copyFrom(item);
  return {
    copied: { ...copied, enabled: ['color', 'spacing'] } as const,
    item: update(item, referencePatchOf(copied, item, ['color', 'spacing'])),
  };
};

describe('밀기 기록은 값이 그대로일 때만 남는다', () => {
  it('밀기를 확정하면 방향을 기록한다', () => {
    expect(PUSHED.placed).toEqual(BOTH);
    expect(savedLayoutOf(PUSHED)?.placed).toEqual(BOTH);
  });

  it.each<[string, DraftPatch, Readonly<Record<string, string>>]>([
    ['다른 속성을 컨트롤로 고침', patchOfPlainChange('card.shadow', 'medium', new Map()), BOTH],
    ['다른 속성을 토큰으로 바꿈', { edits: { color: 'var(--primary)' } }, BOTH],
    ['단위만 바꿈', { units: { width: 'rem' } }, BOTH],
    ['메모', { note: '메모' }, BOTH],
    ['Raw CSS', { rawCss: 'margin-left: 1px' }, BOTH],
    ['부모 배치 되돌리기', { parent: null }, BOTH],
    ['다른 값을 직접 적음', { edits: { 'margin-left': '10px' } }, ONLY_ALIGN],
    ['같은 값을 직접 적음', { edits: { 'margin-left': 'auto' } }, ONLY_ALIGN],
    ['토큰을 직접 적음', { edits: { 'margin-left': 'var(--gap)' } }, ONLY_ALIGN],
    ['값을 지움', { edits: { 'margin-left': '' } }, ONLY_ALIGN],
    [
      '밀기가 아닌 문장을 확정함',
      confirmedPatchOf([{ property: 'margin-left', value: '10px' }]),
      ONLY_ALIGN,
    ],
    [
      '같은 방향으로 다시 밀음',
      confirmedPatchOf([{ property: 'margin-left', value: 'auto', axis: 'horizontal' }]),
      BOTH,
    ],
  ])('%s', (_name, patch, placed) => {
    expect(update(PUSHED, patch).placed).toEqual(placed);
  });

  // 배치가 넣는 모든 속성과 그것을 덮는 단축 속성. 뒤에 적으면 앞의 밀기는 듣지 않는다.
  it.each([
    ['margin', '10px', ['margin-left', 'margin-right', 'margin-top', 'margin-bottom']],
    ['place-self', 'center', ['align-self', 'justify-self']],
  ])('뒤에 적은 %s 가 덮은 밀기는 값과 기록을 함께 지운다', (shorthand, value, covered) => {
    const names = [
      ...['margin-left', 'margin-right', 'margin-top', 'margin-bottom'],
      ...['align-self', 'justify-self'],
    ];
    const pushed = update(
      createEditItem({ changes: [] }),
      confirmedPatchOf(
        names.map((property) => ({
          property,
          value: property.startsWith('margin') ? 'auto' : 'end',
          axis: 'horizontal' as const,
        })),
      ),
    );
    const typed = confirmedPatchOf([{ property: shorthand, value }]);
    const kept = names.filter((name) => !covered.includes(name));
    const next = update(pushed, typed);
    expect(Object.keys(next.placed ?? {})).toEqual(kept);
    expect(Object.keys(next.edits)).toEqual([...kept, shorthand]);
    // 가져온 뒤에 적고 취소해도 되살아나지 않는다.
    const { copied, item } = copy(pushed);
    const after = update(item, typed);
    const cancelled = update(after, referencePatchOf(copied, after, null));
    expect(Object.keys(cancelled.edits)).toEqual([...kept, shorthand]);
    // 먼저 적은 단축 속성은 뒤의 밀기를 덮지 않는다.
    const pushedLater = update(
      update(createEditItem({ changes: [] }), typed),
      confirmedPatchOf([{ property: covered[0] ?? '', value: 'auto', axis: 'horizontal' }]),
    );
    expect(Object.keys(pushedLater.placed ?? {})).toEqual([covered[0]]);
  });

  it.each(['margin-inline', 'margin-block', 'margin-inline-start', 'grid-area', 'inset'])(
    '%s 는 요청문과 AI 어느 쪽으로도 편집에 들어올 수 없다',
    (property) => {
      expect(INLINE_PREVIEW_PROPERTY_SET.has(property)).toBe(false);
      expect(STYLE_PREVIEW_PROPERTIES).not.toContain(property);
    },
  );

  it('가져오기·묶음 끄기·다시 가져오기·취소를 거쳐도 남는다', () => {
    const first = copy(PUSHED);
    expect(first.item.placed).toEqual(BOTH);
    const off = update(first.item, referencePatchOf(first.copied, first.item, ['color']));
    expect(off.placed).toEqual(BOTH);
    const second = copy(off);
    expect(second.item.placed).toEqual(BOTH);
    const back = update(second.item, referencePatchOf(second.copied, second.item, null));
    const cancelled = update(back, referencePatchOf(first.copied, back, null));
    expect(cancelled.placed).toEqual(BOTH);
    expect(cancelled.edits).toEqual(PUSHED.edits);
    expect(cancelled.layoutEdits).toEqual(PUSHED.layoutEdits);
  });

  it('가져온 뒤 직접 적은 값은 취소해도 밀기로 되살아나지 않는다', () => {
    const { copied, item } = copy(PUSHED);
    const typed = update(item, { edits: { 'margin-left': 'auto' } });
    expect(typed.placed).toEqual(ONLY_ALIGN);
    const cancelled = update(typed, referencePatchOf(copied, typed, null));
    expect(cancelled.edits['margin-left']).toBe('auto');
    expect(cancelled.placed).toEqual(ONLY_ALIGN);
  });

  it.each<[string, EditAction]>([
    [
      '재동기화에서 모르는 항목',
      {
        type: 'sync/resolved',
        resolved: { appliedIds: [], skipped: [], unknownIds: ['server-1'] },
      } as unknown as EditAction,
    ],
    ['미리보기 끄기', { type: 'item/togglePreview', changeId: PUSHED.changeId, enabled: false }],
  ])('%s: 값과 기록을 그대로 둔다', (_name, action) => {
    const item = { ...PUSHED, serverId: 'server-1' };
    const next = reduce(item, action);
    expect(next?.previewEnabled).toBe(false);
    expect(next?.edits).toBe(item.edits);
    expect(next?.placed).toBe(item.placed);
  });

  it.each<[string, EditAction]>([
    ['개별 변경 삭제', { type: 'item/remove', changeId: PUSHED.changeId }],
    ['Reset', { type: 'draft/resetTab', tabId: PUSHED.tabId }],
  ])('%s: 기록도 항목과 함께 사라진다', (_name, action) => {
    expect(reduce(PUSHED, action)).toBeUndefined();
  });
});

describe('savedLayoutOf', () => {
  it('선택 요소 안쪽의 배치는 자리로 보지 않는다 (INT-20261225-011034 AC-22)', () => {
    const item = update(
      createEditItem({ changes: [] }),
      confirmedPatchOf([
        { property: 'display', value: 'flex' },
        { property: 'gap', value: '10px' },
      ]),
    );
    expect(savedLayoutOf(item)).toBeUndefined();
    expect(savedLayoutOf(createEditItem())).toBeUndefined();
  });
});

describe('savedLayoutStepsOf (INT-20261225-011034 FR-13)', () => {
  const at = (slotSelector: string) => ({ ...testReactTarget, slotSelector });
  const diff = (property: string, after: string): EditItem['changes'][number] => ({
    property,
    before: null,
    beforeComputed: '',
    after,
  });
  const parentTarget = { reactTarget: at('box'), baseline: createBaseline([], []) };
  const COLUMN = [{ property: 'flex-direction', value: 'column' }];
  const column = [diff('flex-direction', 'column')];
  const viewport = { maxWidth: 480 };
  const itemOf = (changeId: string, extra: Partial<EditItem> = {}): EditItem =>
    createEditItem({ changeId, reactTarget: at('one'), parentTarget, changes: [], ...extra });
  const requestOf = (
    target: 'self' | 'parent',
    declarations = COLUMN,
  ): NonNullable<EditItem['structuredRequests']>[number] => ({
    kind: 'responsive',
    text: '세로로',
    target,
    viewport,
    declarations,
  });
  const CURRENT = itemOf('now');
  const stepsWith = (...others: readonly EditItem[]) =>
    savedLayoutStepsOf(CURRENT, [...others, CURRENT]);
  const parentChange = { reactTarget: at('box'), affectedCount: 2, changes: column };

  it.each<[string, Partial<EditItem>, ReturnType<typeof savedLayoutStepsOf>]>([
    ['선택 요소의 값', { changes: column }, [{ self: COLUMN, parent: [] }]],
    ['부모의 값', { parentChange }, [{ self: [], parent: COLUMN }]],
    [
      '선택 요소의 요청',
      { structuredRequests: [requestOf('self')] },
      [{ self: COLUMN, parent: [], viewport }],
    ],
    [
      '부모의 요청',
      { structuredRequests: [requestOf('parent')] },
      [{ self: [], parent: COLUMN, viewport }],
    ],
    [
      '부모를 직접 고른 항목',
      { reactTarget: at('box'), parentTarget: undefined, changes: column } as Partial<EditItem>,
      [{ self: [], parent: COLUMN }],
    ],
    ['형제가 바꾼 부모', { reactTarget: at('two'), parentChange }, [{ self: [], parent: COLUMN }]],
    ['형제 자신', { reactTarget: at('two'), changes: column }, []],
    [
      '미리보기를 끈 항목',
      { changes: column, previewEnabled: false },
      [{ self: COLUMN, parent: [] }],
    ],
    [
      '재검증으로 위치가 바뀐 항목',
      { pickedPlace: placeOf(CURRENT), reactTarget: at('moved'), changes: column },
      [{ self: COLUMN, parent: [] }],
    ],
    [
      'hover 항목은 부모 값만',
      {
        styleContext: { ...testStyleContext, pseudoState: 'hover' },
        changes: column,
        parentChange,
      },
      [{ self: [], parent: COLUMN }],
    ],
    ['배치가 아닌 값', { changes: [diff('color', 'red')] }, []],
    [
      '숨기는 요청',
      { structuredRequests: [requestOf('self', [{ property: 'display', value: 'none' }])] },
      [],
    ],
    [
      '화면 크기가 없는 요청',
      { structuredRequests: [{ kind: 'pin-scroll', text: '위에 고정', declarations: [] }] },
      [],
    ],
    ['적용 완료', { status: 'applied', changes: column }, []],
    ['건너뜀', { status: 'skipped', changes: column }, []],
    ['서버가 모르는 항목', { unknownAfterSync: true, previewEnabled: false, changes: column }, []],
    ['이동 항목', { kind: 'dom_move', changes: column }, []],
    ['되돌린 항목', { hiddenByUndo: true, changes: column }, []],
    ['다른 탭', { tabId: 999, changes: column }, []],
    [
      '직접 적은 CSS 는 값 뒤에 온다',
      {
        changes: [diff('flex-direction', 'row')],
        rawCss: 'color: red; FLEX-DIRECTION: column !important',
      },
      [{ self: [{ property: 'flex-direction', value: 'row' }, ...COLUMN], parent: [] }],
    ],
    ['꺼 둔 직접 적은 CSS', { rawCss: 'flex-direction: column', previewEnabled: false }, []],
    ['규칙을 벗어나는 직접 적은 CSS', { rawCss: 'flex-direction: column; }' }, []],
    [
      'hover 항목의 직접 적은 CSS',
      {
        styleContext: { ...testStyleContext, pseudoState: 'hover' },
        rawCss: 'flex-direction: column',
      },
      [],
    ],
  ])('%s', (_name, extra, expected) => {
    expect(stepsWith(itemOf('other', extra))).toEqual(expected);
  });

  it('만든 순서를 지키고 현재 항목의 요청은 뺀다', () => {
    const now = itemOf('now', { changes: column, structuredRequests: [requestOf('parent')] });
    const row = itemOf('later', { changes: [diff('flex-direction', 'row')] });
    expect(savedLayoutStepsOf(now, [now, row])).toEqual([
      { self: COLUMN, parent: [] },
      { self: [{ property: 'flex-direction', value: 'row' }], parent: [] },
    ]);
  });

  describe('소스 위치가 없는 요소', () => {
    const LOST: EditItem['reactTarget'] = {
      ...testReactTarget,
      location: { file: '', line: 1, column: 1, source: 'unresolved' },
    };
    const place = (selector: string, documentPath: string, reactTarget = LOST) => ({
      reactTarget,
      documentTarget: {
        kind: 'single-html' as const,
        documentPath,
        selector,
        selectorUnique: true,
        matchCount: 1,
        classTokens: [],
        styleRules: [],
      },
    });
    const pageItem = (changeId: string, path: string, extra: Partial<EditItem> = {}): EditItem =>
      createEditItem({
        changeId,
        ...place('button.ok', path),
        parentTarget: { ...place('.actions', path), baseline: createBaseline([], []) },
        changes: column,
        parentChange: { ...place('.actions', path), affectedCount: 2, changes: column },
        ...extra,
      });
    const now = pageItem('now', '/settings', {
      changes: [],
      parentChange: undefined,
    } as Partial<EditItem>);
    const both = [{ self: COLUMN, parent: COLUMN }];

    it('화면 주소가 같을 때만 같은 요소로 본다', () => {
      expect(savedLayoutStepsOf(now, [pageItem('old', '/settings')])).toEqual(both);
      expect(savedLayoutStepsOf(now, [pageItem('old', '/login')])).toEqual([]);
    });

    it('재검증으로 소스 위치를 찾은 항목도 고른 화면을 본다', () => {
      const found = { pickedPlace: placeOf(now), reactTarget: testReactTarget };
      expect(savedLayoutStepsOf(now, [pageItem('old', '/settings', found)])).toEqual(both);
      expect(savedLayoutStepsOf(now, [pageItem('old', '/login', found)])).toEqual([]);
    });

    it('소스 위치가 있으면 화면 주소를 보지 않는다', () => {
      const located = (changeId: string, path: string) =>
        pageItem(changeId, path, {
          ...place('button.ok', path, testReactTarget),
          parentTarget: {
            ...place('.actions', path, at('box')),
            baseline: createBaseline([], []),
          },
        });
      expect(savedLayoutStepsOf(located('now', '/settings'), [located('old', '/login')])).toEqual(
        both,
      );
    });
  });
});
