import type { Highlight } from './highlight';
import type { OverlayHost } from './host';
import { isOwnOverlayElement, type PickExclusion } from './pick-guard';

// FR-02 — Pick 입력 가로채기: 캡처 단계 pointermove/click, Escape 취소.
// click 은 preventDefault + stopImmediatePropagation 으로 페이지 동작을 차단한다.
// 리스너는 enable/disable 마다 부착·해제하고 destroy 에서 완전히 정리한다.

export type PickPoint = {
  readonly x: number;
  readonly y: number;
};

export type PickControllerDeps = {
  readonly doc: Document;
  readonly overlay: OverlayHost;
  readonly highlight: Highlight;
  readonly onPick: (point: PickPoint) => void;
  readonly onCancel?: () => void;
  /** 기본: doc.elementFromPoint. 테스트 주입용. */
  readonly elementAt?: (x: number, y: number) => Element | null;
  /** 기본: isOwnOverlayElement. */
  readonly isExcluded?: PickExclusion;
  readonly labelOf?: (element: Element) => string;
};

export type PickController = {
  enable(): void;
  disable(): void;
  isActive(): boolean;
  destroy(): void;
};

const MAX_LABEL_CLASSES = 2;

const defaultLabelOf = (element: Element): string => {
  const tag = element.tagName.toLowerCase();
  const id = element.id.length > 0 ? `#${element.id}` : '';
  const classes = Array.from(element.classList)
    .slice(0, MAX_LABEL_CLASSES)
    .map((token) => `.${token}`)
    .join('');
  return `${tag}${id}${classes}`;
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
  const isExcluded = deps.isExcluded ?? isOwnOverlayElement;
  const labelOf = deps.labelOf ?? defaultLabelOf;

  let active = false;

  const targetAt = (x: number, y: number): Element | null => {
    const element = elementAt(x, y);
    return element === null || isExcluded(element) ? null : element;
  };

  const onPointerMove = (event: MouseEvent): void => {
    if (!active) {
      return;
    }
    const element = targetAt(event.clientX, event.clientY);
    if (element === null) {
      deps.highlight.hide();
      return;
    }
    const rect = element.getBoundingClientRect();
    deps.highlight.show(
      { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      labelOf(element),
    );
  };

  const onClick = (event: MouseEvent): void => {
    if (!active) {
      return;
    }
    // 페이지 클릭 동작 차단(캡처 단계). Pick 대상이 아니어도 페이지 이벤트는 막는다.
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.button !== 0) {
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
    if (!active || event.key !== 'Escape') {
      return;
    }
    event.preventDefault();
    controller.disable();
    deps.onCancel?.();
  };

  const attach = (): void => {
    deps.doc.addEventListener('pointermove', onPointerMove, true);
    deps.doc.addEventListener('click', onClick, true);
    deps.doc.addEventListener('keydown', onKeyDown, true);
  };

  const detach = (): void => {
    deps.doc.removeEventListener('pointermove', onPointerMove, true);
    deps.doc.removeEventListener('click', onClick, true);
    deps.doc.removeEventListener('keydown', onKeyDown, true);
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
      detach();
      deps.highlight.hide();
    },
    isActive: () => active,
    destroy() {
      controller.disable();
      deps.highlight.destroy();
      deps.overlay.destroy();
    },
  };

  return controller;
};
