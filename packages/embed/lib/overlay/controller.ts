import { MAX_LAYER_SELECTION_INDEX, type LayerSelection } from '../pick/layer-selection';
import type { Highlight, HighlightRect } from './highlight';
import type { OverlayHost } from './host';
import { createLayerMenu, type LayerMenuItem } from './layer-menu';
import { isOwnOverlayElement, type PickExclusion } from './pick-guard';

// FR-02·FR-05·FR-07 — Pick 입력 가로채기: 캡처 단계 pointermove/click/keydown/wheel/contextmenu.
// 단일 rAF 루프로 호버·조상 체인 캐싱을 처리하고, Alt+휠·↑/↓ 순환 및 우클릭 층 목록 팝업을 지원한다.
// 리스너는 enable/disable 마다 부착·해제하고 destroy 에서 완전히 정리한다.

export const POINTER_MOVE_THRESHOLD_PX = 4;
export const WHEEL_THRESHOLD_PX = 50;
export const WHEEL_COOLDOWN_MS = 40;
export { MAX_LAYER_SELECTION_INDEX };

export type PickPoint = {
  readonly x: number;
  readonly y: number;
};

export type PickControllerDeps = {
  readonly doc: Document;
  readonly overlay: OverlayHost;
  readonly highlight: Highlight;
  readonly onPick: (point: PickPoint, selection?: LayerSelection) => void;
  readonly onCancel?: () => void;
  /** 기본: doc.elementFromPoint. 테스트 주입용. */
  readonly elementAt?: (x: number, y: number) => Element | null;
  /** 기본: doc.elementsFromPoint. 테스트 주입용. */
  readonly elementsAt?: (x: number, y: number) => readonly Element[];
  /** 기본: isOwnOverlayElement. */
  readonly isExcluded?: PickExclusion;
  readonly labelOf?: (element: Element) => string;
  /** 기본: () => performance.now(). 테스트 주입용. */
  readonly now?: () => number;
  /** 우클릭 층 목록 팝업 오픈 시 MAIN 컴포넌트 이름 조회 콜백(1회 왕복). */
  readonly onRequestLayerStack?: (requestId: string, point: PickPoint) => void;
  /** 기본: defaultView.requestAnimationFrame (미지원 시 setTimeout 0). 테스트 주입용. */
  readonly requestFrame?: (callback: () => void) => number;
  /** 기본: defaultView.cancelAnimationFrame (미지원 시 clearTimeout). 테스트 주입용. */
  readonly cancelFrame?: (id: number) => void;
};

export type PickController = {
  enable(): void;
  disable(): void;
  isActive(): boolean;
  readonly applyLayerStackNames: (
    requestId: string,
    namesByIndex: ReadonlyMap<number, string>,
  ) => void;
  destroy(): void;
};

type CachedCandidate = {
  readonly element: Element;
  readonly rect: HighlightRect;
};

/** hover 체인 후보. rect 는 실제 표시 시점에 1회 계산해 캐시한다(프레임당 64회 레이아웃 조회 방지). */
type ChainCandidate = {
  readonly element: Element;
  rect: HighlightRect | null;
};

const MAX_LABEL_CLASSES = 2;
const PANEL_INPUT_SELECTOR = 'input, textarea, select';

const timers = globalThis as unknown as {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

const rectOf = (element: Element): HighlightRect => {
  const rect = element.getBoundingClientRect();
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
};

const chainRectOf = (candidate: ChainCandidate): HighlightRect => {
  candidate.rect ??= rectOf(candidate.element);
  return candidate.rect;
};

export const defaultLabelOf = (element: Element, rect: HighlightRect): string => {
  const tag = element.tagName.toLowerCase();
  const id = element.id.length > 0 ? `#${element.id}` : '';
  const classes = Array.from(element.classList)
    .slice(0, MAX_LABEL_CLASSES)
    .map((token) => `.${token}`)
    .join('');
  return `${tag}${id}${classes} ${Math.round(rect.width)}×${Math.round(rect.height)}`;
};

export const createPickController = (deps: PickControllerDeps): PickController => {
  const elementAt =
    deps.elementAt ??
    ((x: number, y: number) => {
      try {
        return deps.doc.elementFromPoint(x, y);
      } catch {
        return null;
      }
    });
  const docElementsAt = (x: number, y: number): readonly Element[] => {
    try {
      return typeof deps.doc.elementsFromPoint === 'function'
        ? deps.doc.elementsFromPoint(x, y)
        : [];
    } catch {
      return [];
    }
  };
  const isExcluded = deps.isExcluded ?? isOwnOverlayElement;

  // document 리스너의 event.target 은 Shadow DOM 호스트로 retarget 된다.
  // composedPath 로 판정하면 페이지 자체 Shadow DOM 요소까지 자기 UI 로 오판한다.
  const isOwnEvent = (event: Event): boolean =>
    event.target instanceof Element && isExcluded(event.target);

  const isOwnInputEvent = (event: Event): boolean => {
    if (!isOwnEvent(event)) {
      return false;
    }
    const origin = event.composedPath()[0];
    return origin instanceof Element && origin.matches(PANEL_INPUT_SELECTOR);
  };

  const now = deps.now ?? (() => performance.now());

  let active = false;
  let pendingPoint: PickPoint | null = null;
  let lastPointerPoint: PickPoint | null = null;
  let frameScheduled = false;
  let cancelScheduledFrame: (() => void) | null = null;

  let cachedPoint: PickPoint | null = null;
  let chainCandidates: ChainCandidate[] = [];
  let currentChainIndex = 0;
  let wheelAccumDeltaY = 0;
  let lastWheelStepAt = -Infinity;
  let componentNameCache = new WeakMap<Element, string>();

  let stackCandidates: CachedCandidate[] = [];
  let activeMenuPoint: PickPoint | null = null;
  let activeStackRequestId: string | null = null;
  let stackRequestSeq = 0;

  const baseLabelOf = (element: Element, rect: HighlightRect): string =>
    deps.labelOf !== undefined ? deps.labelOf(element) : defaultLabelOf(element, rect);

  const formatLabel = (element: Element, rect: HighlightRect): string => {
    const base = baseLabelOf(element, rect);
    const cachedName = componentNameCache.get(element);
    return cachedName !== undefined && cachedName.length > 0 ? `${cachedName} · ${base}` : base;
  };

  const stackElementsAt = (x: number, y: number): readonly Element[] => {
    if (deps.elementsAt !== undefined) {
      return deps.elementsAt(x, y);
    }
    if (deps.elementAt !== undefined) {
      const single = deps.elementAt(x, y);
      return single === null ? [] : [single];
    }
    const list = docElementsAt(x, y);
    if (list.length > 0) {
      return list;
    }
    const single = elementAt(x, y);
    return single === null ? [] : [single];
  };

  const targetAt = (x: number, y: number): Element | null => {
    if (deps.elementsAt !== undefined) {
      const first = deps.elementsAt(x, y).find((el) => !isExcluded(el)) ?? null;
      if (first !== null) {
        return first;
      }
      if (deps.elementAt === undefined) {
        return null;
      }
    } else if (deps.elementAt === undefined) {
      const first = docElementsAt(x, y).find((el) => !isExcluded(el)) ?? null;
      if (first !== null) {
        return first;
      }
    }
    const element = elementAt(x, y);
    return element === null || isExcluded(element) ? null : element;
  };

  const buildChain = (x: number, y: number): ChainCandidate[] | null => {
    const base = targetAt(x, y);
    if (base === null) {
      return null;
    }

    const candidates: ChainCandidate[] = [];
    let current: Element | null = base;
    while (current !== null && candidates.length < MAX_LAYER_SELECTION_INDEX) {
      if (isExcluded(current)) {
        break;
      }
      candidates.push({ element: current, rect: null });
      current = current.parentElement;
    }
    return candidates;
  };

  const closeMenu = (): void => {
    layerMenu.close();
    stackCandidates = [];
    activeMenuPoint = null;
    activeStackRequestId = null;
  };

  const layerMenu = createLayerMenu({
    doc: deps.doc,
    shadow: deps.overlay.shadow,
    onHover(index) {
      const candidate = stackCandidates[index];
      if (candidate === undefined) {
        return;
      }
      deps.highlight.show(candidate.rect, formatLabel(candidate.element, candidate.rect));
    },
    onSelect(index) {
      const menuPoint = activeMenuPoint;
      if (menuPoint === null || stackCandidates[index] === undefined) {
        return;
      }
      closeMenu();
      controller.disable();
      deps.onPick(menuPoint, { source: 'stack', index });
    },
  });

  const invalidateCache = (): void => {
    cachedPoint = null;
    chainCandidates = [];
    currentChainIndex = 0;
    wheelAccumDeltaY = 0;
    componentNameCache = new WeakMap<Element, string>();
  };

  const cancelPendingFrame = (): void => {
    const cancel = cancelScheduledFrame;
    cancelScheduledFrame = null;
    frameScheduled = false;
    pendingPoint = null;
    cancel?.();
  };

  const clearHover = (): void => {
    cachedPoint = null;
    chainCandidates = [];
    currentChainIndex = 0;
    deps.highlight.hide();
  };

  const updateHover = (point: PickPoint): void => {
    if (layerMenu.isOpen()) {
      return;
    }
    if (
      cachedPoint !== null &&
      chainCandidates.length > 0 &&
      Math.hypot(point.x - cachedPoint.x, point.y - cachedPoint.y) < POINTER_MOVE_THRESHOLD_PX
    ) {
      return;
    }

    const candidates = buildChain(point.x, point.y);
    if (candidates === null) {
      clearHover();
      return;
    }

    cachedPoint = point;
    chainCandidates = candidates;
    currentChainIndex = 0;
    const activeCandidate = chainCandidates[0];
    if (activeCandidate === undefined) {
      deps.highlight.hide();
      return;
    }
    const activeRect = chainRectOf(activeCandidate);
    deps.highlight.show(activeRect, formatLabel(activeCandidate.element, activeRect));
  };

  const flushHover = (): void => {
    frameScheduled = false;
    cancelScheduledFrame = null;
    const point = pendingPoint;
    pendingPoint = null;
    if (!active || point === null) {
      return;
    }
    updateHover(point);
  };

  const scheduleHoverFrame = (): void => {
    if (frameScheduled) {
      return;
    }
    frameScheduled = true;

    if (deps.requestFrame !== undefined) {
      const id = deps.requestFrame(flushHover);
      if (frameScheduled) {
        const cancelFrame = deps.cancelFrame;
        cancelScheduledFrame = cancelFrame === undefined ? null : () => cancelFrame(id);
      }
      return;
    }

    const view = deps.doc.defaultView;
    if (view !== null && typeof view.requestAnimationFrame === 'function') {
      const id = view.requestAnimationFrame(flushHover);
      if (frameScheduled) {
        cancelScheduledFrame =
          typeof view.cancelAnimationFrame === 'function'
            ? () => view.cancelAnimationFrame(id)
            : null;
      }
      return;
    }

    const handle = timers.setTimeout(flushHover, 0);
    if (frameScheduled) {
      cancelScheduledFrame = () => timers.clearTimeout(handle);
    }
  };

  const stepLayer = (delta: number): void => {
    if (chainCandidates.length === 0) {
      return;
    }
    const nextIndex = Math.max(0, Math.min(chainCandidates.length - 1, currentChainIndex + delta));
    if (nextIndex === currentChainIndex) {
      return;
    }
    currentChainIndex = nextIndex;
    const candidate = chainCandidates[nextIndex];
    if (candidate === undefined) {
      return;
    }
    const rect = chainRectOf(candidate);
    deps.highlight.show(rect, formatLabel(candidate.element, rect));
  };

  const onPointerMove = (event: MouseEvent): void => {
    if (!active || !event.isTrusted || layerMenu.isOpen()) {
      return;
    }
    if (isOwnEvent(event)) {
      // 진입 시 1회만 정리한다. 선택 박스는 별도 인스턴스라 영향받지 않는다.
      if (lastPointerPoint !== null) {
        lastPointerPoint = null;
        cancelPendingFrame();
        clearHover();
      }
      return;
    }
    const point: PickPoint = { x: event.clientX, y: event.clientY };
    lastPointerPoint = point;
    pendingPoint = point;
    scheduleHoverFrame();
  };

  const onWheel = (event: WheelEvent): void => {
    if (!active || !event.isTrusted || layerMenu.isOpen() || !event.altKey) {
      return;
    }
    event.preventDefault();
    if (event.deltaY === 0) {
      return;
    }
    if (wheelAccumDeltaY !== 0 && Math.sign(wheelAccumDeltaY) !== Math.sign(event.deltaY)) {
      wheelAccumDeltaY = 0;
    }
    wheelAccumDeltaY += event.deltaY;
    const currentTime = now();
    if (
      Math.abs(wheelAccumDeltaY) >= WHEEL_THRESHOLD_PX &&
      currentTime - lastWheelStepAt >= WHEEL_COOLDOWN_MS
    ) {
      const direction = event.deltaY < 0 ? 1 : -1;
      wheelAccumDeltaY = 0;
      lastWheelStepAt = currentTime;
      stepLayer(direction);
    }
  };

  const onContextMenu = (event: MouseEvent): void => {
    if (!active || !event.isTrusted) {
      return;
    }
    if (isOwnEvent(event) && !layerMenu.containsEvent(event)) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();

    const point: PickPoint = { x: event.clientX, y: event.clientY };
    const rawElements = stackElementsAt(point.x, point.y);
    const candidates: CachedCandidate[] = [];
    for (const element of rawElements) {
      if (isExcluded(element)) {
        continue;
      }
      candidates.push({ element, rect: rectOf(element) });
      if (candidates.length >= MAX_LAYER_SELECTION_INDEX) {
        break;
      }
    }
    if (candidates.length === 0) {
      return;
    }

    stackCandidates = candidates;
    activeMenuPoint = point;
    const requestId = `layer-stack-${++stackRequestSeq}`;
    activeStackRequestId = requestId;

    const items: LayerMenuItem[] = candidates.map((candidate, index) => {
      const base = baseLabelOf(candidate.element, candidate.rect);
      const cachedName = componentNameCache.get(candidate.element);
      return {
        index,
        label: base,
        ...(cachedName === undefined ? {} : { componentName: cachedName }),
      };
    });
    layerMenu.open(point, items);
    deps.onRequestLayerStack?.(requestId, point);
  };

  const onClick = (event: MouseEvent): void => {
    if (!active || !event.isTrusted) {
      return;
    }
    if (layerMenu.isOpen()) {
      if (layerMenu.containsEvent(event)) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu();
      return;
    }
    if (isOwnEvent(event)) {
      return;
    }
    // 페이지 클릭 동작 차단(캡처 단계). Pick 대상이 아니어도 페이지 이벤트는 막는다.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.button !== 0) {
      return;
    }
    if (chainCandidates.length > 0) {
      if (
        cachedPoint !== null &&
        Math.hypot(event.clientX - cachedPoint.x, event.clientY - cachedPoint.y) <
          POINTER_MOVE_THRESHOLD_PX
      ) {
        const pickPoint: PickPoint = cachedPoint;
        const selection: LayerSelection = { source: 'chain', index: currentChainIndex };
        controller.disable();
        deps.onPick(pickPoint, selection);
        return;
      }
      const candidates = buildChain(event.clientX, event.clientY);
      if (candidates === null) {
        return;
      }
      const point: PickPoint = { x: event.clientX, y: event.clientY };
      controller.disable();
      deps.onPick(point, { source: 'chain', index: 0 });
      return;
    }
    const element = targetAt(event.clientX, event.clientY);
    if (element === null) {
      return;
    }
    const point: PickPoint = { x: event.clientX, y: event.clientY };
    controller.disable();
    deps.onPick(point);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (!active || !event.isTrusted) {
      return;
    }
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      if (layerMenu.isOpen()) {
        closeMenu();
        return;
      }
      controller.disable();
      deps.onCancel?.();
      return;
    }
    if (layerMenu.isOpen()) {
      return;
    }
    if (isOwnInputEvent(event)) {
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      stepLayer(1);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      stepLayer(-1);
    }
  };

  const onScrollOrResize = (): void => {
    if (!active) {
      return;
    }
    invalidateCache();
    if (!layerMenu.isOpen() && lastPointerPoint !== null) {
      pendingPoint = lastPointerPoint;
      scheduleHoverFrame();
    }
  };

  const attach = (): void => {
    deps.doc.addEventListener('pointermove', onPointerMove, true);
    deps.doc.addEventListener('click', onClick, true);
    deps.doc.addEventListener('keydown', onKeyDown, true);
    deps.doc.addEventListener('wheel', onWheel, { capture: true, passive: false });
    deps.doc.addEventListener('contextmenu', onContextMenu, true);
    deps.doc.addEventListener('scroll', onScrollOrResize, true);
    deps.doc.defaultView?.addEventListener('resize', onScrollOrResize);
  };

  const detach = (): void => {
    deps.doc.removeEventListener('pointermove', onPointerMove, true);
    deps.doc.removeEventListener('click', onClick, true);
    deps.doc.removeEventListener('keydown', onKeyDown, true);
    deps.doc.removeEventListener('wheel', onWheel, true);
    deps.doc.removeEventListener('contextmenu', onContextMenu, true);
    deps.doc.removeEventListener('scroll', onScrollOrResize, true);
    deps.doc.defaultView?.removeEventListener('resize', onScrollOrResize);
  };

  const controller: PickController = {
    enable() {
      if (active) {
        return;
      }
      active = true;
      attach();
    },
    disable() {
      if (!active) {
        return;
      }
      active = false;
      cancelPendingFrame();
      closeMenu();
      invalidateCache();
      lastPointerPoint = null;
      detach();
      deps.highlight.hide();
    },
    isActive: () => active,
    applyLayerStackNames(requestId, namesByIndex) {
      if (activeStackRequestId !== requestId) {
        return;
      }
      for (const [index, name] of namesByIndex.entries()) {
        const candidate = stackCandidates[index];
        if (candidate !== undefined && name.length > 0) {
          componentNameCache.set(candidate.element, name);
        }
      }
      if (layerMenu.isOpen()) {
        layerMenu.updateNames(namesByIndex);
      }
    },
    destroy() {
      controller.disable();
      layerMenu.destroy();
      deps.highlight.destroy();
      deps.overlay.destroy();
    },
  };

  return controller;
};
