import { parseRawDeclarations, validateRawCss } from '../diff/raw-css';
import {
  LAYOUT_BOX_PROPERTIES,
  SELF_LAYOUT_PROPERTIES,
  type LayoutAxis,
  type LayoutDeclaration,
} from '../layout/resolve-layout';
import { PLACEMENT_PROPERTIES, confirmedLayoutOf } from '../layout/resolve-self-layout';
import type { SavedLayout, SavedLayoutStep } from '../messages/types';
import { clearedUnitsOf } from '../plain-controls/draft-patch';
import {
  withoutLocallyCovered,
  type StyleDeclarationLike,
} from '../style-request/llm-declarations';
import { isPreviewGone, placeOf, type Placed } from './selectors';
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

/** 같은 변수라도 자리마다 색이 다를 수 있어 속성까지 함께 적는다. */
export const tokenKeyOf = (property: string, value: string): string => `${property}: ${value}`;

/** 자연어 미리보기를 확정한 선언을 편집 항목에 합칠 patch 로 바꾼다. */
export const confirmedPatchOf = (
  declarations: readonly (StyleDeclarationLike & {
    readonly axis?: LayoutAxis;
    readonly tokenValue?: string;
  })[],
  parent?: NonNullable<DraftPatch['parent']>,
): DraftPatch => {
  const edits: Record<string, string> = {};
  const placed: Record<string, LayoutAxis> = {};
  const tokenValues: Record<string, string> = {};
  let units: DraftPatch['units'] = {};
  for (const { property, value, axis, tokenValue } of declarations) {
    // 나중에 확정한 속성이 뒤에 와야 shorthand 와 겹칠 때 이긴다.
    delete edits[property];
    delete placed[property];
    edits[property] = value;
    if (axis !== undefined) {
      placed[property] = axis;
    }
    if (tokenValue !== undefined) {
      tokenValues[tokenKeyOf(property, value)] = tokenValue;
    }
    // 컨트롤이 남긴 px 단위가 확정값(100% 등)을 다시 변환하지 않게 한다.
    units = { ...units, ...clearedUnitsOf(property) };
  }
  return {
    edits,
    units,
    placed,
    appendEdits: true,
    ...(Object.keys(tokenValues).length === 0 ? {} : { tokenValues }),
    ...(parent === undefined ? {} : { parent }),
  };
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

const isBoxProperty = ({ property }: StyleDeclarationLike): boolean =>
  property === 'gap' || LAYOUT_BOX_PROPERTIES.some((name) => name === property);

/** 직접 적은 CSS 의 선언. `flex-flow` 같은 단축 속성은 브라우저가 나눈 속성으로 읽는다. */
const rawValuesOf = (rawCss = ''): readonly StyleDeclarationLike[] => {
  if (!validateRawCss(rawCss).ok) {
    return [];
  }
  const { style } = document.createElement('span');
  for (const { property, value } of parseRawDeclarations(rawCss)) {
    style.setProperty(property.toLowerCase(), value);
  }
  return Array.from(style, (property) => ({
    property,
    value: style.getPropertyValue(property),
  })).filter(({ value }) => value !== '');
};

/** 같은 요소인지. 소스 위치가 없으면 선택자만 같은 다른 화면의 요소일 수 있어 화면 주소도 본다. */
const isSamePlace = (current: Placed, other: Placed): boolean =>
  placeOf(current) === placeOf(other) &&
  ((current.reactTarget.location?.source ?? 'unresolved') !== 'unresolved' ||
    current.documentTarget?.documentPath === other.documentTarget?.documentPath);

/**
 * `item` 의 요소와 부모에 저장해 둔 배치를 만든 순서대로 모은다(INT-20261225-011034 FR-13).
 * 미리보기를 꺼 둔 것도 에이전트에 전달되므로 포함한다.
 */
export const savedLayoutStepsOf = (
  item: EditItem,
  items: readonly EditItem[],
): readonly SavedLayoutStep[] => {
  return items
    .filter(
      (other) =>
        other.tabId === item.tabId &&
        other.kind !== 'dom_move' &&
        other.kind !== 'text_change' &&
        other.hiddenByUndo !== true &&
        !isPreviewGone(other),
    )
    .flatMap((other): SavedLayoutStep[] => {
      const stepOf = (
        own: readonly StyleDeclarationLike[],
        parent: readonly StyleDeclarationLike[],
      ) => {
        const at = (place: Placed | undefined) =>
          [
            ...(place !== undefined && isSamePlace(place, other) ? own : []),
            ...(place !== undefined &&
            other.parentTarget !== undefined &&
            isSamePlace(place, other.parentTarget)
              ? parent
              : []),
          ]
            .filter(isBoxProperty)
            .map(({ property, value }) => ({ property, value }));
        return { self: at(item), parent: at(item.parentTarget) };
      };
      const valuesOf = (changes: EditItem['changes'] = []): StyleDeclarationLike[] =>
        changes.map(({ property, after }) => ({ property, value: after }));
      const isDefault = (other.styleContext.pseudoState ?? 'default') === 'default';
      const own = isDefault
        ? [
            ...valuesOf(other.changes),
            // 미리보기 규칙과 같이 직접 적은 CSS 가 뒤에서 이긴다. 꺼 둔 것은 반영하지 않는다.
            ...(other.previewEnabled ? rawValuesOf(other.rawCss) : []),
          ]
        : [];
      return [
        // 부모 규칙은 선택 요소의 상태와 무관하게 걸린다.
        stepOf(own, valuesOf(other.parentChange?.changes)),
        // 이 항목의 요청은 문장을 다시 확정하면 통째로 바뀐다.
        ...(other.changeId === item.changeId ? [] : (other.structuredRequests ?? [])).flatMap(
          ({ kind, viewport, target, declarations }) => {
            if (kind !== 'responsive' || viewport === undefined) {
              return [];
            }
            const values = declarations.filter(
              ({ property, value }) => property !== 'display' || /(?:flex|grid)$/.test(value),
            );
            return [
              { ...(target === 'parent' ? stepOf([], values) : stepOf(values, [])), viewport },
            ];
          },
        ),
      ].filter(({ self, parent }) => self.length + parent.length > 0);
    });
};
