import { defaultLabelOf } from './controller';
import type { Highlight, HighlightRect } from './highlight';

// 확정한 선택을 표시하는 박스. 요소를 추적하는 동안에만 리스너를 붙이고, 재측정은 프레임당 1회로 합친다.

export type SelectionHighlight = {
  /** 요소를 추적하며 표시한다. */
  track(element: Element): void;
  /** 요소 참조가 없는 표시(Breadcrumb 층). 스크롤·리사이즈가 오면 숨긴다. */
  showRect(rect: HighlightRect, label: string): void;
  /** 다른 표시로 바뀌지 않았을 때만 추적 대상을 옮긴다. */
  move(from: Element, to: Element): void;
  /** 추적 중인 요소를 다음 프레임에 재측정한다. */
  refresh(): void;
  hide(): void;
  destroy(): void;
};

export const createSelectionHighlight = (
  doc: Document,
  highlight: Highlight,
): SelectionHighlight => {
  const view = doc.defaultView;
  let tracked: Element | null = null;
  let observer: ResizeObserver | null = null;
  let frame: number | null = null;

  const render = (element: Element): void => {
    const { left, top, width, height } = element.getBoundingClientRect();
    const rect: HighlightRect = { x: left, y: top, width, height };
    highlight.show(rect, defaultLabelOf(element, rect));
  };

  const refresh = (): void => {
    if (tracked === null || frame !== null || view === null) {
      return;
    }
    frame = view.requestAnimationFrame(() => {
      frame = null;
      if (tracked === null) {
        return;
      }
      if (!tracked.isConnected) {
        hide();
        return;
      }
      render(tracked);
    });
  };

  const onViewportChange = (): void => {
    if (tracked === null) {
      hide();
      return;
    }
    refresh();
  };

  const release = (): void => {
    tracked = null;
    observer?.disconnect();
    observer = null;
    if (frame !== null) {
      view?.cancelAnimationFrame(frame);
      frame = null;
    }
    doc.removeEventListener('scroll', onViewportChange, true);
    view?.removeEventListener('resize', onViewportChange);
  };

  const attach = (): void => {
    doc.addEventListener('scroll', onViewportChange, { capture: true, passive: true });
    view?.addEventListener('resize', onViewportChange);
  };

  const hide = (): void => {
    release();
    highlight.hide();
  };

  const track = (element: Element): void => {
    release();
    tracked = element;
    attach();
    if (typeof view?.ResizeObserver === 'function') {
      observer = new view.ResizeObserver(refresh);
      observer.observe(element);
    }
    render(element);
  };

  return {
    track,
    move(from, to) {
      if (tracked === from) {
        track(to);
      }
    },
    showRect(rect, label) {
      release();
      attach();
      highlight.show(rect, label);
    },
    refresh,
    hide,
    destroy() {
      release();
      highlight.destroy();
    },
  };
};
