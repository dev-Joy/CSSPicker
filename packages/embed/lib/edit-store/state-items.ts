import type { PseudoState } from '@csspicker/shared';
import { createBaseline } from '../diff/baseline';
import type { ParsedStyleDeclaration } from '../style-request/parse-style-request';
import { selectPseudoState } from './selectors';
import type { EditItem } from './types';

// INT-20261225-011034 FR-9 — 확정한 값을 상태별 항목으로 나눈다.

const STATES = ['hover', 'focus', 'active'] as const satisfies readonly PseudoState[];

export type StatePlan = {
  /** 현재 항목에 더할 값. 표시 없는 말은 현재 항목의 상태를 뜻한다. */
  readonly own: readonly ParsedStyleDeclaration[];
  readonly others: readonly {
    readonly state: PseudoState;
    readonly declarations: readonly ParsedStyleDeclaration[];
  }[];
};

export const planStates = (
  item: EditItem,
  declarations: readonly ParsedStyleDeclaration[],
): StatePlan => {
  const current = selectPseudoState(item);
  return {
    own: declarations.filter(({ state = current }) => state === current),
    others: STATES.flatMap((state) => {
      const picked = declarations.filter((entry) => entry.state === state && state !== current);
      return picked.length === 0 ? [] : [{ state, declarations: picked }];
    }),
  };
};

/** `changeId` 항목에서 상태별로 나눠 만든 초안인지. */
export const isDerivedDraftOf = (item: EditItem, changeId: string): boolean =>
  item.status === 'draft' && item.hiddenByUndo !== true && item.derivedFrom?.changeId === changeId;

/** 같은 항목에서 만든 그 상태의 초안. 다시 확정하면 새로 만들지 않고 합친다. */
export const derivedItemOf = (
  items: readonly EditItem[],
  changeId: string,
  state: PseudoState,
): EditItem | undefined =>
  items.find(
    (item) =>
      isDerivedDraftOf(item, changeId) &&
      item.derivedFrom?.state === state &&
      selectPseudoState(item) === state,
  );

/** 같은 대상의 빈 항목. 기본 상태의 처음 값과 비교하지 않도록 기준선을 비운다. */
export const deriveStateItem = (
  item: EditItem,
  state: PseudoState,
  changeId: string,
): EditItem => ({
  changeId,
  tabId: item.tabId,
  frameId: item.frameId,
  origin: item.origin,
  pageUrl: item.pageUrl,
  status: 'draft',
  reactTarget: item.reactTarget,
  ...(item.pickedPlace === undefined ? {} : { pickedPlace: item.pickedPlace }),
  ...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget }),
  ...(item.styleProps === undefined ? {} : { styleProps: item.styleProps }),
  styleContext: { ...item.styleContext, pseudoState: state },
  baseline: createBaseline([], []),
  edits: {},
  units: {},
  changes: [],
  instanceCount: item.instanceCount,
  ...(item.instanceCountTruncated === undefined
    ? {}
    : { instanceCountTruncated: item.instanceCountTruncated }),
  ...(item.rootFontSizePx === undefined ? {} : { rootFontSizePx: item.rootFontSizePx }),
  instanceConfirmed: item.instanceConfirmed,
  previewEnabled: true,
  previewTargets: item.previewTargets,
  ...(item.definitionLocationText === undefined
    ? {}
    : { definitionLocationText: item.definitionLocationText }),
  derivedFrom: { changeId: item.changeId, state },
});
