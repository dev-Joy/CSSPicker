// FR-02 — Shadow DOM Overlay host 1개. 페이지 스타일과 격리하고 Pick 좌표만 표시한다.
// NFR-04: 페이지 DOM 쓰기는 이 host 1개(+프리뷰 style)로 한정한다.

export const OVERLAY_HOST_ID = '__csspicker_overlay_host__' as const;
export const OVERLAY_Z_INDEX = 2_147_483_647 as const;

export type OverlayHost = {
  readonly element: HTMLElement;
  readonly shadow: ShadowRoot;
  destroy(): void;
};

const HOST_STYLE = [
  'position: fixed',
  'inset: 0',
  'pointer-events: none',
  `z-index: ${OVERLAY_Z_INDEX}`,
  'contain: layout style',
].join(';');

export const createOverlayHost = (doc: Document): OverlayHost => {
  const element = doc.createElement('div');
  element.id = OVERLAY_HOST_ID;
  element.setAttribute('data-cp-overlay', '');
  element.style.cssText = HOST_STYLE;
  const shadow = element.attachShadow({ mode: 'open' });
  doc.documentElement.append(element);

  return {
    element,
    shadow,
    destroy() {
      element.remove();
    },
  };
};
