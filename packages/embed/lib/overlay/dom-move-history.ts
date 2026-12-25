import { MAX_DOM_MOVE_HISTORY, type DomMoveMutation } from '@csspicker/shared';
import { RELOAD_LOSES_DRAFTS } from '../error-messages';

// FR-04·§7.1 — Content Script DOM 이동 Undo/Redo 히스토리 스택.
// React reconciliation 으로 DOM 노드가 분리(!isConnected)되면 안전 재조회 1회 후
// 실패 시 DOM 조작을 중단하고 경고를 반환한다(예외 throw 금지).

export const DOM_MOVE_DETACHED_WARNING =
  `페이지가 다시 그려져 화면 순서를 바꾸지 못했습니다. 화면 순서가 다르면 페이지를 새로고침하세요. ${RELOAD_LOSES_DRAFTS}` as const;

export const DOM_MOVE_REVERT_BLOCKED_WARNING =
  '이후에 순서를 더 바꿔 화면을 자동으로 되돌릴 수 없습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다.' as const;

export const DOM_MOVE_HISTORY_MISSING_WARNING =
  '순서를 바꾼 기록이 없어 화면을 자동으로 되돌릴 수 없습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다.' as const;

export const DOM_MOVE_RESET_PARTIAL_WARNING =
  '일부 순서 변경을 화면에서 되돌리지 못했습니다. 페이지를 새로고침하면 원래 순서로 돌아갑니다.' as const;

export type MoveHistoryEntry = {
  readonly moveId: string;
  readonly parentEl: Element;
  readonly movedEl: Element;
  readonly previousNextSibling: ChildNode | null;
  readonly appliedNextSibling: ChildNode | null;
  // 커밋 당시 부모의 자식 요소 수. Undo/Redo 직전 불일치 시 DOM 조작을 중단한다(§7.1).
  readonly siblingCount: number;
  readonly mutation: DomMoveMutation;
  readonly createdAt: number;
};

export type MoveHistoryCounts = {
  readonly undoCount: number;
  readonly redoCount: number;
};

export type MoveHistoryOutcome = {
  readonly ok: boolean;
  readonly moveId?: string;
  readonly counts: MoveHistoryCounts;
  readonly warning?: string;
};

// FR-09.1 — Reset(탭 일괄 초기화) 결과. 원복 실패·기록 누락 시 새로고침 안내 경고를 담는다.
export type MoveHistoryResetOutcome = {
  readonly ok: boolean;
  readonly counts: MoveHistoryCounts;
  readonly warning?: string;
};

// FR-09.4 — 커밋 확정 전 이동의 현재 상태. 'evicted' 는 FIFO 상한 초과로 밀려난 경우, 'absent' 는 clear·revert 등으로 기록이 사라진 경우다.
export type MoveEntryState = 'applied' | 'undone' | 'absent' | 'evicted';

export type DomMoveHistoryDeps = {
  readonly doc: Document;
  readonly maxDepth?: number;
};

export type DomMoveHistory = {
  push(entry: MoveHistoryEntry): MoveHistoryCounts;
  undo(): MoveHistoryOutcome;
  redo(): MoveHistoryOutcome;
  revertById(moveId: string): MoveHistoryOutcome;
  revertAll(expectedMoveIds?: readonly string[]): MoveHistoryResetOutcome;
  clear(keepMoveIds?: ReadonlySet<string>): void;
  counts(): MoveHistoryCounts;
  stateOf(moveId: string): MoveEntryState;
  consumeEvicted(moveId: string): void;
};

type LivePair = {
  readonly parent: Element;
  readonly moved: Element;
  readonly requeried: boolean;
};

const safeQuery = (doc: Document, selector: string): Element | null => {
  try {
    return doc.querySelector(selector);
  } catch {
    return null;
  }
};

const resolveLivePair = (doc: Document, entry: MoveHistoryEntry): LivePair | null => {
  if (
    entry.parentEl.isConnected &&
    entry.movedEl.isConnected &&
    entry.movedEl.parentElement === entry.parentEl
  ) {
    if (entry.parentEl.children.length !== entry.siblingCount) {
      return null;
    }
    return { parent: entry.parentEl, moved: entry.movedEl, requeried: false };
  }
  const parent = safeQuery(doc, entry.mutation.parentSelector);
  const moved = safeQuery(doc, entry.mutation.movedSelector);
  if (
    parent === null ||
    moved === null ||
    !parent.isConnected ||
    !moved.isConnected ||
    moved.parentElement !== parent ||
    parent.children.length !== entry.siblingCount
  ) {
    return null;
  }
  // movedSelector 는 이동 후 위치 기반(:nth-of-type)일 수 있어 재렌더 후 다른 요소를 가리킬 수 있다.
  const sameElement = entry.movedEl.isConnected
    ? moved === entry.movedEl
    : moved.isEqualNode(entry.movedEl);
  if (!sameElement) {
    return null;
  }
  return { parent, moved, requeried: true };
};

const insertAtIndex = (parent: Element, moved: Element, targetIndex: number): boolean => {
  const siblings = Array.from(parent.children);
  const currentIndex = siblings.indexOf(moved);
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= siblings.length) {
    return false;
  }
  const withoutMoved = siblings.filter((el) => el !== moved);
  const anchor = withoutMoved[targetIndex] ?? null;
  parent.insertBefore(moved, anchor);
  return true;
};

const applyMovePosition = (
  pair: LivePair,
  anchor: ChildNode | null,
  targetIndex: number,
): boolean => {
  try {
    if (!pair.requeried) {
      if (anchor === null) {
        pair.parent.insertBefore(pair.moved, null);
        return true;
      }
      if (anchor.parentNode === pair.parent && anchor !== pair.moved) {
        pair.parent.insertBefore(pair.moved, anchor);
        return true;
      }
    }
    return insertAtIndex(pair.parent, pair.moved, targetIndex);
  } catch {
    return false;
  }
};

export const createDomMoveHistory = (deps: DomMoveHistoryDeps): DomMoveHistory => {
  const limit = Math.max(1, deps.maxDepth ?? MAX_DOM_MOVE_HISTORY);
  const undoStack: MoveHistoryEntry[] = [];
  const redoStack: MoveHistoryEntry[] = [];
  const evictedIds = new Set<string>();

  const counts = (): MoveHistoryCounts => ({
    undoCount: undoStack.length,
    redoCount: redoStack.length,
  });

  const trimUndoStack = (): void => {
    while (undoStack.length > limit) {
      const evicted = undoStack.shift();
      if (evicted === undefined) {
        continue;
      }
      evictedIds.add(evicted.moveId);
      if (evictedIds.size > limit) {
        const oldest = evictedIds.values().next().value;
        if (oldest !== undefined) {
          evictedIds.delete(oldest);
        }
      }
    }
  };

  const history: DomMoveHistory = {
    push(entry) {
      redoStack.length = 0;
      undoStack.push(entry);
      trimUndoStack();
      return counts();
    },

    undo() {
      const entry = undoStack.pop();
      if (entry === undefined) {
        return { ok: false, counts: counts() };
      }
      const pair = resolveLivePair(deps.doc, entry);
      if (
        pair === null ||
        !applyMovePosition(pair, entry.previousNextSibling, entry.mutation.fromIndex)
      ) {
        return {
          ok: false,
          moveId: entry.moveId,
          counts: counts(),
          warning: DOM_MOVE_DETACHED_WARNING,
        };
      }
      redoStack.push(entry);
      return { ok: true, moveId: entry.moveId, counts: counts() };
    },

    redo() {
      const entry = redoStack.pop();
      if (entry === undefined) {
        return { ok: false, counts: counts() };
      }
      const pair = resolveLivePair(deps.doc, entry);
      if (
        pair === null ||
        !applyMovePosition(pair, entry.appliedNextSibling, entry.mutation.toIndex)
      ) {
        return {
          ok: false,
          moveId: entry.moveId,
          counts: counts(),
          warning: DOM_MOVE_DETACHED_WARNING,
        };
      }
      undoStack.push(entry);
      trimUndoStack();
      return { ok: true, moveId: entry.moveId, counts: counts() };
    },

    revertById(moveId) {
      let index = -1;
      for (let i = undoStack.length - 1; i >= 0; i -= 1) {
        if (undoStack[i]?.moveId === moveId) {
          index = i;
          break;
        }
      }
      // 상한(FIFO) 초과로 밀려났거나 부분 전송 등으로 히스토리가 비워진 경우 DOM 을 건드리지 않고 안내한다.
      if (index < 0) {
        return { ok: false, counts: counts(), warning: DOM_MOVE_HISTORY_MISSING_WARNING };
      }
      const isTop = index === undoStack.length - 1;
      const hadRedo = redoStack.length > 0;
      const [entry] = undoStack.splice(index, 1);
      if (entry === undefined) {
        return { ok: false, counts: counts() };
      }
      // 최상단이 아닌 엔트리는 이후 이동의 앵커가 이 이동이 적용된 DOM 을 전제하므로
      // DOM 을 건드리지 않고 스택에서만 제거한 뒤 안내한다(FR-06·§7.1).
      // 최상단이라도 Redo 스택이 남아 있으면 원복 후 Redo 가 존재한 적 없는 DOM 순서를 만들므로
      // 같은 방식으로 처리하고, 개별 삭제를 새 분기로 보아 push 와 동일하게 Redo 스택을 비운다.
      if (!isTop || hadRedo) {
        if (hadRedo) {
          redoStack.length = 0;
        }
        return {
          ok: false,
          moveId: entry.moveId,
          counts: counts(),
          warning: DOM_MOVE_REVERT_BLOCKED_WARNING,
        };
      }
      const pair = resolveLivePair(deps.doc, entry);
      if (
        pair === null ||
        !applyMovePosition(pair, entry.previousNextSibling, entry.mutation.fromIndex)
      ) {
        return {
          ok: false,
          moveId: entry.moveId,
          counts: counts(),
          warning: DOM_MOVE_DETACHED_WARNING,
        };
      }
      return { ok: true, moveId: entry.moveId, counts: counts() };
    },

    revertAll(expectedMoveIds = []) {
      // FR-09.1 — 기대 이동 중 기록에 없는 것(FIFO 밀려남·기록 없음)은 DOM 원복이 불가하다.
      const missing = expectedMoveIds.some(
        (moveId) =>
          !undoStack.some((entry) => entry.moveId === moveId) &&
          !redoStack.some((entry) => entry.moveId === moveId),
      );
      let blocked = false;
      while (undoStack.length > 0) {
        if (!history.undo().ok) {
          // 하나라도 실패하면 이후(더 오래된) 엔트리의 앵커 전제가 깨지므로 중단한다.
          blocked = true;
          break;
        }
      }
      undoStack.length = 0;
      redoStack.length = 0;
      evictedIds.clear();
      const ok = !(missing || blocked);
      return ok
        ? { ok, counts: counts() }
        : { ok, counts: counts(), warning: DOM_MOVE_RESET_PARTIAL_WARNING };
    },

    clear(keepMoveIds) {
      if (keepMoveIds === undefined || keepMoveIds.size === 0) {
        undoStack.length = 0;
        redoStack.length = 0;
        evictedIds.clear();
        return;
      }
      // 소스 해석 대기 중(커밋 전)인 이동은 전송 대상이 아니므로 기록을 보존한다.
      const keepUndo = undoStack.filter((entry) => keepMoveIds.has(entry.moveId));
      const keepRedo = redoStack.filter((entry) => keepMoveIds.has(entry.moveId));
      undoStack.splice(0, undoStack.length, ...keepUndo);
      redoStack.splice(0, redoStack.length, ...keepRedo);
      // 해석 대기 중 FIFO 로 밀려난 이동은 keep 에 포함된 경우에만 보존한다(Q-1 A).
      for (const moveId of Array.from(evictedIds)) {
        if (!keepMoveIds.has(moveId)) {
          evictedIds.delete(moveId);
        }
      }
    },

    counts,

    stateOf(moveId) {
      if (undoStack.some((entry) => entry.moveId === moveId)) {
        return 'applied';
      }
      if (redoStack.some((entry) => entry.moveId === moveId)) {
        return 'undone';
      }
      if (evictedIds.has(moveId)) {
        return 'evicted';
      }
      return 'absent';
    },

    consumeEvicted(moveId) {
      evictedIds.delete(moveId);
    },
  };
  return history;
};
