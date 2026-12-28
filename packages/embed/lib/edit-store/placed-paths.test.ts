import { STYLE_PREVIEW_PROPERTIES } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { referencePatchOf, type CopiedReference } from '../style-copy/compose-reference-edits';
import { patchOfPlainChange } from '../plain-controls/draft-patch';
import { INLINE_PREVIEW_PROPERTY_SET } from '../style-request/dictionary';
import { createEditItem } from '../testing/edit-item';
import { confirmedPatchOf, savedLayoutOf } from './confirmed-patch';
import { editReducer } from './reducer';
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
