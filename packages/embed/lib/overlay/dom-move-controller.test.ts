import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createDomMoveController,
  type DomMoveCommitEvent,
  type DomMoveControllerDeps,
  type DomMoveResolvedSources,
} from './dom-move-controller';
import { createDomMoveHistory } from './dom-move-history';
import { createDropIndicator } from './drop-indicator';
import { createOverlayHost, OVERLAY_HOST_ID } from './host';

const mockRect = (
  el: Element,
  rect: { left: number; top: number; width: number; height: number },
) => {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
    left: rect.left,
    top: rect.top,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    width: rect.width,
    height: rect.height,
    x: rect.left,
    y: rect.top,
    toJSON: () => ({}),
  });
};

const pointerEvent = (type: string, x: number, y: number, button = 0): Event => {
  const ev = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button,
  });
  return ev;
};

afterEach(() => {
  document.body.textContent = '';
  document.getElementById(OVERLAY_HOST_ID)?.remove();
  vi.restoreAllMocks();
});

describe('dom-move-controller', () => {
  const setupVerticalList = (extra: Partial<DomMoveControllerDeps> = {}) => {
    const list = document.createElement('div');
    list.id = 'list';
    const a = document.createElement('div');
    a.id = 'a';
    const b = document.createElement('div');
    b.id = 'b';
    const c = document.createElement('div');
    c.id = 'c';
    list.append(a, b, c);
    document.body.append(list);

    mockRect(a, { left: 0, top: 0, width: 200, height: 40 });
    mockRect(b, { left: 0, top: 40, width: 200, height: 40 });
    mockRect(c, { left: 0, top: 80, width: 200, height: 40 });

    const overlay = createOverlayHost(document);
    const dropIndicator = createDropIndicator(document, overlay.shadow);
    const history = createDomMoveHistory({ doc: document });
    const commits: DomMoveCommitEvent[] = [];

    const controller = createDomMoveController({
      doc: document,
      dropIndicator,
      history,
      elementAt: (_x, y) => (y < 40 ? a : y < 80 ? b : c),
      onCommit: (event) => commits.push(event),
      requestFrame: (cb) => {
        cb();
        return 1;
      },
      cancelFrame: () => undefined,
      newMoveId: () => '0f8fad5b-d9cb-469f-a165-70867728950e',
      ...extra,
    });

    return { list, a, b, c, overlay, dropIndicator, history, commits, controller };
  };

  it('reorders siblings via Pointer Events, shows Drop Indicator, and never uses HTML5 DnD API', () => {
    const addSpy = vi.spyOn(document, 'addEventListener');
    const { list, overlay, commits, controller } = setupVerticalList();
    controller.enable();

    const registeredTypes = addSpy.mock.calls.map((call) => call[0]);
    expect(registeredTypes).not.toContain('dragstart');
    expect(registeredTypes).not.toContain('dragover');
    expect(registeredTypes).not.toContain('drop');

    // Drag #a (top 0..40) to bottom half of #c (top 80..120 -> y=110)
    document.dispatchEvent(pointerEvent('pointerdown', 50, 20));
    document.dispatchEvent(pointerEvent('pointermove', 50, 110));

    const indicator = overlay.shadow.querySelector('[data-cp-drop-indicator]') as HTMLElement;
    expect(indicator.style.display).toBe('block');
    expect(indicator.style.width).toBe('200px');

    document.dispatchEvent(pointerEvent('pointerup', 50, 110));

    expect(indicator.style.display).toBe('none');
    expect(Array.from(list.children).map((el) => el.id)).toEqual(['b', 'c', 'a']);
    expect(commits).toHaveLength(1);
    expect(commits[0]?.mutation.action).toBe('reorder');
    expect(commits[0]?.mutation.fromIndex).toBe(0);
    expect(commits[0]?.mutation.toIndex).toBe(2);
    expect(commits[0]?.mutation.newPosition).toBe('after');
    controller.destroy();
  });

  it('treats fromIndex === toIndex drop as no-op', () => {
    const { list, commits, controller } = setupVerticalList();
    controller.enable();

    // Drag #a to top half of #b (before #b == index 0, same as fromIndex)
    document.dispatchEvent(pointerEvent('pointerdown', 50, 20));
    document.dispatchEvent(pointerEvent('pointermove', 50, 45));
    document.dispatchEvent(pointerEvent('pointerup', 50, 45));

    expect(Array.from(list.children).map((el) => el.id)).toEqual(['a', 'b', 'c']);
    expect(commits).toHaveLength(0);
    controller.destroy();
  });

  it('ignores single-child containers and does not reparent across containers', () => {
    const soloParent = document.createElement('div');
    const solo = document.createElement('div');
    soloParent.append(solo);
    document.body.append(soloParent);
    mockRect(solo, { left: 0, top: 0, width: 100, height: 40 });

    const overlay = createOverlayHost(document);
    const dropIndicator = createDropIndicator(document, overlay.shadow);
    const history = createDomMoveHistory({ doc: document });
    const commits: DomMoveCommitEvent[] = [];

    const controller = createDomMoveController({
      doc: document,
      dropIndicator,
      history,
      elementAt: () => solo,
      onCommit: (event) => commits.push(event),
    });
    controller.enable();

    document.dispatchEvent(pointerEvent('pointerdown', 10, 10));
    document.dispatchEvent(pointerEvent('pointermove', 10, 80));
    document.dispatchEvent(pointerEvent('pointerup', 10, 80));

    expect(commits).toHaveLength(0);
    expect(solo.parentElement).toBe(soloParent);
    controller.destroy();
  });

  it('cancels active drag on pointercancel and Escape without mutating DOM', () => {
    const { list, overlay, commits, controller } = setupVerticalList();
    controller.enable();

    document.dispatchEvent(pointerEvent('pointerdown', 50, 20));
    document.dispatchEvent(pointerEvent('pointermove', 50, 110));
    document.dispatchEvent(new Event('pointercancel', { bubbles: true }));
    document.dispatchEvent(pointerEvent('pointerup', 50, 110));

    expect(Array.from(list.children).map((el) => el.id)).toEqual(['a', 'b', 'c']);
    expect(commits).toHaveLength(0);

    document.dispatchEvent(pointerEvent('pointerdown', 50, 20));
    document.dispatchEvent(pointerEvent('pointermove', 50, 110));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.dispatchEvent(pointerEvent('pointerup', 50, 110));

    const indicator = overlay.shadow.querySelector('[data-cp-drop-indicator]') as HTMLElement;
    expect(indicator.style.display).toBe('none');
    expect(Array.from(list.children).map((el) => el.id)).toEqual(['a', 'b', 'c']);
    expect(commits).toHaveLength(0);
    controller.destroy();
  });

  it('keeps the mode on Escape during IME composition (INT-20261224-130821 U-8)', () => {
    const onCancel = vi.fn();
    const { controller } = setupVerticalList({ onCancel });
    controller.enable();
    const escape = (isComposing: boolean) =>
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing });

    const composing = escape(true);
    document.dispatchEvent(composing);
    expect(controller.isActive()).toBe(true);
    expect(onCancel).not.toHaveBeenCalled();
    expect(composing.defaultPrevented).toBe(false);

    document.dispatchEvent(escape(false));
    expect(controller.isActive()).toBe(false);
    expect(onCancel).toHaveBeenCalledTimes(1);
    controller.destroy();
  });

  describe('pre-commit history changes (FR-09.4)', () => {
    const EMPTY_SOURCES: DomMoveResolvedSources = {
      movedElementSource: null,
      referenceElementSource: null,
    };

    const setupDeferred = (extra: Partial<DomMoveControllerDeps> = {}) => {
      let release: (sources: DomMoveResolvedSources) => void = () => undefined;
      const resolveSources = () =>
        new Promise<DomMoveResolvedSources>((resolve) => {
          release = resolve;
        });
      const ctx = setupVerticalList({ resolveSources, ...extra });
      ctx.controller.enable();
      document.dispatchEvent(pointerEvent('pointerdown', 50, 20));
      document.dispatchEvent(pointerEvent('pointermove', 50, 110));
      document.dispatchEvent(pointerEvent('pointerup', 50, 110));
      return {
        ...ctx,
        settle: async () => {
          release(EMPTY_SOURCES);
          await Promise.resolve();
          await Promise.resolve();
        },
      };
    };

    it('commits as undone with the latest counts when undone before resolve', async () => {
      const ctx = setupDeferred();
      expect(ctx.commits).toHaveLength(0);
      ctx.history.undo();

      await ctx.settle();

      expect(ctx.commits).toHaveLength(1);
      expect(ctx.commits[0]?.undone).toBe(true);
      expect(ctx.commits[0]?.counts).toEqual({ undoCount: 0, redoCount: 1 });
      ctx.controller.destroy();
    });

    it('suppresses the commit when history was cleared before resolve', async () => {
      const ctx = setupDeferred();
      ctx.history.clear();

      await ctx.settle();

      expect(ctx.commits).toHaveLength(0);
      ctx.controller.destroy();
    });

    const setupOverflowPending = () => {
      const pending = new Map<string, (sources: DomMoveResolvedSources) => void>();
      let seq = 0;
      const ctx = setupVerticalList({
        resolveSources: (moveId) =>
          new Promise<DomMoveResolvedSources>((resolve) => {
            pending.set(moveId, resolve);
          }),
        newMoveId: () => `move-${seq++}`,
        elementAt: () => document.getElementById('list')?.firstElementChild ?? null,
      });
      ctx.controller.enable();
      return { ...ctx, pending };
    };

    const dragFirstToBottom = (): void => {
      document.dispatchEvent(pointerEvent('pointerdown', 50, 20));
      document.dispatchEvent(pointerEvent('pointermove', 50, 110));
      document.dispatchEvent(pointerEvent('pointerup', 50, 110));
    };

    const settlePending = async (
      pending: Map<string, (sources: DomMoveResolvedSources) => void>,
    ): Promise<void> => {
      for (const release of pending.values()) {
        release(EMPTY_SOURCES);
      }
      await Promise.resolve();
      await Promise.resolve();
    };

    it('commits the first move when history overflows while source resolve is pending', async () => {
      const ctx = setupOverflowPending();

      dragFirstToBottom();
      for (let i = 0; i < 50; i += 1) {
        dragFirstToBottom();
      }

      expect(ctx.pending.size).toBe(51);
      expect(ctx.history.counts().undoCount).toBe(50);
      expect(ctx.commits).toHaveLength(0);

      await settlePending(ctx.pending);

      expect(ctx.commits).toHaveLength(51);
      expect(ctx.commits.map((event) => event.moveId)).toContain('move-0');
      expect(ctx.commits.map((event) => event.moveId)).toEqual(
        Array.from({ length: 51 }, (_, i) => `move-${i}`),
      );
      ctx.controller.destroy();
    });

    it('keeps evicted pending move when clear keeps pending moves', async () => {
      const ctx = setupOverflowPending();

      dragFirstToBottom();
      for (let i = 0; i < 50; i += 1) {
        dragFirstToBottom();
      }
      ctx.history.clear(new Set(ctx.pending.keys()));

      await settlePending(ctx.pending);

      expect(ctx.commits).toHaveLength(51);
      expect(ctx.commits.map((event) => event.moveId)).toContain('move-0');
      ctx.controller.destroy();
    });

    it('commits as visible when redone before resolve', async () => {
      const ctx = setupDeferred();
      ctx.history.undo();
      ctx.history.redo();

      await ctx.settle();

      expect(ctx.commits).toHaveLength(1);
      expect(ctx.commits[0]?.undone).toBe(false);
      expect(ctx.commits[0]?.counts).toEqual({ undoCount: 1, redoCount: 0 });
      ctx.controller.destroy();
    });
  });

  it('defaults moveId to a UUID v4 when crypto.randomUUID is unavailable (FR-09.5)', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: (array: Uint8Array) => array.fill(0x5a),
    });
    try {
      const ctx = setupVerticalList({ newMoveId: undefined });
      ctx.controller.enable();
      document.dispatchEvent(pointerEvent('pointerdown', 50, 20));
      document.dispatchEvent(pointerEvent('pointermove', 50, 110));
      document.dispatchEvent(pointerEvent('pointerup', 50, 110));

      expect(ctx.commits[0]?.moveId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      // 고정 id 가 아닌 기본 uuidV4(getRandomValues 폴백) 경로임을 확인한다.
      expect(ctx.commits[0]?.moveId).toBe('5a5a5a5a-5a5a-4a5a-9a5a-5a5a5a5a5a5a');
      ctx.controller.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
