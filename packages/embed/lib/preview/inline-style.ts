import { MAX_PREVIEW_SELECTOR_MATCHES, validateSafePreviewDeclaration } from '@csspicker/shared';
import type { DocumentTarget, StylePreviewPatch } from '@csspicker/shared';
import { isOwnCollectorElement } from '../main-world/install';
import type {
  InlineStyleLlmResult,
  InlineStylePreviewReason,
  PreviewTargets,
} from '../messages/types';
import { INLINE_PREVIEW_PROPERTY_SET } from '../style-request/dictionary';
import { sanitizeLlmDeclarations, withoutLocallyCovered } from '../style-request/llm-declarations';
import { resolveTargetElements } from './targets';

// INT-20261218-123839 — 선택 요소 1개 인라인 스타일 즉시 미리보기·스냅샷 복원(D-04·FR-04~FR-06).
// INT-20261224-123630 FR-15~FR-17 — LLM 패치(self·직계 parent·children)를 함께 적용하고 모두 원복한다.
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
  readonly llmPatches?: readonly StylePreviewPatch[];
};

export type InlineStyleApplyResult = {
  readonly applied: boolean;
  readonly appliedCount: number;
  readonly reason?: InlineStylePreviewReason;
  readonly llm?: InlineStyleLlmResult;
  /** 테두리가 보이지 않아 적용하지 않은 로컬 선언의 속성(INT-20261225-011027). */
  readonly skippedProperties?: readonly string[];
};

type StyleValue = {
  readonly value: string;
  readonly priority: string;
};

type ElementSnapshot = {
  readonly element: Element;
  readonly hadStyleAttribute: boolean;
  readonly originalCssText: string;
  /** 적용 직후 상태. 해제 시 페이지가 도중에 바꿨는지 판정한다. */
  appliedCssText: string;
  applied: ReadonlyMap<string, StyleValue>;
};

type ActivePreview = {
  readonly changeId: string;
  readonly elements: readonly ElementSnapshot[];
};

type ElementPlan = {
  readonly element: Element;
  readonly declarations: ReadonlyMap<string, string>;
};

const activeByDocument = new WeakMap<Document, ActivePreview>();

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

export const styleOf = (element: Element): CSSStyleDeclaration | null => {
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

export const resolveSingleTarget = (
  doc: Document,
  input: Pick<InlineStyleApplyInput, 'target' | 'documentTarget'>,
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

const BLOCKED_PARENT_TAGS: ReadonlySet<string> = new Set(['HTML', 'BODY']);
const EXCLUDED_CHILD_TAGS: ReadonlySet<string> = new Set(['SCRIPT', 'STYLE']);

export type RelatedTargets = {
  readonly parent: Element | null;
  /** html·body 이거나 부모가 없으면 false. */
  readonly parentAllowed: boolean;
  readonly children: readonly Element[];
  readonly childCount: number;
  readonly truncatedChildren: number;
};

/** FR-16 — 직계 부모와 직계 자식만 대상으로 한다(자식은 앞에서부터 최대 50개). */
export const resolveRelatedTargets = (self: Element): RelatedTargets => {
  const parent = self.parentElement;
  const eligible = Array.from(self.children).filter(
    (child) =>
      !EXCLUDED_CHILD_TAGS.has(child.tagName.toUpperCase()) && !isOwnCollectorElement(child),
  );
  const children = eligible.slice(0, MAX_PREVIEW_SELECTOR_MATCHES);
  return {
    parent,
    parentAllowed: parent !== null && !BLOCKED_PARENT_TAGS.has(parent.tagName.toUpperCase()),
    children,
    childCount: eligible.length,
    truncatedChildren: eligible.length - children.length,
  };
};

const readDeclarations = (style: CSSStyleDeclaration): Map<string, StyleValue> => {
  const declarations = new Map<string, StyleValue>();
  for (const property of Array.from(style)) {
    declarations.set(property, {
      value: style.getPropertyValue(property),
      priority: style.getPropertyPriority(property),
    });
  }
  return declarations;
};

const restoreElement = (snapshot: ElementSnapshot): void => {
  const style = styleOf(snapshot.element);
  if (style === null) {
    return;
  }
  if (style.cssText === snapshot.appliedCssText) {
    style.cssText = snapshot.originalCssText;
  } else {
    // 페이지가 도중에 바꾼 값은 유지한다. 원본을 통째로 되돌린 뒤 바뀐 속성만 덮어써야
    // longhand 로 읽히지 않는 원본 shorthand(`padding: var(--x)`)도 복원된다.
    const current = readDeclarations(style);
    style.cssText = snapshot.originalCssText;
    for (const property of new Set([...snapshot.applied.keys(), ...current.keys()])) {
      const before = snapshot.applied.get(property);
      const after = current.get(property);
      if (after === undefined) {
        style.removeProperty(property);
      } else if (after.value !== before?.value || after.priority !== before.priority) {
        style.setProperty(property, after.value, after.priority);
      }
    }
  }
  // Chromium 은 바뀐 인라인 스타일을 속성으로 읽기 전에 removeAttribute 하면 빈 style="" 을 남긴다.
  // 그래서 cssText 가 아니라 속성을 읽어 판정한다.
  if (!snapshot.hadStyleAttribute && !snapshot.element.getAttribute('style')?.trim()) {
    snapshot.element.removeAttribute('style');
  }
};

const restoreAll = (snapshots: readonly ElementSnapshot[]): void => {
  for (const snapshot of snapshots.toReversed()) {
    try {
      restoreElement(snapshot);
    } catch {
      // 한 요소의 복원 실패가 나머지 요소의 복원을 막지 않는다.
    }
  }
};

/** 모든 대상에 적용한다. 도중에 실패하면 이미 바꾼 요소를 되돌리고 null 을 반환한다. */
const applyPlans = (plans: readonly ElementPlan[]): readonly ElementSnapshot[] | null => {
  const snapshots: ElementSnapshot[] = [];
  try {
    for (const { element, declarations } of plans) {
      const style = styleOf(element);
      if (style === null) {
        continue;
      }
      const snapshot: ElementSnapshot = {
        element,
        hadStyleAttribute: element.getAttribute('style') !== null,
        originalCssText: style.cssText,
        appliedCssText: '',
        applied: new Map(),
      };
      snapshots.push(snapshot);
      for (const [property, value] of declarations) {
        style.setProperty(property, value, 'important');
      }
      snapshot.appliedCssText = style.cssText;
      snapshot.applied = readDeclarations(style);
    }
    return snapshots;
  } catch {
    for (const snapshot of snapshots) {
      snapshot.appliedCssText = styleOf(snapshot.element)?.cssText ?? '';
    }
    restoreAll(snapshots);
    return null;
  }
};

const BORDER_SIDES = ['top', 'right', 'bottom', 'left'] as const;
const PARTIAL_BORDER_PROPERTIES = ['border-color', 'border-width', 'border-style'] as const;
const NO_BORDER_VALUE_PATTERN = /^(?:(?:0(?:\.0+)?(?:[a-z]+|%)?|none|hidden)(?:\s+|$))+$/iu;

const countVisibleBorderSides = (element: Element): number => {
  const computed = element.ownerDocument.defaultView?.getComputedStyle(element);
  if (computed === undefined) {
    return 0;
  }
  return BORDER_SIDES.filter((side) => {
    const style = computed.getPropertyValue(`border-${side}-style`);
    const width = Number.parseFloat(computed.getPropertyValue(`border-${side}-width`));
    return style !== '' && style !== 'none' && style !== 'hidden' && width > 0;
  }).length;
};

/**
 * INT-20261225-011027 FR-5·FR-6 — 적용해도 보이지 않거나 말하지 않은 변에 테두리를 만들 로컬 선언을 고른다.
 * 이전 미리보기를 지운 뒤, 새 값을 적용하기 전에 불러야 한다.
 */
const findSkippedBorderProperties = (
  element: Element,
  self: ReadonlyMap<string, string>,
  local: ReadonlyMap<string, string>,
): readonly string[] => {
  const requested = PARTIAL_BORDER_PROPERTIES.filter((property) => local.has(property));
  if (
    requested.length === 0 ||
    self.has('border') ||
    (self.has('border-width') && self.has('border-style'))
  ) {
    return [];
  }
  const visibleSides = countVisibleBorderSides(element);
  return requested.filter((property) =>
    property === 'border-color'
      ? visibleSides === 0
      : visibleSides < BORDER_SIDES.length &&
        !NO_BORDER_VALUE_PATTERN.test(local.get(property) ?? ''),
  );
};

export function applyInlineStylePreview(
  doc: Document,
  input: InlineStyleApplyInput,
): InlineStyleApplyResult {
  clearInlineStylePreview(doc);
  const llmPatches = input.llmPatches ?? [];
  if (input.declarations.length === 0 && llmPatches.length === 0) {
    return { applied: false, appliedCount: 0 };
  }
  const local = new Map<string, string>();
  for (const declaration of input.declarations) {
    if (!isSafeDeclaration(declaration)) {
      return { applied: false, appliedCount: 0, reason: 'safety-rejected' };
    }
    local.delete(declaration.property);
    local.set(declaration.property, declaration.value);
  }
  const element = resolveSingleTarget(doc, input);
  if (element === 'detached' || element === 'ambiguous') {
    return { applied: false, appliedCount: 0, reason: element };
  }
  if (styleOf(element) === null) {
    return { applied: false, appliedCount: 0, reason: 'unsupported-target' };
  }

  let droppedCount = 0;
  const llmDeclarationsOf = (target: StylePreviewPatch['target']): Map<string, string> => {
    const sanitized = sanitizeLlmDeclarations(
      llmPatches.filter((patch) => patch.target === target).flatMap((patch) => patch.declarations),
    );
    droppedCount += sanitized.droppedCount;
    const declarations =
      target === 'self'
        ? withoutLocallyCovered(sanitized.declarations, input.declarations)
        : sanitized.declarations;
    return new Map(declarations.map(({ property, value }) => [property, value]));
  };
  const llmSelf = llmDeclarationsOf('self');
  const llmParent = llmDeclarationsOf('parent');
  const llmChildren = llmDeclarationsOf('children');
  const related = resolveRelatedTargets(element);

  const plans: ElementPlan[] = [];
  const self = new Map([...llmSelf, ...local]);
  const skippedProperties = findSkippedBorderProperties(element, self, local);
  for (const property of skippedProperties) {
    self.delete(property);
  }
  if (self.size > 0) {
    plans.push({ element, declarations: self });
  }
  const parent =
    llmParent.size > 0 && related.parentAllowed && related.parent !== null ? related.parent : null;
  if (parent !== null) {
    plans.push({ element: parent, declarations: llmParent });
  }
  const children =
    llmChildren.size > 0 ? related.children.filter((child) => styleOf(child) !== null) : [];
  plans.push(...children.map((child) => ({ element: child, declarations: llmChildren })));

  const llm: InlineStyleLlmResult = {
    self: llmSelf.size,
    parent: parent === null ? 0 : llmParent.size,
    children: children.length,
    droppedCount,
    truncatedChildren: llmChildren.size > 0 ? related.truncatedChildren : 0,
    parentRejected: llmParent.size > 0 && parent === null,
  };
  const extraFields = {
    ...(input.llmPatches === undefined ? {} : { llm }),
    ...(skippedProperties.length === 0 ? {} : { skippedProperties }),
  };
  const elements = applyPlans(plans);
  if (elements === null) {
    return { applied: false, appliedCount: 0, reason: 'unsupported-target' };
  }
  if (elements.length === 0) {
    return { applied: false, appliedCount: 0, reason: 'nothing-applied', ...extraFields };
  }
  activeByDocument.set(doc, { changeId: input.changeId, elements });
  return { applied: true, appliedCount: self.size, ...extraFields };
}

/** 자연어 미리보기가 요소나 조상에 걸려 있는지 판정한다(INT-20261225-011035 FR-4). */
export const isInlinePreviewActive = (doc: Document, element: Element): boolean =>
  activeByDocument.get(doc)?.elements.some((snapshot) => snapshot.element.contains(element)) ??
  false;

export function clearInlineStylePreview(doc: Document, changeId?: string): void {
  const active = activeByDocument.get(doc);
  if (active === undefined) {
    return;
  }
  if (changeId !== undefined && active.changeId !== changeId) {
    return;
  }
  activeByDocument.delete(doc);
  restoreAll(active.elements);
}
