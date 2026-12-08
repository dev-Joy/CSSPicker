import { canTransition } from '@csspicker/shared';
import type { ChangeStatus, CssValueUnit } from '@csspicker/shared';
import { collectChanges } from '../diff/baseline';
import { applyUnit } from '../diff/units';
import type { DraftPatch, EditAction, EditItem, EditState, SendPair } from './types';

// FR-07·FR-08 — 순수 리듀서. 상태 전이는 ① canTransition 만 따르고, WS 이벤트는
// `payload.tabId ?? item.tabId` 로 격리한다(타 탭 무영향). unknownIds 는 자동 재전송하지 않는다.

/** rem↔px 환산 기준 폴백. 값은 Pick 시점 rootFontSizePx(E-12)가 있으면 그것을 쓴다. */
export const EDIT_ROOT_FONT_SIZE_PX = 16;

const idOf = (item: EditItem): string => item.serverId ?? item.changeId;

const afterOf = (raw: string, unit: CssValueUnit | undefined, rootFontSizePx: number): string => {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || unit === undefined) {
    return trimmed;
  }
  return applyUnit(trimmed, unit, rootFontSizePx) ?? trimmed;
};

/** edits/units 로 changes 를 다시 계산하고 scope·pseudoState·rawCss·note·styleRequest 를 반영한다(FR-04). */
const applyDraftPatch = (item: EditItem, patch: DraftPatch): EditItem => {
  let next = item;
  if (patch.edits !== undefined || patch.units !== undefined) {
    const edits = { ...item.edits, ...patch.edits };
    const units = { ...item.units, ...patch.units };
    const rootFontSizePx = item.rootFontSizePx ?? EDIT_ROOT_FONT_SIZE_PX;
    const afterByProperty = new Map<string, string>();
    for (const [property, raw] of Object.entries(edits)) {
      afterByProperty.set(property, afterOf(raw, units[property], rootFontSizePx));
    }
    const changes = collectChanges(item.baseline, afterByProperty, (property) => units[property]);
    next = { ...next, edits, units, changes };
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

const transition = (item: EditItem, next: ChangeStatus, patch?: Partial<EditItem>): EditItem => {
  if (item.status === next) {
    return patch === undefined ? item : { ...item, ...patch };
  }
  if (!canTransition(item.status, next)) {
    return item;
  }
  return { ...item, ...patch, status: next };
};

const matches = (item: EditItem, id: string, tabId: number | undefined): boolean =>
  idOf(item) === id && (tabId === undefined || item.tabId === tabId);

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
      if (exists) {
        return {
          ...state,
          items: state.items.map((item) =>
            item.changeId === action.item.changeId ? action.item : item,
          ),
        };
      }
      return { ...state, items: [...state.items, action.item] };
    }

    case 'draft/update':
      return updateItem(state, action.changeId, (item) =>
        item.status === 'draft' ? applyDraftPatch(item, action.patch) : item,
      );

    case 'item/update':
    case 'item/updateMeta':
      return updateItem(state, action.changeId, (item) => applyDraftPatch(item, action.patch));

    case 'draft/resetTab':
      return dropTabDrafts(state, action.tabId);

    case 'send/success':
      return applySendPairs(state, action.pairs);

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
      const dropped = dropTabDrafts(state, action.tabId);
      return state.activeTabId === action.tabId ? { ...dropped, activeTabId: null } : dropped;
    }

    case 'tab/navigated': {
      // NFR-05 — 서버에 전송되지 않은 draft 만 무효화한다(pending/claimed/applied 유지).
      return dropTabDrafts(state, action.tabId);
    }

    case 'tab/activated':
      return state.activeTabId === action.tabId ? state : { ...state, activeTabId: action.tabId };

    case 'view/toggleAllTabs':
      return { ...state, showAllTabs: !state.showAllTabs };

    case 'item/togglePreview':
      return updateItem(state, action.changeId, (item) =>
        item.previewEnabled === action.enabled ? item : { ...item, previewEnabled: action.enabled },
      );

    case 'item/remove': {
      const items = state.items.filter((item) => item.changeId !== action.changeId);
      return items.length === state.items.length ? state : { ...state, items };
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

    default:
      return state;
  }
};
