import {
  MAX_STYLE_PREVIEW_CONTEXT_CHILDREN,
  STYLE_PREVIEW_CONTEXT_PROPERTIES,
  validateStylePreviewDeclaration,
  type StylePreviewContext,
  type StylePreviewElementContext,
} from '@csspicker/shared';
import { flexSideOf } from '../layout/resolve-layout';
import { resolveRelatedTargets } from '../preview/inline-style';

// INT-20261224-123630 FR-13·D-08 — LLM 에 보낼 구조·레이아웃 스타일만 수집한다.
// 화면 텍스트·id·class·속성값·URL·소스 경로는 읽지 않는다.

const TAG_NAME_RE = /^[a-z][a-z0-9-]{0,63}$/;
/** 그리드 선 이름은 페이지 작성자가 정한 임의 문자열이라 보내지 않는다. */
const GRID_LINE_NAMES_RE = /\s*\[[^\]]*\]\s*/g;

const sizeOf = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;

const viewportSizeOf = (value: number | undefined): number => Math.max(1, sizeOf(value ?? 0));

const elementContextOf = (view: Window | null, element: Element): StylePreviewElementContext => {
  const tagName = element.localName.toLowerCase();
  const rect = element.getBoundingClientRect();
  const computed = view?.getComputedStyle(element);
  const styles: StylePreviewElementContext['styles'] = {};
  for (const property of STYLE_PREVIEW_CONTEXT_PROPERTIES) {
    const value = flexSideOf(computed?.getPropertyValue(property) ?? '').replace(
      GRID_LINE_NAMES_RE,
      ' ',
    );
    const checked = validateStylePreviewDeclaration(property, value);
    if (checked.ok) {
      styles[property] = checked.value;
    }
  }
  return {
    tagName: TAG_NAME_RE.test(tagName) ? tagName : 'custom-element',
    width: sizeOf(rect.width),
    height: sizeOf(rect.height),
    styles,
  };
};

export const collectPreviewContext = (doc: Document, self: Element): StylePreviewContext => {
  const view = doc.defaultView;
  const { parent, parentAllowed, children, childCount } = resolveRelatedTargets(self);
  return {
    viewport: {
      width: viewportSizeOf(view?.innerWidth),
      height: viewportSizeOf(view?.innerHeight),
    },
    self: elementContextOf(view, self),
    parent: parent === null ? null : elementContextOf(view, parent),
    parentAllowed,
    childCount,
    children: children
      .slice(0, MAX_STYLE_PREVIEW_CONTEXT_CHILDREN)
      .map((child) => elementContextOf(view, child)),
  };
};
