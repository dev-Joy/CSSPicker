import { validateSafePreviewDeclaration } from '@csspicker/shared';
import type { DocumentTarget } from '@csspicker/shared';
import type { InlineStylePreviewReason, PreviewTargets } from '../messages/types';
import { INLINE_PREVIEW_PROPERTY_SET } from '../style-request/dictionary';
import { resolveTargetElements } from './targets';

// INT-20261218-123839 — 선택 요소 1개 인라인 스타일 즉시 미리보기·스냅샷 복원(D-04·FR-04~FR-06).
// 기존 <style id="__csspicker_preview__"> 엔진과 분리된 별도 모듈이며 문서당 활성 1건만 유지한다.

export type InlineStyleDeclarationInput = {
  readonly property: string;
  readonly value: string;
};

export type InlineStylePreviewTarget = PreviewTargets;

export type InlineStyleApplyInput = {
  readonly changeId: string;
  readonly declarations: readonly InlineStyleDeclarationInput[];
  readonly target: InlineStylePreviewTarget;
  readonly documentTarget?: DocumentTarget;
};

export type InlineStyleApplyResult = {
  readonly applied: boolean;
  readonly appliedCount: number;
  readonly reason?: InlineStylePreviewReason;
};

type OriginalStyleValue = {
  readonly value: string;
  readonly priority: string;
};

type InlineStyleSnapshot = {
  readonly changeId: string;
  readonly element: Element;
  readonly hadStyleAttribute: boolean;
  readonly properties: Map<string, OriginalStyleValue | undefined>;
};

const activeByDocument = new WeakMap<Document, InlineStyleSnapshot>();

const isSafeDeclaration = (declaration: InlineStyleDeclarationInput): boolean => {
  const { property, value } = declaration;
  if (typeof property !== 'string' || typeof value !== 'string') {
    return false;
  }
  if (!INLINE_PREVIEW_PROPERTY_SET.has(property)) {
    return false;
  }
  if (value.trim().length === 0) {
    return false;
  }
  if (/[;{}<>'"\u0000-\u001f\u007f]/u.test(value)) {
    return false;
  }
  if (/!important/i.test(value)) {
    return false;
  }
  return validateSafePreviewDeclaration(property, value).ok;
};

const styleOf = (element: Element): CSSStyleDeclaration | null => {
  const style = (element as Element & { readonly style?: CSSStyleDeclaration }).style;
  if (
    style === undefined ||
    style === null ||
    typeof style.setProperty !== 'function' ||
    typeof style.getPropertyValue !== 'function' ||
    typeof style.getPropertyPriority !== 'function' ||
    typeof style.removeProperty !== 'function'
  ) {
    return null;
  }
  return style;
};

const resolveSingleTarget = (
  doc: Document,
  input: InlineStyleApplyInput,
): Element | 'detached' | 'ambiguous' => {
  const documentTarget = input.documentTarget;
  if (documentTarget !== undefined && documentTarget.selectorUnique === true) {
    try {
      const matches = Array.from(doc.querySelectorAll(documentTarget.selector));
      if (matches.length === 1) {
        const match = matches[0];
        if (match !== undefined) {
          return match;
        }
      }
    } catch {
      // 잘못된 셀렉터는 기존 PreviewTargets 해석으로 폴백한다.
    }
  }
  const elements = resolveTargetElements(doc, {
    scope: input.target.scope,
    ...(input.target.mountTokens === undefined ? {} : { mountTokens: input.target.mountTokens }),
    ...(input.target.slotSelector === undefined ? {} : { slotSelector: input.target.slotSelector }),
  });
  if (elements.length === 0) {
    return 'detached';
  }
  if (elements.length > 1) {
    return 'ambiguous';
  }
  const element = elements[0];
  return element ?? 'detached';
};

export function applyInlineStylePreview(
  doc: Document,
  input: InlineStyleApplyInput,
): InlineStyleApplyResult {
  clearInlineStylePreview(doc);
  if (input.declarations.length === 0) {
    return { applied: false, appliedCount: 0 };
  }
  const unique = new Map<string, string>();
  for (const declaration of input.declarations) {
    if (!isSafeDeclaration(declaration)) {
      return { applied: false, appliedCount: 0, reason: 'safety-rejected' };
    }
    unique.delete(declaration.property);
    unique.set(declaration.property, declaration.value);
  }
  const resolved = resolveSingleTarget(doc, input);
  if (resolved === 'detached' || resolved === 'ambiguous') {
    return { applied: false, appliedCount: 0, reason: resolved };
  }
  const element = resolved;
  const style = styleOf(element);
  if (style === null) {
    return { applied: false, appliedCount: 0, reason: 'unsupported-target' };
  }

  const hadStyleAttribute = element.getAttribute('style') !== null;
  const properties = new Map<string, OriginalStyleValue | undefined>();
  for (const property of unique.keys()) {
    const value = style.getPropertyValue(property);
    const priority = style.getPropertyPriority(property);
    properties.set(property, value === '' ? undefined : { value, priority });
  }
  for (const [property, value] of unique) {
    style.setProperty(property, value, 'important');
  }
  activeByDocument.set(doc, {
    changeId: input.changeId,
    element,
    hadStyleAttribute,
    properties,
  });
  return { applied: true, appliedCount: unique.size };
}

export function clearInlineStylePreview(doc: Document, changeId?: string): void {
  const active = activeByDocument.get(doc);
  if (active === undefined) {
    return;
  }
  if (changeId !== undefined && active.changeId !== changeId) {
    return;
  }
  activeByDocument.delete(doc);
  if (active.element.isConnected === false) {
    return;
  }
  const style = styleOf(active.element);
  if (style === null) {
    return;
  }
  for (const [property, original] of active.properties) {
    if (original === undefined) {
      style.removeProperty(property);
    } else {
      style.setProperty(property, original.value, original.priority);
    }
  }
  if (!active.hadStyleAttribute && (active.element.getAttribute('style') ?? '').trim() === '') {
    active.element.removeAttribute('style');
  }
}
