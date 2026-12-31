import { canTransition } from '@csspicker/shared';
import type { ChangeRevalidatedItem, ChangeStatus, CssValueUnit } from '@csspicker/shared';
import { collectChanges, covers } from '../diff/baseline';
import {
  LAYOUT_BOX_PROPERTIES,
  SELF_LAYOUT_PROPERTIES,
  SUPERSEDED_BY,
  isFirstLayoutValue,
} from '../layout/resolve-layout';
import { applyUnit } from '../diff/units';
import { definitionLocationTextOf } from './batch';
import { tokenKeyOf } from './confirmed-patch';
import {
  hasDomMoveHistory,
  idOf,
  isPreviewGone,
  matches,
  placeOf,
  selectDraftCheckBlockReason,
  selectDraftsOfTab,
  selectSendable,
  type Placed,
} from './selectors';
import {
  INITIAL_PROJECT_ROOTS_STATE,
  type DraftPatch,
  type EditAction,
  type EditItem,
  type EditState,
  type MoveCounts,
  type ProjectRootCandidatesState,
  type ProjectRootsState,
  type SendPair,
} from './types';

// FR-07·FR-08 — 순수 리듀서. 상태 전이는 ① canTransition 만 따르고, WS 이벤트는
// `payload.tabId ?? item.tabId` 로 격리한다(타 탭 무영향). unknownIds 는 자동 재전송하지 않는다.

/** rem↔px 환산 기준 폴백. 값은 Pick 시점 rootFontSizePx(E-12)가 있으면 그것을 쓴다. */
export const EDIT_ROOT_FONT_SIZE_PX = 16;

const afterOf = (raw: string, unit: CssValueUnit | undefined, rootFontSizePx: number): string => {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || unit === undefined) {
    return trimmed;
  }
  return applyUnit(trimmed, unit, rootFontSizePx) ?? trimmed;
};

const isLayoutProperty = (property: string): boolean =>
  property === 'gap' ||
  [...LAYOUT_BOX_PROPERTIES, ...SELF_LAYOUT_PROPERTIES].some((name) => name === property);

/** `target` 요소에서 다른 항목도 바꾼 속성인지 판정한다. `withDirect` 면 그 요소를 직접 고친 항목도 본다. */
const sharedWith = (
  item: EditItem,
  target: Placed,
  items: readonly EditItem[],
  withDirect: boolean,
): ((property: string) => boolean) => {
  const place = placeOf(target);
  const shared = items
    .filter(
      (other) =>
        other.changeId !== item.changeId && other.tabId === item.tabId && !isPreviewGone(other),
    )
    .flatMap((other) => [
      ...(other.parentTarget !== undefined && placeOf(other.parentTarget) === place
        ? (other.parentChange?.changes ?? [])
        : []),
      ...(withDirect && placeOf(other) === place ? other.changes : []),
    ])
    .map((change) => change.property);
  return (property) => shared.some((other) => covers(other, property) || covers(property, other));
};

/**
 * 부모 값을 합치고 처음 값과 같아진 속성을 뺀다. 남은 값이 없으면 필드를 없앤다.
 */
const withParent = (
  item: EditItem,
  parent: DraftPatch['parent'],
  items: readonly EditItem[],
): EditItem => {
  const { parentChange, ...rest } = item;
  if (parent === undefined || parent === null || item.parentTarget === undefined) {
    return rest;
  }
  const { baseline, ...target } = item.parentTarget;
  const values = new Map(parentChange?.changes.map(({ property, after }) => [property, after]));
  for (const { property, value } of parent.declarations) {
    for (const old of [property, ...(property === 'gap' ? ['row-gap', 'column-gap'] : [])]) {
      values.delete(old);
    }
    values.set(property, value);
  }
  const display = values.get('display') ?? baseline.get('display')?.beforeComputed ?? '';
  // AI 는 `display` 없이 방향이나 칸만 줄 수 있다. 확정한 뒤에도 화면에 쓰이는 값은 버리지 않는다.
  const used = display.endsWith('flex') ? 'flex-direction' : 'grid-template-columns';
  if (
    /(?:flex|grid)$/.test(display) &&
    parent.declarations.some((entry) => entry.property === used)
  ) {
    for (const old of SUPERSEDED_BY[used] ?? []) {
      values.delete(old);
    }
  }
  if (values.has('row-gap') && values.has('column-gap')) {
    values.delete('gap');
  }
  const changes = collectChanges(baseline, values, () => undefined, {
    isShared: sharedWith(item, item.parentTarget, items, true),
    isFirst: (property, after) => isFirstLayoutValue(property, after, baseline, display),
  });
  return changes.length === 0
    ? rest
    : { ...rest, parentChange: { ...target, changes, affectedCount: parent.affectedCount } };
};

/** 부모 위치를 모르면 부모를 바꾸는 요청은 저장하지 않는다. */
const withStructured = (item: EditItem, structured: DraftPatch['structured']): EditItem => {
  const { structuredRequests: _requests, structuredParent: _parent, ...rest } = item;
  const { requests = [], parentCount } = structured ?? {};
  const kept = requests.filter(
    ({ target }) => target !== 'parent' || item.parentTarget !== undefined,
  );
  if (kept.length === 0) {
    return rest;
  }
  if (!kept.some(({ target }) => target === 'parent') || item.parentTarget === undefined) {
    return { ...rest, structuredRequests: kept };
  }
  const { baseline: _baseline, ...target } = item.parentTarget;
  return {
    ...rest,
    structuredRequests: kept,
    structuredParent: { ...target, affectedCount: Math.max(parentCount ?? 1, 1) },
  };
};

/** edits/units 로 changes 를 다시 계산하고 scope·pseudoState·rawCss·note·styleRequest 를 반영한다(FR-04). */
const applyDraftPatch = (
  item: EditItem,
  patch: DraftPatch,
  items: readonly EditItem[],
): EditItem => {
  let next = item;
  if (patch.edits !== undefined || patch.units !== undefined) {
    const edits = { ...(patch.replaceEdits === true ? {} : item.edits) };
    for (const [property, value] of Object.entries(patch.edits ?? {})) {
      // 가져온 longhand 뒤에 와야 직접 고친 shorthand 가 이긴다(INT-20261225-011037).
      if (patch.appendEdits === true || item.styleReference !== undefined) {
        delete edits[property];
      }
      edits[property] = value;
    }
    // 뒤에 직접 적은 단축 속성이 덮은 밀기는 남아 있어도 듣지 않으므로 지운다.
    for (const property of Object.keys(item.placed ?? {})) {
      const names = Object.keys(edits);
      if (
        names
          .slice(names.indexOf(property) + 1)
          .some((key) => edits[key]?.trim() !== '' && covers(key, property))
      ) {
        delete edits[property];
      }
    }
    const units = { ...item.units, ...patch.units };
    // 미리보기로 확정한 배치는 화면 값과 비교한다. 그 뒤 직접 고친 속성은 기존 비교로 돌아간다.
    const layoutEdits = [
      ...(item.layoutEdits ?? []).filter((property) => edits[property] === item.edits[property]),
      ...(patch.appendEdits === true ? Object.keys(patch.edits ?? {}) : []).filter(
        (property) => isLayoutProperty(property) || Object.hasOwn(patch.placed ?? {}, property),
      ),
    ];
    const rootFontSizePx = item.rootFontSizePx ?? EDIT_ROOT_FONT_SIZE_PX;
    const afterByProperty = new Map<string, string>();
    for (const [property, raw] of Object.entries(edits)) {
      afterByProperty.set(property, afterOf(raw, units[property], rootFontSizePx));
    }
    const styleReference =
      patch.styleReference === undefined ? item.styleReference : patch.styleReference;
    // 나중에 확정한 두 방향이 앞선 gap 을 모두 덮는다.
    const layoutOrder = Object.keys(edits).filter((property) => layoutEdits.includes(property));
    const gapAt = layoutOrder.indexOf('gap');
    if (
      gapAt >= 0 &&
      ['row-gap', 'column-gap'].every((property) => layoutOrder.indexOf(property) > gapAt)
    ) {
      afterByProperty.delete('gap');
    }
    const layoutBaseline = item.layoutBaseline ?? item.baseline;
    const display =
      afterByProperty.get('display') ?? layoutBaseline.get('display')?.beforeComputed ?? '';
    const isShared = sharedWith(item, item, items, false);
    // 직접 고친 항목끼리는 미리보기로 확정한 배치만 함께 본다. 다른 편집은 기존 동작 그대로다.
    const isLayoutShared = sharedWith(item, item, items, true);
    const changes = collectChanges(item.baseline, afterByProperty, (property) => units[property], {
      overlapping: Boolean(styleReference),
      isShared: (property) =>
        isShared(property) || (layoutEdits.includes(property) && isLayoutShared(property)),
      isFirst: (property, after) =>
        layoutEdits.includes(property)
          ? isFirstLayoutValue(property, after, layoutBaseline, display)
          : undefined,
    });
    const placed = {
      ...Object.fromEntries(
        Object.entries(item.placed ?? {}).filter(
          ([property]) =>
            // 편집 전체를 다시 넘기는 가져오기는 값이 같으면 손대지 않은 것이다.
            (patch.replaceEdits === true || !Object.hasOwn(patch.edits ?? {}, property)) &&
            edits[property] === item.edits[property],
        ),
      ),
      ...patch.placed,
    };
    const tokenValues = { ...item.tokenValues, ...patch.tokenValues };
    next = {
      ...next,
      edits,
      units,
      // 컨트롤로 색을 바꾸면 값이 달라져 계산한 색도 함께 빠진다.
      changes: changes.map((change) => {
        // 값만 적은 것은 이전 형식의 항목이다.
        const key = [tokenKeyOf(change.property, change.after), change.after].find((name) =>
          Object.hasOwn(tokenValues, name),
        );
        const afterTokenValue = key === undefined ? undefined : tokenValues[key];
        return afterTokenValue === undefined ? change : { ...change, afterTokenValue };
      }),
      layoutEdits,
      placed,
      ...(Object.keys(tokenValues).length === 0 ? {} : { tokenValues }),
    };
    if (item.styleReference !== undefined && patch.replaceEdits !== true) {
      const direct = Object.keys(patch.edits ?? {});
      const kept = item.styleReference.direct?.filter((property) => !direct.includes(property));
      next = {
        ...next,
        styleReference: { ...item.styleReference, direct: [...(kept ?? []), ...direct] },
      };
    }
  }
  if (patch.scope !== undefined) {
    next = {
      ...next,
      reactTarget: { ...next.reactTarget, scope: patch.scope },
      previewTargets: { ...next.previewTargets, scope: patch.scope },
    };
  }
  if (patch.pseudoState !== undefined) {
    next = {
      ...next,
      styleContext: { ...next.styleContext, pseudoState: patch.pseudoState },
    };
  }
  if (patch.hoverPinMode !== undefined) {
    next = {
      ...next,
      styleContext: { ...next.styleContext, hoverPinMode: patch.hoverPinMode },
    };
  }
  if (patch.hoverPinFallbackReason === null) {
    if (next.hoverPinFallbackReason !== undefined) {
      const { hoverPinFallbackReason: _removed, ...rest } = next;
      next = rest;
    }
  } else if (patch.hoverPinFallbackReason !== undefined) {
    next = { ...next, hoverPinFallbackReason: patch.hoverPinFallbackReason };
  }
  if (patch.rawCss !== undefined) {
    next = { ...next, rawCss: patch.rawCss };
  }
  if (patch.note !== undefined) {
    next = { ...next, note: patch.note };
  }
  if (patch.styleRequest !== undefined) {
    next = { ...next, styleRequest: patch.styleRequest };
  }
  if (patch.textChange !== undefined) {
    next = { ...next, textChange: patch.textChange };
  }
  if (patch.textPhrase === null) {
    if (next.textPhrase !== undefined) {
      const { textPhrase: _removed, ...rest } = next;
      next = rest;
    }
  } else if (patch.textPhrase !== undefined) {
    next = { ...next, textPhrase: patch.textPhrase };
  }
  if (patch.styleReference !== undefined) {
    const { styleReference: _removed, ...rest } = next;
    next = patch.styleReference === null ? rest : { ...rest, styleReference: patch.styleReference };
  }
  if (patch.parent !== undefined) {
    next = withParent(next, patch.parent, items);
  }
  if (patch.structured !== undefined) {
    next = withStructured(next, patch.structured);
  } else if (
    next.structuredRequests !== undefined &&
    // 확정한 뒤 문장을 고치거나 기본 상태가 아니게 되면 뜻이 달라지므로 다시 확정하게 한다.
    (next.styleRequest !== item.styleRequest ||
      (next.styleContext.pseudoState ?? 'default') !== 'default')
  ) {
    next = withStructured(next, null);
  }
  if (patch.detachedTarget !== undefined) {
    next = { ...next, detachedTarget: patch.detachedTarget };
  }
  if (patch.hoverPinBlockedCount !== undefined) {
    next = { ...next, hoverPinBlockedCount: patch.hoverPinBlockedCount };
  }
  return next;
};

const updateItem = (
  state: EditState,
  changeId: string,
  updater: (item: EditItem) => EditItem,
): EditState => {
  let changed = false;
  const items = state.items.map((item) => {
    if (item.changeId !== changeId) {
      return item;
    }
    const next = updater(item);
    if (next !== item) {
      changed = true;
    }
    return next;
  });
  return changed ? { ...state, items } : state;
};

/** 탭의 미전송 draft 를 제거한다. 변화가 없으면 같은 state 를 돌려준다. */
const dropTabDrafts = (state: EditState, tabId: number): EditState => {
  const items = state.items.filter((item) => !(item.tabId === tabId && item.status === 'draft'));
  return items.length === state.items.length ? state : { ...state, items };
};

/** Redo 불가 상태가 된 탭의 숨김 dom_move 초안을 제거한다(변화 없으면 같은 state). */
const pruneHiddenDomMoves = (state: EditState, tabId: number): EditState => {
  const items = state.items.filter(
    (item) => !(item.tabId === tabId && item.kind === 'dom_move' && item.hiddenByUndo === true),
  );
  return items.length === state.items.length ? state : { ...state, items };
};

/** FR-09.3 — 탭의 이동 카운트를 기록한다(같으면 같은 state). */
const setTabMoveCounts = (state: EditState, tabId: number, counts: MoveCounts): EditState => {
  const current = state.moveHistoryByTab[tabId];
  if (
    current !== undefined &&
    current.undoCount === counts.undoCount &&
    current.redoCount === counts.redoCount
  ) {
    return state;
  }
  return { ...state, moveHistoryByTab: { ...state.moveHistoryByTab, [tabId]: counts } };
};

/** 탭의 이동 카운트 키를 지운다(탭 닫힘·이동). */
const dropTabMoveCounts = (state: EditState, tabId: number): EditState => {
  if (!(tabId in state.moveHistoryByTab)) {
    return state;
  }
  const { [tabId]: _removed, ...rest } = state.moveHistoryByTab;
  return { ...state, moveHistoryByTab: rest };
};

const ZERO_COUNTS: MoveCounts = { undoCount: 0, redoCount: 0 };

const transition = (item: EditItem, next: ChangeStatus, patch?: Partial<EditItem>): EditItem => {
  if (item.status === next) {
    return patch === undefined ? item : { ...item, ...patch };
  }
  if (!canTransition(item.status, next)) {
    return item;
  }
  return { ...item, ...patch, status: next };
};

const mapIds = (
  state: EditState,
  ids: readonly string[],
  tabId: number | undefined,
  updater: (item: EditItem) => EditItem,
): EditState => {
  const wanted = new Set(ids);
  let changed = false;
  const items = state.items.map((item) => {
    const id = idOf(item);
    if (!wanted.has(id) || !matches(item, id, tabId)) {
      return item;
    }
    const next = updater(item);
    if (next !== item) {
      changed = true;
    }
    return next;
  });
  return changed ? { ...state, items } : state;
};

const rootsOf = (state: EditState): ProjectRootsState =>
  state.projectRoots ?? INITIAL_PROJECT_ROOTS_STATE;

const withCandidates = (
  state: EditState,
  origin: string,
  next: ProjectRootCandidatesState,
): EditState => {
  const roots = rootsOf(state);
  return {
    ...state,
    projectRoots: {
      ...roots,
      candidatesByOrigin: { ...roots.candidatesByOrigin, [origin]: next },
    },
  };
};

const applyRevalidated = (item: EditItem, update: ChangeRevalidatedItem): EditItem => {
  let next: EditItem = {
    ...item,
    reactTarget: update.reactTarget,
    pickedPlace: placeOf(item),
    ...(update.verification === undefined ? {} : { verification: update.verification }),
  };
  if (update.warnings.length === 0) {
    if ('warnings' in next) {
      const { warnings: _removed, ...without } = next;
      next = without;
    }
  } else {
    next = { ...next, warnings: update.warnings };
  }
  const definitionLocationText = definitionLocationTextOf({ reactTarget: update.reactTarget });
  if (definitionLocationText === undefined) {
    if ('definitionLocationText' in next) {
      const { definitionLocationText: _removed, ...without } = next;
      next = without;
    }
  } else {
    next = { ...next, definitionLocationText };
  }
  if (next.parentChange !== undefined && update.parentResolution !== undefined) {
    next = { ...next, parentChange: { ...next.parentChange, ...update.parentResolution } };
  }
  if (next.structuredParent !== undefined && update.parentResolution !== undefined) {
    next = {
      ...next,
      structuredParent: { ...next.structuredParent, ...update.parentResolution },
    };
  }
  if (item.kind === 'dom_move' && update.mutation !== undefined) {
    next = { ...next, domMove: update.mutation };
  }
  return next;
};

/** 미존재하거나 draft 가 아닌 항목의 id 를 unselectedDraftIds 에서 정리한다. */
const pruneUnselected = (state: EditState): EditState => {
  if (state.unselectedDraftIds.length === 0) {
    return state;
  }
  const draftIds = new Set(
    state.items.filter((item) => item.status === 'draft').map((item) => item.changeId),
  );
  const next = state.unselectedDraftIds.filter((id) => draftIds.has(id));
  return next.length === state.unselectedDraftIds.length
    ? state
    : { ...state, unselectedDraftIds: next };
};

const removeFromUnselected = (
  unselectedDraftIds: readonly string[],
  idsToRemove: ReadonlySet<string>,
): readonly string[] => {
  const next = unselectedDraftIds.filter((id) => !idsToRemove.has(id));
  return next.length === unselectedDraftIds.length ? unselectedDraftIds : next;
};

const addToUnselected = (
  unselectedDraftIds: readonly string[],
  idsToAdd: readonly string[],
): readonly string[] => {
  const existing = new Set(unselectedDraftIds);
  const added = idsToAdd.filter((id) => !existing.has(id));
  return added.length === 0 ? unselectedDraftIds : [...unselectedDraftIds, ...added];
};

const applySendPairs = (state: EditState, pairs: readonly SendPair[]): EditState => {
  const byFrom = new Map(pairs.map((pair) => [pair.fromId, pair]));
  let changed = false;
  const items = state.items.map((item) => {
    const pair = byFrom.get(item.changeId);
    if (pair === undefined || item.status !== 'draft') {
      return item;
    }
    changed = true;
    return {
      ...item,
      changeId: pair.toId,
      serverId: pair.serverId,
      status: 'pending' as const,
      ...(pair.definitionLocationText === undefined
        ? {}
        : { definitionLocationText: pair.definitionLocationText }),
      ...(pair.warnings === undefined ? {} : { warnings: pair.warnings }),
      ...(pair.verification === undefined ? {} : { verification: pair.verification }),
    };
  });
  return changed ? { ...state, items } : state;
};

export const editReducer = (state: EditState, action: EditAction): EditState => {
  switch (action.type) {
    case 'draft/add': {
      const exists = state.items.some((item) => item.changeId === action.item.changeId);
      const unselectedDraftIds = removeFromUnselected(
        state.unselectedDraftIds,
        new Set([action.item.changeId]),
      );
      if (exists) {
        return {
          ...state,
          unselectedDraftIds,
          items: state.items.map((item) =>
            item.changeId === action.item.changeId ? action.item : item,
          ),
        };
      }
      return { ...state, unselectedDraftIds, items: [...state.items, action.item] };
    }

    case 'draft/update':
      return updateItem(state, action.changeId, (item) =>
        item.status === 'draft' ? applyDraftPatch(item, action.patch, state.items) : item,
      );

    case 'item/update':
    case 'item/updateMeta':
      return updateItem(state, action.changeId, (item) =>
        applyDraftPatch(item, action.patch, state.items),
      );

    case 'draft/resetTab': {
      const dropped = pruneUnselected(dropTabDrafts(state, action.tabId));
      return hasDomMoveHistory(state, action.tabId)
        ? setTabMoveCounts(dropped, action.tabId, ZERO_COUNTS)
        : dropped;
    }

    case 'draft/toggleSelect': {
      const target = state.items.find((item) => item.changeId === action.changeId);
      if (target === undefined || target.status !== 'draft' || target.hiddenByUndo === true) {
        return state;
      }
      if (action.selected) {
        if (selectDraftCheckBlockReason(state, target) !== null) {
          return state;
        }
        const unselectedDraftIds = removeFromUnselected(
          state.unselectedDraftIds,
          new Set([action.changeId]),
        );
        return unselectedDraftIds === state.unselectedDraftIds
          ? state
          : { ...state, unselectedDraftIds };
      }
      const toUnselect: string[] = [action.changeId];
      // E-1 — 같은 부모의 선행 dom_move 를 해제하면 후속 dom_move 초안도 연쇄 해제한다.
      if (target.kind === 'dom_move' && target.domMove !== undefined) {
        const parentSelector = target.domMove.parentSelector;
        const drafts = selectDraftsOfTab(state, target.tabId);
        let seenTarget = false;
        for (const entry of drafts) {
          if (entry.changeId === target.changeId) {
            seenTarget = true;
            continue;
          }
          if (
            seenTarget &&
            entry.kind === 'dom_move' &&
            entry.domMove?.parentSelector === parentSelector
          ) {
            toUnselect.push(entry.changeId);
          }
        }
      }
      const unselectedDraftIds = addToUnselected(state.unselectedDraftIds, toUnselect);
      return unselectedDraftIds === state.unselectedDraftIds
        ? state
        : { ...state, unselectedDraftIds };
    }

    case 'draft/selectAll': {
      if (action.selected) {
        const tabDraftIds = new Set(
          state.items
            .filter((item) => item.tabId === action.tabId && item.status === 'draft')
            .map((item) => item.changeId),
        );
        const unselectedDraftIds = removeFromUnselected(state.unselectedDraftIds, tabDraftIds);
        return unselectedDraftIds === state.unselectedDraftIds
          ? state
          : { ...state, unselectedDraftIds };
      }
      // E-3 — 전송 불가 초안은 unselectedDraftIds 에 넣지 않아 유효 전환 시 기본 체크를 복원한다.
      const sendableIds = selectSendable(state, action.tabId).map((item) => item.changeId);
      const unselectedDraftIds = addToUnselected(state.unselectedDraftIds, sendableIds);
      return unselectedDraftIds === state.unselectedDraftIds
        ? state
        : { ...state, unselectedDraftIds };
    }

    case 'send/success':
      // dom_move 탭 이력 카운트는 content 의 DOM_MOVE_HISTORY_UPDATED(HISTORY_UPDATED) 가 SSOT 다.
      return pruneUnselected(applySendPairs(state, action.pairs));

    case 'ws/event': {
      const event = action.event;
      switch (event.type) {
        case 'change:pending':
          // POST /changes 적재 알림 — 이미 pending(또는 이후 상태)이므로 멱등 no-op.
          return state;
        case 'change:claimed':
          return mapIds(state, event.payload.ids, event.payload.tabId, (item) =>
            transition(item, 'claimed'),
          );
        case 'change:applied':
          return mapIds(state, event.payload.ids, event.payload.tabId, (item) =>
            transition(item, 'applied'),
          );
        case 'change:released':
          return mapIds(state, event.payload.ids, undefined, (item) =>
            transition(item, 'pending', { forceReleaseOpen: false }),
          );
        case 'change:revalidated': {
          const updatesById = new Map(event.payload.updates.map((update) => [update.id, update]));
          let changed = false;
          const items = state.items.map((item) => {
            const id = idOf(item);
            const update = updatesById.get(id);
            if (
              update === undefined ||
              !matches(item, id, event.payload.tabId) ||
              (item.status !== 'pending' && item.status !== 'claimed')
            ) {
              return item;
            }
            changed = true;
            return applyRevalidated(item, update);
          });
          return changed ? { ...state, items } : state;
        }
        case 'change:skipped': {
          const reasons = new Map(event.payload.items.map((item) => [item.id, item]));
          let changed = false;
          const items = state.items.map((item) => {
            const skipped = reasons.get(idOf(item));
            if (skipped === undefined || !matches(item, skipped.id, skipped.tabId)) {
              return item;
            }
            const next = transition(item, 'skipped', { skipReason: skipped.reason });
            if (next !== item) {
              changed = true;
            }
            return next;
          });
          return changed ? { ...state, items } : state;
        }
        default:
          return state;
      }
    }

    case 'sync/resolved': {
      const applied = new Set(action.resolved.appliedIds);
      const skipped = new Map(action.resolved.skipped.map((entry) => [entry.id, entry.reason]));
      const unknown = new Set(action.resolved.unknownIds);
      let changed = false;
      const items = state.items.map((item) => {
        const id = idOf(item);
        if (applied.has(id)) {
          const next = transition(item, 'applied');
          changed = changed || next !== item;
          return next;
        }
        const reason = skipped.get(id);
        if (reason !== undefined) {
          const next = transition(item, 'skipped', { skipReason: reason });
          changed = changed || next !== item;
          return next;
        }
        if (unknown.has(id)) {
          if (item.previewEnabled === false && item.unknownAfterSync === true) {
            return item;
          }
          changed = true;
          return { ...item, previewEnabled: false, unknownAfterSync: true };
        }
        return item;
      });
      return changed ? { ...state, items } : state;
    }

    case 'tab/removed': {
      const dropped = pruneUnselected(
        dropTabMoveCounts(dropTabDrafts(state, action.tabId), action.tabId),
      );
      return state.activeTabId === action.tabId
        ? { ...dropped, activeTabId: null, moveMode: false }
        : dropped;
    }

    case 'tab/navigated': {
      // NFR-05 — 서버에 전송되지 않은 draft 만 무효화한다(pending/claimed/applied 유지).
      const dropped = pruneUnselected(
        dropTabMoveCounts(dropTabDrafts(state, action.tabId), action.tabId),
      );
      return state.activeTabId === action.tabId ? { ...dropped, moveMode: false } : dropped;
    }

    case 'tab/activated':
      // FR-09.3 — 이동 모드는 활성 탭 한정이다. 다른 탭으로 전환하면 표시를 끈다(effects 가 이전 탭에 종료 전송).
      return state.activeTabId === action.tabId
        ? state
        : { ...state, activeTabId: action.tabId, moveMode: false };

    case 'view/toggleAllTabs':
      return { ...state, showAllTabs: !state.showAllTabs };

    case 'item/togglePreview':
      return updateItem(state, action.changeId, (item) =>
        item.previewEnabled === action.enabled ? item : { ...item, previewEnabled: action.enabled },
      );

    case 'item/remove': {
      const items = state.items.filter((item) => item.changeId !== action.changeId);
      return items.length === state.items.length ? state : pruneUnselected({ ...state, items });
    }

    case 'item/confirmInstance':
      return updateItem(state, action.changeId, (item) =>
        item.instanceConfirmed ? item : { ...item, instanceConfirmed: true },
      );

    case 'item/claimed':
      return updateItem(state, action.changeId, (item) => transition(item, 'claimed'));

    case 'item/forceReleaseOpen':
      return updateItem(state, action.changeId, (item) =>
        item.forceReleaseOpen === action.open ? item : { ...item, forceReleaseOpen: action.open },
      );

    case 'send/start':
      return state.sending ? state : { ...state, sending: true };

    case 'send/end':
      return state.sending ? { ...state, sending: false } : state;

    case 'projectRoots/loadStart': {
      const roots = rootsOf(state);
      const { bindingsError: _removed, ...rest } = roots;
      return { ...state, projectRoots: { ...rest, bindingsLoading: true } };
    }

    case 'projectRoots/loaded': {
      const roots = rootsOf(state);
      const { bindingsError: _removed, ...rest } = roots;
      return {
        ...state,
        projectRoots: {
          ...rest,
          bindings: action.bindings,
          bindingsLoading: false,
        },
      };
    }

    case 'projectRoots/loadFailed': {
      const roots = rootsOf(state);
      return {
        ...state,
        projectRoots: { ...roots, bindingsLoading: false, bindingsError: action.message },
      };
    }

    case 'projectRootCandidates/loadStart': {
      const roots = rootsOf(state);
      const existing = roots.candidatesByOrigin[action.origin];
      const { error: _removed, ...rest } = existing ?? {
        origin: action.origin,
        candidates: [],
      };
      return withCandidates(state, action.origin, {
        ...rest,
        origin: action.origin,
        loading: true,
      });
    }

    case 'projectRootCandidates/loaded':
      return withCandidates(state, action.origin, {
        origin: action.origin,
        resolution: action.resolution,
        candidates: action.candidates,
        loading: false,
      });

    case 'projectRootCandidates/loadFailed': {
      const roots = rootsOf(state);
      const existing = roots.candidatesByOrigin[action.origin];
      return withCandidates(state, action.origin, {
        ...(existing ?? { origin: action.origin, candidates: [] }),
        origin: action.origin,
        loading: false,
        error: action.message,
      });
    }

    case 'domMove/setMode':
      return state.moveMode === action.enabled ? state : { ...state, moveMode: action.enabled };

    case 'domMove/historyUpdated': {
      let next = setTabMoveCounts(state, action.tabId, {
        undoCount: action.undoCount,
        redoCount: action.redoCount,
      });
      if (action.revertedMoveId !== undefined) {
        next = updateItem(next, action.revertedMoveId, (item) =>
          item.hiddenByUndo === true ? item : { ...item, hiddenByUndo: true },
        );
      }
      if (action.reappliedMoveId !== undefined) {
        next = updateItem(next, action.reappliedMoveId, (item) =>
          item.hiddenByUndo === false ? item : { ...item, hiddenByUndo: false },
        );
      }
      if (action.redoCount === 0) {
        next = pruneHiddenDomMoves(next, action.tabId);
      }
      return pruneUnselected(next);
    }

    default:
      return state;
  }
};
