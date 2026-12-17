import type { DomMoveMutation } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDomMoveHistory,
  DOM_MOVE_DETACHED_WARNING,
  DOM_MOVE_HISTORY_MISSING_WARNING,
  DOM_MOVE_RESET_PARTIAL_WARNING,
  DOM_MOVE_REVERT_BLOCKED_WARNING,
  type DomMoveHistory,
} from './dom-move-history';

const makeMutation = (overrides: Partial<DomMoveMutation> = {}): DomMoveMutation => ({
  kind: 'dom_move',
  action: 'reorder',
  movedElementSource: null,
  referenceElementSource: null,
  newPosition: 'after',
  parentSelector: '#list',
  movedSelector: '#a',
  referenceSelector: '#b',
  fromIndex: 0,
  toIndex: 1,
  ...overrides,
});

const createList = () => {
  const list = document.createElement('ul');
  list.id = 'list';
  const a = document.createElement('li');
  a.id = 'a';
  const b = document.createElement('li');
  b.id = 'b';
  const c = document.createElement('li');
  c.id = 'c';
  list.append(a, b, c);
  document.body.append(list);
  return { list, a, b, c };
};

const orderOf = (parent: Element): string[] => Array.from(parent.children).map((el) => el.id);

afterEach(() => {
  document.body.textContent = '';
});

describe('dom-move-history', () => {
  it('undoes and redoes DOM moves accurately', () => {
    const { list, a, b } = createList();
    const history = createDomMoveHistory({ doc: document });

    const previousNextSibling = a.nextSibling;
    list.insertBefore(a, b.nextSibling);
    const appliedNextSibling = a.nextSibling;
    expect(orderOf(list)).toEqual(['b', 'a', 'c']);

    history.push({
      moveId: 'm1',
      parentEl: list,
      movedEl: a,
      previousNextSibling,
      appliedNextSibling,
      siblingCount: 3,
      mutation: makeMutation({ fromIndex: 0, toIndex: 1 }),
      createdAt: 1,
    });
    expect(history.counts()).toEqual({ undoCount: 1, redoCount: 0 });

    const undone = history.undo();
    expect(undone.ok).toBe(true);
    expect(undone.moveId).toBe('m1');
    expect(undone.counts).toEqual({ undoCount: 0, redoCount: 1 });
    expect(orderOf(list)).toEqual(['a', 'b', 'c']);

    const redone = history.redo();
    expect(redone.ok).toBe(true);
    expect(redone.moveId).toBe('m1');
    expect(redone.counts).toEqual({ undoCount: 1, redoCount: 0 });
    expect(orderOf(list)).toEqual(['b', 'a', 'c']);
  });

  it('clears redo stack when a new move is pushed', () => {
    const { list, a, b, c } = createList();
    const history = createDomMoveHistory({ doc: document });

    const prev1 = a.nextSibling;
    list.insertBefore(a, b.nextSibling);
    history.push({
      moveId: 'm1',
      parentEl: list,
      movedEl: a,
      previousNextSibling: prev1,
      appliedNextSibling: a.nextSibling,
      siblingCount: 3,
      mutation: makeMutation(),
      createdAt: 1,
    });
    history.undo();
    expect(history.counts()).toEqual({ undoCount: 0, redoCount: 1 });

    const prev2 = c.nextSibling;
    list.insertBefore(c, a);
    history.push({
      moveId: 'm2',
      parentEl: list,
      movedEl: c,
      previousNextSibling: prev2,
      appliedNextSibling: c.nextSibling,
      siblingCount: 3,
      mutation: makeMutation({
        movedSelector: '#c',
        referenceSelector: '#a',
        fromIndex: 2,
        toIndex: 0,
      }),
      createdAt: 2,
    });
    expect(history.counts()).toEqual({ undoCount: 1, redoCount: 0 });
  });

  it('evicts oldest entries FIFO when exceeding maxDepth (default 50)', () => {
    const { list, a } = createList();
    const history = createDomMoveHistory({ doc: document });

    for (let i = 0; i < 55; i += 1) {
      history.push({
        moveId: `m-${i}`,
        parentEl: list,
        movedEl: a,
        previousNextSibling: a.nextSibling,
        appliedNextSibling: a.nextSibling,
        siblingCount: 3,
        mutation: makeMutation(),
        createdAt: i,
      });
    }
    expect(history.counts().undoCount).toBe(50);
    expect(history.revertById('m-0').ok).toBe(false);
    expect(history.revertById('m-54').ok).toBe(true);
  });

  it('safely aborts with warning without throwing when moved element is disconnected', () => {
    const { list, a, b } = createList();
    const history = createDomMoveHistory({ doc: document });

    const prev = a.nextSibling;
    list.insertBefore(a, b.nextSibling);
    history.push({
      moveId: 'm-detached',
      parentEl: list,
      movedEl: a,
      previousNextSibling: prev,
      appliedNextSibling: a.nextSibling,
      siblingCount: 3,
      mutation: makeMutation(),
      createdAt: 1,
    });

    // Simulate React reconciliation unmounting the moved element
    a.remove();

    const outcome = history.undo();
    expect(outcome.ok).toBe(false);
    expect(outcome.moveId).toBe('m-detached');
    expect(outcome.warning).toBe(DOM_MOVE_DETACHED_WARNING);
    expect(outcome.counts).toEqual({ undoCount: 0, redoCount: 0 });
  });

  it('aborts without moving when parent sibling count changed since commit', () => {
    const { list, a, b } = createList();
    const history = createDomMoveHistory({ doc: document });

    const prev = a.nextSibling;
    list.insertBefore(a, b.nextSibling);
    history.push({
      moveId: 'm-count',
      parentEl: list,
      movedEl: a,
      previousNextSibling: prev,
      appliedNextSibling: a.nextSibling,
      siblingCount: 3,
      mutation: makeMutation(),
      createdAt: 1,
    });

    const d = document.createElement('li');
    d.id = 'd';
    list.append(d);

    const outcome = history.undo();
    expect(outcome.ok).toBe(false);
    expect(outcome.warning).toBe(DOM_MOVE_DETACHED_WARNING);
    expect(outcome.counts).toEqual({ undoCount: 0, redoCount: 0 });
    expect(orderOf(list)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('does not move when positional selector requery resolves to a different element', () => {
    const list = document.createElement('ul');
    list.id = 'list';
    const makeItem = (text: string): HTMLLIElement => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    };
    const a = makeItem('A');
    const b = makeItem('B');
    const c = makeItem('C');
    list.append(a, b, c);
    document.body.append(list);
    const history = createDomMoveHistory({ doc: document });

    const prev = a.nextSibling;
    list.insertBefore(a, b.nextSibling);
    history.push({
      moveId: 'm-positional',
      parentEl: list,
      movedEl: a,
      previousNextSibling: prev,
      appliedNextSibling: a.nextSibling,
      siblingCount: 3,
      mutation: makeMutation({ movedSelector: '#list > li:nth-of-type(2)' }),
      createdAt: 1,
    });

    // React 재렌더링이 원래 순서의 새 노드로 교체한 상황
    list.replaceChildren(makeItem('A'), makeItem('B'), makeItem('C'));

    const outcome = history.undo();
    expect(outcome.ok).toBe(false);
    expect(outcome.warning).toBe(DOM_MOVE_DETACHED_WARNING);
    expect(Array.from(list.children).map((el) => el.textContent)).toEqual(['A', 'B', 'C']);
  });

  type Lists = Record<string, HTMLLIElement>;

  const createIdList = (ids: readonly string[]): { list: HTMLUListElement; items: Lists } => {
    const list = document.createElement('ul');
    list.id = 'list';
    const items: Lists = {};
    for (const id of ids) {
      const li = document.createElement('li');
      li.id = id;
      items[id] = li;
      list.append(li);
    }
    document.body.append(list);
    return { list, items };
  };

  // 실제 드래그 커밋과 동일하게 DOM 을 이동하고 히스토리에 기록한다.
  const commitMove = (
    history: ReturnType<typeof createDomMoveHistory>,
    list: HTMLUListElement,
    moveId: string,
    moved: Element,
    before: ChildNode | null,
  ): void => {
    const fromIndex = Array.from(list.children).indexOf(moved);
    const previousNextSibling = moved.nextSibling;
    list.insertBefore(moved, before);
    history.push({
      moveId,
      parentEl: list,
      movedEl: moved,
      previousNextSibling,
      appliedNextSibling: moved.nextSibling,
      siblingCount: list.children.length,
      mutation: makeMutation({
        movedSelector: `#${moved.id}`,
        fromIndex,
        toIndex: Array.from(list.children).indexOf(moved),
      }),
      createdAt: Date.now(),
    });
  };

  it('does not touch DOM and warns when reverting a non-top entry, keeping later undo valid', () => {
    const { list, items } = createIdList(['a', 'b', 'c']);
    const { a, b, c } = items as { a: HTMLLIElement; b: HTMLLIElement; c: HTMLLIElement };
    const history = createDomMoveHistory({ doc: document });

    commitMove(history, list, 'm1', a, null);
    expect(orderOf(list)).toEqual(['b', 'c', 'a']);
    commitMove(history, list, 'm2', c, b);
    expect(orderOf(list)).toEqual(['c', 'b', 'a']);

    const reverted = history.revertById('m1');
    expect(reverted.ok).toBe(false);
    expect(reverted.moveId).toBe('m1');
    expect(reverted.warning).toBe(DOM_MOVE_REVERT_BLOCKED_WARNING);
    expect(reverted.counts).toEqual({ undoCount: 1, redoCount: 0 });
    expect(orderOf(list)).toEqual(['c', 'b', 'a']);

    const undone = history.undo();
    expect(undone).toMatchObject({ ok: true, moveId: 'm2' });
    expect(undone.warning).toBeUndefined();
    // m1 만 적용된 상태
    expect(orderOf(list)).toEqual(['b', 'c', 'a']);
  });

  it('warns without silently succeeding when a non-top entry revert would be a no-op', () => {
    const { list, items } = createIdList(['a', 'b', 'c', 'd']);
    const { a, b } = items as { a: HTMLLIElement; b: HTMLLIElement };
    const history = createDomMoveHistory({ doc: document });

    commitMove(history, list, 'm1', a, null);
    commitMove(history, list, 'm2', b, null);
    expect(orderOf(list)).toEqual(['c', 'd', 'a', 'b']);

    const reverted = history.revertById('m1');
    expect(reverted.ok).toBe(false);
    expect(reverted.warning).toBe(DOM_MOVE_REVERT_BLOCKED_WARNING);
    expect(orderOf(list)).toEqual(['c', 'd', 'a', 'b']);

    expect(history.undo()).toMatchObject({ ok: true, moveId: 'm2' });
    // m1 만 적용된 상태
    expect(orderOf(list)).toEqual(['b', 'c', 'd', 'a']);
  });

  it('reverts the top entry in DOM as before', () => {
    const { list, items } = createIdList(['a', 'b', 'c']);
    const { a, c } = items as { a: HTMLLIElement; c: HTMLLIElement };
    const history = createDomMoveHistory({ doc: document });

    commitMove(history, list, 'm1', a, null);
    commitMove(history, list, 'm2', c, null);
    expect(orderOf(list)).toEqual(['b', 'a', 'c']);

    const reverted = history.revertById('m2');
    expect(reverted).toMatchObject({ ok: true, moveId: 'm2' });
    expect(reverted.warning).toBeUndefined();
    expect(orderOf(list)).toEqual(['b', 'c', 'a']);

    expect(history.undo()).toMatchObject({ ok: true, moveId: 'm1' });
    expect(orderOf(list)).toEqual(['a', 'b', 'c']);
  });

  it('does not touch DOM and clears redo when reverting the top entry while redo is non-empty', () => {
    const { list, items } = createIdList(['a', 'b', 'c']);
    const { a, c } = items as { a: HTMLLIElement; c: HTMLLIElement };
    const history = createDomMoveHistory({ doc: document });

    commitMove(history, list, 'm1', a, null);
    commitMove(history, list, 'm2', c, null);
    expect(orderOf(list)).toEqual(['b', 'a', 'c']);
    expect(history.undo()).toMatchObject({ ok: true, moveId: 'm2' });
    expect(orderOf(list)).toEqual(['b', 'c', 'a']);
    expect(history.counts()).toEqual({ undoCount: 1, redoCount: 1 });

    const reverted = history.revertById('m1');
    expect(reverted.ok).toBe(false);
    expect(reverted.moveId).toBe('m1');
    expect(reverted.warning).toBe(DOM_MOVE_REVERT_BLOCKED_WARNING);
    expect(reverted.counts).toEqual({ undoCount: 0, redoCount: 0 });
    expect(orderOf(list)).toEqual(['b', 'c', 'a']);

    // Redo 가 존재한 적 없는 DOM 순서를 만들지 않는다.
    expect(history.redo()).toEqual({ ok: false, counts: { undoCount: 0, redoCount: 0 } });
    expect(orderOf(list)).toEqual(['b', 'c', 'a']);
  });

  it('warns with refresh guidance when the entry is missing (FIFO trimmed or cleared)', () => {
    const { list, items } = createIdList(['a', 'b', 'c']);
    const { a } = items as { a: HTMLLIElement };
    const history = createDomMoveHistory({ doc: document });

    commitMove(history, list, 'm1', a, null);
    history.clear();

    const reverted = history.revertById('m1');
    expect(reverted.ok).toBe(false);
    expect(reverted.moveId).toBeUndefined();
    expect(reverted.warning).toBe(DOM_MOVE_HISTORY_MISSING_WARNING);
    expect(reverted.counts).toEqual({ undoCount: 0, redoCount: 0 });
    expect(orderOf(list)).toEqual(['b', 'c', 'a']);
  });
});

describe('dom-move-history Reset·state (FR-09)', () => {
  const pushMove = (
    history: DomMoveHistory,
    list: Element,
    moved: Element,
    anchor: ChildNode | null,
    moveId: string,
    fromIndex: number,
    toIndex: number,
  ): void => {
    const previousNextSibling = moved.nextSibling;
    list.insertBefore(moved, anchor);
    history.push({
      moveId,
      parentEl: list,
      movedEl: moved,
      previousNextSibling,
      appliedNextSibling: moved.nextSibling,
      siblingCount: list.children.length,
      mutation: makeMutation({ movedSelector: `#${moved.id}`, fromIndex, toIndex }),
      createdAt: 1,
    });
  };

  it('reports applied / undone / absent via stateOf', () => {
    const { list, a, b } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushMove(history, list, a, b.nextSibling, 'm1', 0, 1);

    expect(history.stateOf('m1')).toBe('applied');
    history.undo();
    expect(history.stateOf('m1')).toBe('undone');
    history.clear();
    expect(history.stateOf('m1')).toBe('absent');
  });

  it('revertAll restores DOM order LIFO and clears both stacks', () => {
    const { list, a, b, c } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushMove(history, list, a, b.nextSibling, 'm1', 0, 1);
    pushMove(history, list, c, b, 'm2', 2, 0);
    expect(orderOf(list)).toEqual(['c', 'b', 'a']);

    const outcome = history.revertAll(['m1', 'm2']);

    expect(outcome).toEqual({ ok: true, counts: { undoCount: 0, redoCount: 0 } });
    expect(orderOf(list)).toEqual(['a', 'b', 'c']);
    expect(history.counts()).toEqual({ undoCount: 0, redoCount: 0 });
  });

  it('revertAll stops at the first unrecoverable entry and warns', () => {
    const { list, a, b, c } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushMove(history, list, a, b.nextSibling, 'm1', 0, 1);
    pushMove(history, list, c, b, 'm2', 2, 0);
    c.remove();

    const outcome = history.revertAll(['m1', 'm2']);

    expect(outcome.ok).toBe(false);
    expect(outcome.warning).toBe(DOM_MOVE_RESET_PARTIAL_WARNING);
    expect(outcome.counts).toEqual({ undoCount: 0, redoCount: 0 });
    // 최상단 실패 후 더 오래된 m1 은 건드리지 않는다.
    expect(orderOf(list)).toEqual(['b', 'a']);
    expect(history.stateOf('m1')).toBe('absent');
  });

  it('revertAll warns when an expected move has no history entry', () => {
    const { list, a, b } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushMove(history, list, a, b.nextSibling, 'm1', 0, 1);

    const outcome = history.revertAll(['m1', 'ghost']);

    expect(outcome.ok).toBe(false);
    expect(outcome.warning).toBe(DOM_MOVE_RESET_PARTIAL_WARNING);
    expect(orderOf(list)).toEqual(['a', 'b', 'c']);
  });

  it('clear(keep) keeps entries for moves still pending resolve', () => {
    const { list, a, b, c } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushMove(history, list, a, b.nextSibling, 'm1', 0, 1);
    pushMove(history, list, c, b, 'm2', 2, 0);

    history.clear(new Set(['m2']));

    expect(history.counts()).toEqual({ undoCount: 1, redoCount: 0 });
    expect(history.stateOf('m1')).toBe('absent');
    expect(history.stateOf('m2')).toBe('applied');
  });

  const pushManyMoves = (
    history: DomMoveHistory,
    list: Element,
    moved: Element,
    count: number,
  ): void => {
    for (let i = 0; i < count; i += 1) {
      history.push({
        moveId: `m-${i}`,
        parentEl: list,
        movedEl: moved,
        previousNextSibling: moved.nextSibling,
        appliedNextSibling: moved.nextSibling,
        siblingCount: 3,
        mutation: makeMutation(),
        createdAt: i,
      });
    }
  };

  it('reports evicted stateOf for FIFO overflow and consumes it on request', () => {
    const { list, a } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushManyMoves(history, list, a, 55);

    expect(history.stateOf('m-0')).toBe('evicted');
    expect(history.stateOf('m-0')).toBe('evicted');
    expect(history.stateOf('m-54')).toBe('applied');

    history.consumeEvicted('m-0');
    expect(history.stateOf('m-0')).toBe('absent');
    expect(history.stateOf('m-1')).toBe('evicted');

    history.clear();
    expect(history.stateOf('m-1')).toBe('absent');
  });

  it('clear(keep) preserves kept evicted ids and drops the rest (Q-1 A)', () => {
    const { list, a } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushManyMoves(history, list, a, 55);

    history.clear(new Set(['m-1', 'm-54']));

    expect(history.counts()).toEqual({ undoCount: 1, redoCount: 0 });
    expect(history.stateOf('m-1')).toBe('evicted');
    expect(history.stateOf('m-0')).toBe('absent');
    expect(history.stateOf('m-2')).toBe('absent');
    expect(history.stateOf('m-54')).toBe('applied');
  });

  it('revertAll clears evicted ids', () => {
    const { list, a } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushManyMoves(history, list, a, 55);
    expect(history.stateOf('m-0')).toBe('evicted');

    const outcome = history.revertAll();

    expect(outcome.ok).toBe(true);
    expect(outcome.counts).toEqual({ undoCount: 0, redoCount: 0 });
    expect(history.stateOf('m-0')).toBe('absent');
  });

  it('caps evicted ids at maxDepth, dropping the oldest evicted record (NFR-02)', () => {
    const { list, a } = createList();
    const history = createDomMoveHistory({ doc: document });
    pushManyMoves(history, list, a, 101);

    expect(history.counts().undoCount).toBe(50);
    expect(history.stateOf('m-0')).toBe('absent');
    expect(history.stateOf('m-1')).toBe('evicted');
    expect(history.stateOf('m-50')).toBe('evicted');
    expect(history.stateOf('m-51')).toBe('applied');
    expect(history.stateOf('m-100')).toBe('applied');
  });
});
