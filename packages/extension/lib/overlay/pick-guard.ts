import { PREVIEW_STYLE_ID } from '@csspicker/shared';
import { OVERLAY_HOST_ID } from './host';

// FR-02·NFR-04 — Pick 대상에서 자기 요소 제외(순수 판정).
// Overlay host·프리뷰 <style>·3D 스테이지·Shadow DOM 내부 요소는 Pick 할 수 없다.
// data-cp-preview 는 실제 페이지 요소에 붙는 마킹이므로 제외하지 않는다.

const OWN_ATTRIBUTES = ['data-cp-overlay', 'data-cp-3d-stage'] as const;

const isShadowRoot = (root: unknown): boolean =>
  typeof root === 'object' && root !== null && (root as { host?: unknown }).host !== undefined;

export const isOwnOverlayElement = (element: Element | null): boolean => {
  if (element === null) {
    return false;
  }
  // Overlay 내부(Shadow DOM) 요소는 elementFromPoint 로 직접 잡히지 않지만 방어적으로 제외한다.
  if (isShadowRoot(element.getRootNode())) {
    return true;
  }
  for (let node: Element | null = element; node !== null; node = node.parentElement) {
    if (node.id === OVERLAY_HOST_ID || node.id === PREVIEW_STYLE_ID) {
      return true;
    }
    for (const attribute of OWN_ATTRIBUTES) {
      if (node.hasAttribute(attribute)) {
        return true;
      }
    }
  }
  return false;
};

/** 컨트롤러가 주입 가능한 형태(테스트에서 자기 요소 판정을 단순화). */
export type PickExclusion = (element: Element | null) => boolean;
