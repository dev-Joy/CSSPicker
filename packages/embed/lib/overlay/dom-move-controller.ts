import {
  MAX_DOM_MOVE_SELECTOR_LENGTH,
  type DomMoveMutation,
  type DomMovePosition,
  type ReactTarget,
  type SourceLocation,
} from '@csspicker/shared';
import { buildUniqueSelector } from '../document-target/build-unique-selector';
import { uuidV4 } from '../ids/uuid';
import { POINTER_MOVE_THRESHOLD_PX } from './controller';
import type { DomMoveHistory, MoveHistoryCounts } from './dom-move-history';
import type { DropIndicator, DropIndicatorLine } from './drop-indicator';
import { isOwnOverlayElement, type PickExclusion } from './pick-guard';

// FR-01·FR-02·FR-03·NFR-05 — Pointer Events 기반 같은 부모 형제 순서 변경(reorder) 컨트롤러.
// HTML5 Drag & Drop API(draggable/dragstart/dragover/drop)는 일절 사용하지 않는다.

export type DomMoveResolvedSources = {
  readonly movedElementSource: SourceLocation | null;
  readonly referenceElementSource: SourceLocation | null;
  readonly movedReactTarget?: ReactTarget;
  readonly referenceReactTarget?: ReactTarget;
  readonly listKeyHint?: string;
};

export type DomMoveCommitEvent = {
  readonly moveId: string;
  readonly mutation: DomMoveMutation;
  readonly counts: MoveHistoryCounts;
  // FR-09.4 — 소스 해석 대기 중 Undo 된 이동. 큐에 가시 항목으로 남기지 않는다.
  readonly undone: boolean;
};

export type DomMoveControllerDeps = {
  readonly doc: Document;
  readonly dropIndicator: DropIndicator;
  readonly history: DomMoveHistory;
  readonly onCommit: (event: DomMoveCommitEvent) => void;
  readonly onCancel?: () => void;
  readonly resolveSources?: (
    moveId: string,
    movedEl: Element,
    referenceEl: Element,
  ) => Promise<DomMoveResolvedSources> | DomMoveResolvedSources;
  readonly elementAt?: (x: number, y: number) => Element | null;
  readonly isExcluded?: PickExclusion;
  readonly newMoveId?: () => string;
  readonly now?: () => number;
  readonly requestFrame?: (callback: () => void) => number;
  readonly cancelFrame?: (id: number) => void;
};

export type DomMoveController = {
  enable(): void;
  disable(): void;
  isActive(): boolean;
  destroy(): void;
};

type Axis = 'horizontal' | 'vertical';

type DropCandidate = {
  readonly referenceEl: Element;
  readonly newPosition: DomMovePosition;
  readonly toIndex: number;
  readonly line: DropIndicatorLine;
};

type DragSession = {
  readonly movedEl: Element;
  readonly parentEl: Element;
  readonly siblings: readonly Element[];
  readonly fromIndex: number;
  readonly startX: number;
  readonly startY: number;
  dragging: boolean;
  axis: Axis;
  lastX: number;
  lastY: number;
  candidate: DropCandidate | null;
};

const BLOCKED_TAGS = new Set(['html', 'body', 'head']);

const timers = globalThis as unknown as {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

const clampSelector = (selector: string, fallbackTag: string): string => {
  const trimmed = selector.trim();
  const base = trimmed.length > 0 ? trimmed : fallbackTag;
  return base.length > MAX_DOM_MOVE_SELECTOR_LENGTH
    ? base.slice(0, MAX_DOM_MOVE_SELECTOR_LENGTH)
    : base;
};

const selectorOf = (element: Element, doc: Document): string => {
  const built = buildUniqueSelector(element, doc).selector;
  return clampSelector(built, element.tagName.toLowerCase());
};

const detectAxis = (doc: Document, parentEl: Element, siblings: readonly Element[]): Axis => {
  const view = doc.defaultView;
  if (view !== null && typeof view.getComputedStyle === 'function') {
    try {
      const style = view.getComputedStyle(parentEl);
      if (style.display.includes('flex')) {
        return style.flexDirection.startsWith('column') ? 'vertical' : 'horizontal';
      }
    } catch {
      // fall through to geometry heuristic
    }
  }
  if (siblings.length >= 2) {
    const first = siblings[0]?.getBoundingClientRect();
    const second = siblings[1]?.getBoundingClientRect();
    if (first !== undefined && second !== undefined) {
      const dx = Math.abs(second.left - first.left);
      const dy = Math.abs(second.top - first.top);
      if (dx > dy) {
        return 'horizontal';
      }
    }
  }
  return 'vertical';
};

const computeDropCandidate = (
  session: DragSession,
  pointerX: number,
  pointerY: number,
): DropCandidate | null => {
  let bestEl: Element | null = null;
  let bestRect: DOMRect | null = null;
  let bestIndex = -1;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let i = 0; i < session.siblings.length; i += 1) {
    const sibling = session.siblings[i];
    if (sibling === undefined || sibling === session.movedEl) {
      continue;
    }
    const rect = sibling.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dist = Math.hypot(pointerX - cx, pointerY - cy);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestEl = sibling;
      bestRect = rect;
      bestIndex = i;
    }
  }

  if (bestEl === null || bestRect === null || bestIndex < 0) {
    return null;
  }

  const isHorizontal = session.axis === 'horizontal';
  const newPosition: DomMovePosition = isHorizontal
    ? pointerX < bestRect.left + bestRect.width / 2
      ? 'before'
      : 'after'
    : pointerY < bestRect.top + bestRect.height / 2
      ? 'before'
      : 'after';

  const insertSlot = newPosition === 'before' ? bestIndex : bestIndex + 1;
  const toIndex = session.fromIndex < insertSlot ? insertSlot - 1 : insertSlot;

  const line: DropIndicatorLine = isHorizontal
    ? {
        x: newPosition === 'before' ? bestRect.left : bestRect.right,
        y: bestRect.top,
        length: bestRect.height,
        orientation: 'vertical',
      }
    : {
        x: bestRect.left,
        y: newPosition === 'before' ? bestRect.top : bestRect.bottom,
        length: bestRect.width,
        orientation: 'horizontal',
      };

  return { referenceEl: bestEl, newPosition, toIndex, line };
};

export const createDomMoveController = (deps: DomMoveControllerDeps): DomMoveController => {
  const elementAt =
    deps.elementAt ??
    ((x: number, y: number) => {
      try {
        return deps.doc.elementFromPoint(x, y);
      } catch {
        return null;
      }
    });
  const isExcluded = deps.isExcluded ?? isOwnOverlayElement;
  const now = deps.now ?? (() => Date.now());
  const nextMoveId = deps.newMoveId ?? uuidV4;

  let active = false;
  let session: DragSession | null = null;
  let frameScheduled = false;
  let cancelScheduledFrame: (() => void) | null = null;

  const cancelFrame = (): void => {
    if (cancelScheduledFrame !== null) {
      cancelScheduledFrame();
      cancelScheduledFrame = null;
    }
    frameScheduled = false;
  };

  const scheduleFrame = (callback: () => void): void => {
    if (frameScheduled) {
      return;
    }
    frameScheduled = true;
    const view = deps.doc.defaultView;
    const raf = deps.requestFrame ?? view?.requestAnimationFrame?.bind(view);
    const caf = deps.cancelFrame ?? view?.cancelAnimationFrame?.bind(view);
    if (raf !== undefined && caf !== undefined) {
      const id = raf(() => {
        frameScheduled = false;
        cancelScheduledFrame = null;
        callback();
      });
      cancelScheduledFrame = () => caf(id);
      return;
    }
    const handle = timers.setTimeout(() => {
      frameScheduled = false;
      cancelScheduledFrame = null;
      callback();
    }, 0);
    cancelScheduledFrame = () => timers.clearTimeout(handle);
  };

  const clearSession = (): void => {
    cancelFrame();
    session = null;
    deps.dropIndicator.hide();
  };

  const updateIndicator = (): void => {
    if (session === null || !session.dragging) {
      return;
    }
    const candidate = computeDropCandidate(session, session.lastX, session.lastY);
    session.candidate = candidate;
    if (candidate === null || candidate.toIndex === session.fromIndex) {
      deps.dropIndicator.hide();
      return;
    }
    deps.dropIndicator.show(candidate.line);
  };

  const onPointerDown = (event: Event): void => {
    if (!active) {
      return;
    }
    const pointer = event as PointerEvent;
    if (pointer.button !== 0) {
      return;
    }
    const hit = elementAt(pointer.clientX, pointer.clientY);
    if (hit === null || isExcluded(hit)) {
      return;
    }
    if (BLOCKED_TAGS.has(hit.tagName.toLowerCase())) {
      return;
    }
    const parentEl = hit.parentElement;
    if (parentEl === null || parentEl.children.length <= 1) {
      return;
    }
    const siblings = Array.from(parentEl.children);
    const fromIndex = siblings.indexOf(hit);
    if (fromIndex < 0) {
      return;
    }

    pointer.preventDefault();
    pointer.stopPropagation();

    session = {
      movedEl: hit,
      parentEl,
      siblings,
      fromIndex,
      startX: pointer.clientX,
      startY: pointer.clientY,
      dragging: false,
      axis: detectAxis(deps.doc, parentEl, siblings),
      lastX: pointer.clientX,
      lastY: pointer.clientY,
      candidate: null,
    };
  };

  const onPointerMove = (event: Event): void => {
    if (!active || session === null) {
      return;
    }
    const pointer = event as PointerEvent;
    session.lastX = pointer.clientX;
    session.lastY = pointer.clientY;
    if (!session.dragging) {
      const dist = Math.hypot(pointer.clientX - session.startX, pointer.clientY - session.startY);
      if (dist < POINTER_MOVE_THRESHOLD_PX) {
        return;
      }
      session.dragging = true;
    }
    pointer.preventDefault();
    scheduleFrame(updateIndicator);
  };

  const onPointerUp = (event: Event): void => {
    if (!active || session === null) {
      return;
    }
    const pointer = event as PointerEvent;
    const current = session;
    current.lastX = pointer.clientX;
    current.lastY = pointer.clientY;
    const candidate = current.dragging
      ? computeDropCandidate(current, current.lastX, current.lastY)
      : null;

    clearSession();

    if (
      candidate === null ||
      candidate.toIndex === current.fromIndex ||
      !current.parentEl.isConnected ||
      !current.movedEl.isConnected ||
      current.movedEl.parentElement !== current.parentEl ||
      candidate.referenceEl.parentElement !== current.parentEl
    ) {
      return;
    }

    pointer.preventDefault();
    pointer.stopPropagation();

    const previousNextSibling = current.movedEl.nextSibling;
    const anchorNode =
      candidate.newPosition === 'before'
        ? candidate.referenceEl
        : candidate.referenceEl.nextSibling;

    current.parentEl.insertBefore(current.movedEl, anchorNode);
    const appliedNextSibling = current.movedEl.nextSibling;

    const moveId = nextMoveId();
    const baseMutation: DomMoveMutation = {
      kind: 'dom_move',
      action: 'reorder',
      movedElementSource: null,
      referenceElementSource: null,
      newPosition: candidate.newPosition,
      parentSelector: selectorOf(current.parentEl, deps.doc),
      movedSelector: selectorOf(current.movedEl, deps.doc),
      referenceSelector: selectorOf(candidate.referenceEl, deps.doc),
      fromIndex: current.fromIndex,
      toIndex: candidate.toIndex,
    };

    deps.history.push({
      moveId,
      parentEl: current.parentEl,
      movedEl: current.movedEl,
      previousNextSibling,
      appliedNextSibling,
      siblingCount: current.parentEl.children.length,
      mutation: baseMutation,
      createdAt: now(),
    });

    // FR-09.4 — 확정 시점의 히스토리 상태로 커밋한다. clear 등으로 기록이 사라졌으면 커밋하지 않는다.
    // FIFO 상한 초과로 밀려난(evicted) 이동은 DOM 에 적용됐으므로 기록을 소비하고 커밋한다.
    const finish = (mutation: DomMoveMutation): void => {
      const state = deps.history.stateOf(moveId);
      if (state === 'absent') {
        return;
      }
      if (state === 'evicted') {
        deps.history.consumeEvicted(moveId);
      }
      deps.onCommit({
        moveId,
        mutation,
        counts: deps.history.counts(),
        undone: state === 'undone',
      });
    };

    if (deps.resolveSources === undefined) {
      finish(baseMutation);
      return;
    }

    void Promise.resolve(deps.resolveSources(moveId, current.movedEl, candidate.referenceEl)).then(
      (resolved) => {
        const finalMutation: DomMoveMutation = {
          ...baseMutation,
          movedElementSource: resolved.movedElementSource,
          referenceElementSource: resolved.referenceElementSource,
          ...(resolved.movedReactTarget === undefined
            ? {}
            : { movedReactTarget: resolved.movedReactTarget }),
          ...(resolved.referenceReactTarget === undefined
            ? {}
            : { referenceReactTarget: resolved.referenceReactTarget }),
          ...(resolved.listKeyHint === undefined ? {} : { listKeyHint: resolved.listKeyHint }),
        };
        finish(finalMutation);
      },
      () => {
        finish(baseMutation);
      },
    );
  };

  const onPointerCancel = (): void => {
    if (session !== null) {
      clearSession();
    }
  };

  const onBlur = (): void => {
    if (session !== null) {
      clearSession();
    }
  };

  const onScroll = (): void => {
    if (session !== null && session.dragging) {
      scheduleFrame(updateIndicator);
    }
  };

  const onKeyDown = (event: Event): void => {
    if (!active) {
      return;
    }
    const keyEvent = event as KeyboardEvent;
    if (keyEvent.key !== 'Escape' || keyEvent.isComposing) {
      return;
    }
    keyEvent.preventDefault();
    keyEvent.stopPropagation();
    if (session !== null) {
      clearSession();
      return;
    }
    disable();
    deps.onCancel?.();
  };

  const attachListeners = (): void => {
    const view = deps.doc.defaultView;
    deps.doc.addEventListener('pointerdown', onPointerDown, true);
    deps.doc.addEventListener('pointermove', onPointerMove, true);
    deps.doc.addEventListener('pointerup', onPointerUp, true);
    deps.doc.addEventListener('pointercancel', onPointerCancel, true);
    deps.doc.addEventListener('keydown', onKeyDown, true);
    deps.doc.addEventListener('scroll', onScroll, true);
    view?.addEventListener('blur', onBlur);
  };

  const detachListeners = (): void => {
    const view = deps.doc.defaultView;
    deps.doc.removeEventListener('pointerdown', onPointerDown, true);
    deps.doc.removeEventListener('pointermove', onPointerMove, true);
    deps.doc.removeEventListener('pointerup', onPointerUp, true);
    deps.doc.removeEventListener('pointercancel', onPointerCancel, true);
    deps.doc.removeEventListener('keydown', onKeyDown, true);
    deps.doc.removeEventListener('scroll', onScroll, true);
    view?.removeEventListener('blur', onBlur);
  };

  const disable = (): void => {
    if (!active) {
      return;
    }
    active = false;
    clearSession();
    detachListeners();
  };

  return {
    enable() {
      if (active) {
        return;
      }
      active = true;
      attachListeners();
    },
    disable,
    isActive() {
      return active;
    },
    destroy() {
      disable();
    },
  };
};
