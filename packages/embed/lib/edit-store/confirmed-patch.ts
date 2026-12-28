import {
  LAYOUT_BOX_PROPERTIES,
  SELF_LAYOUT_PROPERTIES,
  type LayoutAxis,
  type LayoutDeclaration,
} from '../layout/resolve-layout';
import { PLACEMENT_PROPERTIES, confirmedLayoutOf } from '../layout/resolve-self-layout';
import type { SavedLayout } from '../messages/types';
import { clearedUnitsOf } from '../plain-controls/draft-patch';
import {
  withoutLocallyCovered,
  type StyleDeclarationLike,
} from '../style-request/llm-declarations';
import type { DraftPatch, EditItem } from './types';

/** 확정할 때 선택 요소에 저장할 선언. 미리보기와 같이 AI 값, 직접 적은 값, 배치 순서로 뒤가 이긴다. */
export const confirmedDeclarationsOf = <T extends StyleDeclarationLike>(
  typed: readonly T[],
  layout: readonly LayoutDeclaration[] = [],
  llm: readonly T[] = [],
): readonly (T | LayoutDeclaration)[] => {
  const local = [...typed, ...confirmedLayoutOf(layout)];
  return [...withoutLocallyCovered(llm, local), ...local];
};

/** 자연어 미리보기를 확정한 선언을 편집 항목에 합칠 patch 로 바꾼다. */
export const confirmedPatchOf = (
  declarations: readonly (StyleDeclarationLike & { readonly axis?: LayoutAxis })[],
  parent?: NonNullable<DraftPatch['parent']>,
): DraftPatch => {
  const edits: Record<string, string> = {};
  const placed: Record<string, LayoutAxis> = {};
  let units: DraftPatch['units'] = {};
  for (const { property, value, axis } of declarations) {
    // 나중에 확정한 속성이 뒤에 와야 shorthand 와 겹칠 때 이긴다.
    delete edits[property];
    delete placed[property];
    edits[property] = value;
    if (axis !== undefined) {
      placed[property] = axis;
    }
    // 컨트롤이 남긴 px 단위가 확정값(100% 등)을 다시 변환하지 않게 한다.
    units = { ...units, ...clearedUnitsOf(property) };
  }
  return { edits, units, placed, appendEdits: true, ...(parent === undefined ? {} : { parent }) };
};

/** 다음 배치를 계산할 때 함께 볼 저장값(INT-20261225-011033). */
export const savedLayoutOf = ({
  changes,
  parentChange,
  placed = {},
}: Pick<EditItem, 'changes' | 'parentChange' | 'placed'>): SavedLayout | undefined => {
  const pick = (entries: EditItem['changes'], names: readonly string[]) =>
    entries
      .filter(({ property }) => names.includes(property))
      .map(({ property, after }) => ({ property, value: after }));
  const self = pick(changes, [
    ...['margin', 'place-self', 'flex-grow', 'flex-shrink', 'flex-basis'],
    ...PLACEMENT_PROPERTIES,
    ...SELF_LAYOUT_PROPERTIES,
  ]);
  const parent = pick(parentChange?.changes ?? [], ['gap', ...LAYOUT_BOX_PROPERTIES]);
  return self.length + parent.length === 0 ? undefined : { self, parent, placed };
};
