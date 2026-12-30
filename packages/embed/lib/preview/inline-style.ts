import {
  MAX_PREVIEW_SELECTOR_MATCHES,
  validateSafePreviewDeclaration,
  validateStylePreviewDeclaration,
} from '@csspicker/shared';
import type { DocumentTarget, PseudoState, StylePreviewPatch } from '@csspicker/shared';
import { covers } from '../diff/baseline';
import {
  isSelfIntent,
  type BoxIntent,
  type LayoutAnswers,
  type LayoutChoice,
  type LayoutIntent,
} from '../layout/layout-intent';
import { chooseLayoutTarget } from '../layout/layout-target';
import {
  LAYOUT_FIRST_HINT,
  LAYOUT_SAME_NOTE,
  SELF_LAYOUT_PROPERTIES,
  flexSideOf,
  readLayoutBox,
  resolveLayout,
  type LayoutBox,
  type LayoutDeclaration,
} from '../layout/resolve-layout';
import {
  PLACEMENT_PROPERTIES,
  resolveSelfLayout,
  type SelfBox,
} from '../layout/resolve-self-layout';
import { isOwnCollectorElement } from '../main-world/install';
import type {
  ConditionalLayout,
  InlineStyleLayoutResult,
  InlineStyleLlmResult,
  InlineStylePreviewReason,
  LayoutLayer,
  LayoutState,
  SavedLayout,
  PreviewTargets,
} from '../messages/types';
import { INLINE_PREVIEW_PROPERTY_SET, isAllowedLocalValue } from '../style-request/dictionary';
import { sanitizeLlmDeclarations, withoutLocallyCovered } from '../style-request/llm-declarations';
import {
  isTransitionValue,
  mergeTransition,
  type RequestState,
} from '../style-request/state-phrases';
import { tokenNameOf } from '../style-request/token-names';
import { PREVIEW_STYLE_SELECTOR } from './engine';
import { PREVIEW_ATTR, STATE_PREVIEW_PREFIX, parentPreviewKey } from './rule';
import { resolveTargetElements } from './targets';
import {
  colorAt,
  dependsOnElement,
  isTokenDeclaration,
  readToken,
  rgbOf,
  TOKEN_PROPERTIES,
  type TokenColor,
} from './token-color';

// INT-20261218-123839 — 선택 요소 1개 인라인 스타일 즉시 미리보기·스냅샷 복원(D-04·FR-04~FR-06).
// INT-20261224-123630 FR-15~FR-17 — LLM 패치(self·직계 parent·children)를 함께 적용하고 모두 원복한다.
// 기존 <style id="__csspicker_preview__"> 엔진과 분리된 별도 모듈이며 문서당 활성 1건만 유지한다.

export type InlineStyleDeclarationInput = {
  readonly property: string;
  readonly value: string;
};

export type InlineStylePreviewTarget = PreviewTargets;

export type StateDeclarations = {
  readonly state: RequestState;
  readonly declarations: readonly InlineStyleDeclarationInput[];
};

/** 규칙으로 보여야 하는 값. 인라인 `!important` 는 `:hover` 규칙을 항상 이긴다. */
export type StateRules = {
  readonly element: Element;
  readonly declarations: ReadonlyMap<PseudoState, ReadonlyMap<string, string>>;
};

export type InlineStyleApplyInput = {
  readonly changeId: string;
  readonly declarations: readonly InlineStyleDeclarationInput[];
  readonly target: InlineStylePreviewTarget;
  readonly documentTarget?: DocumentTarget;
  readonly llmPatches?: readonly StylePreviewPatch[];
  readonly intents?: readonly LayoutIntent[];
  readonly answers?: LayoutAnswers;
  /** INT-20261225-011034 — 올리거나 누르는 동안만 쓰는 값. 인라인이 아니라 규칙으로 보인다. */
  readonly stateDeclarations?: readonly StateDeclarations[];
  /** 이 항목에 저장해 둔 전환. 없으면 요소의 지금 값에 더한다. */
  readonly savedTransition?: string;
  /** 다른 화면 크기에 쓸 배치. 계산만 하고 화면은 바꾸지 않는다. */
  readonly conditional?: readonly ConditionalLayout[];
  /** 이미지 맞춤을 고르게 하려 한다. 이미지가 아니면 건너뛴 것으로 알린다. */
  readonly asksFit?: boolean;
  readonly saved?: SavedLayout;
  /** 선언에 없어도 색인지 확인할 변수. */
  readonly tokenNames?: readonly string[];
};

export type InlineStyleApplyResult = {
  readonly applied: boolean;
  readonly appliedCount: number;
  readonly reason?: InlineStylePreviewReason;
  readonly llm?: InlineStyleLlmResult;
  /** 테두리가 보이지 않거나 이미지가 아니어서 적용하지 않은 로컬 선언의 속성(INT-20261225-011027). */
  readonly skippedProperties?: readonly string[];
  readonly layout?: InlineStyleLayoutResult;
  readonly parentChildCount?: number;
  /** `overflow` 를 적용했을 때만 있다. 말줄임이면 가로만 본다. */
  readonly overflows?: boolean;
  /** 배치로 바꾼 부모와 선택 요소. 강조 표시에 쓴다. */
  readonly stateRules?: StateRules;
  readonly conditional?: readonly InlineStyleLayoutResult[];
  /** 지금 쓰는 전환과 합쳐 실제로 보인 값. */
  readonly transition?: string;
  readonly tokens?: readonly TokenColor[];
  readonly layoutElements?: { readonly parent: Element; readonly self: Element };
};

type StyleValue = {
  readonly value: string;
  readonly priority: string;
};

type ElementSnapshot = {
  readonly element: Element;
  readonly hadStyleAttribute: boolean;
  /** 원본을 그대로 되살릴 수 있는 텍스트. 없으면(`losslessTextOf`) 바꾼 속성만 되돌린다. */
  readonly originalCssText: string | undefined;
  readonly original: ReadonlyMap<string, StyleValue>;
  readonly declarations: ReadonlyMap<string, string>;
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
  if (property === 'transition') {
    return isTransitionValue(value);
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
  if (INLINE_PREVIEW_PROPERTY_SET.has(property)) {
    return isAllowedLocalValue(property, value) && validateSafePreviewDeclaration(property, value).ok;
  }
  return validateStylePreviewDeclaration(property, value).ok;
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

/** 다시 넣어도 `style` 의 선언이 빠지지 않는 텍스트인지. */
const isLosslessText = (element: Element, style: CSSStyleDeclaration, text: string): boolean => {
  const scratch = element.ownerDocument.createElementNS('http://www.w3.org/1999/xhtml', 'span');
  const copy = styleOf(scratch);
  if (copy !== null) {
    copy.cssText = text;
  }
  return copy === null || copy.length === style.length;
};

/**
 * 다시 넣어도 선언이 빠지지 않는 인라인 스타일 텍스트. `border: 1px solid var(--x)` 의 한쪽만 덮어쓰면
 * Chromium 이 나머지를 빈 값으로 직렬화해, 그 텍스트를 다시 넣으면 테두리가 사라진다.
 */
const losslessTextOf = (element: Element, style: CSSStyleDeclaration): string | undefined =>
  [style.cssText, element.getAttribute('style') ?? ''].find((text) =>
    isLosslessText(element, style, text),
  );

/** 미리보기가 바꾼 속성만 되돌리고 그 속성을 반환한다. 원본 값을 읽을 수 없는 속성은 `lost` 를 따른다. */
const restoreProperties = (
  snapshot: Pick<ElementSnapshot, 'original' | 'applied'>,
  style: CSSStyleDeclaration,
  lost: 'keep' | 'remove',
): readonly string[] =>
  [...snapshot.applied].flatMap(([property, after]) => {
    const before = snapshot.original.get(property);
    if (
      (before?.value === after.value && before.priority === after.priority) ||
      style.getPropertyValue(property) !== after.value ||
      style.getPropertyPriority(property) !== after.priority ||
      (before?.value === '' && lost === 'keep')
    ) {
      return [];
    }
    if (before === undefined || before.value === '') {
      style.removeProperty(property);
    } else {
      style.setProperty(property, before.value, before.priority);
    }
    return [property];
  });

const setImportant = (
  style: CSSStyleDeclaration,
  declarations: ReadonlyMap<string, string>,
): void => {
  for (const [property, value] of declarations) {
    style.setProperty(property, value, 'important');
  }
};

const restoreElement = (snapshot: ElementSnapshot): void => {
  const style = styleOf(snapshot.element);
  if (style === null) {
    return;
  }
  if (snapshot.originalCssText === undefined) {
    restoreProperties(snapshot, style, 'remove');
  } else if (style.cssText === snapshot.appliedCssText) {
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

const transitionsOf = (target: Document | Element): readonly CSSTransition[] =>
  // 테스트 DOM 에는 getAnimations 가 없다.
  (target.getAnimations?.() ?? []).filter(
    (animation): animation is CSSTransition => 'transitionProperty' in animation,
  );

/** 움직일 수 없는 전환(끝이 없는 반복 등)은 그대로 둔다. 읽기를 막지 않는다. */
const seek = (animation: Animation, time: CSSNumberish | null | undefined): void => {
  try {
    if (typeof time !== 'number' || Number.isFinite(time)) {
      animation.currentTime = time ?? null;
    }
  } catch {
    // 페이지가 바꿔 둔 전환이면 지금 값을 읽는다.
  }
};

/**
 * 전환 중에는 이전 값이 읽히므로 전환을 잠시 끝으로 옮기고 최종 값을 읽는다.
 * 같은 작업 안에서 제자리로 돌리므로 인라인 스타일도 화면도 바뀌지 않는다.
 */
export const readSettled = <T>(elements: readonly (Element | null)[], read: () => T): T => {
  const moving = elements
    .flatMap((element) => (element === null ? [] : transitionsOf(element)))
    .map((animation) => ({ animation, at: animation.currentTime }));
  try {
    for (const { animation } of moving) {
      seek(animation, animation.effect?.getComputedTiming().endTime);
    }
    return read();
  } finally {
    for (const { animation, at } of moving) {
      seek(animation, at);
    }
  }
};

const scrolledIn = (root: Document | ShadowRoot): readonly Element[] =>
  Array.from(root.querySelectorAll('*')).flatMap((element) => [
    ...(element.scrollTop !== 0 || element.scrollLeft !== 0 ? [element] : []),
    ...(element.shadowRoot === null ? [] : scrolledIn(element.shadowRoot)),
  ]);

const keyframeEffectOf = ({ effect }: Animation): KeyframeEffect | null =>
  effect !== null && 'setKeyframes' in effect ? (effect as KeyframeEffect) : null;

/**
 * 미리보기를 걷은 채 값을 읽으면 그 상태로 레이아웃이 계산돼, 문서가 짧아지면 스크롤이 잘리고
 * 진행 중이던 전환이 끊긴다. 걷기 전에 부르고, 다시 건 뒤 반환된 함수로 제자리로 돌린다.
 */
const holdPage = (doc: Document): (() => void) => {
  const scrolled = scrolledIn(doc).map((element) => ({
    element,
    top: element.scrollTop,
    left: element.scrollLeft,
  }));
  const running = transitionsOf(doc).map((animation) => {
    const effect = keyframeEffectOf(animation);
    return {
      animation,
      at: animation.currentTime,
      effect,
      timing: effect?.getTiming() as OptionalEffectTiming | undefined,
      keyframes: effect?.getKeyframes() ?? [],
    };
  });
  return () => {
    for (const animation of transitionsOf(doc)) {
      if (running.some((entry) => entry.animation === animation)) {
        continue;
      }
      const effect = keyframeEffectOf(animation);
      const { transitionProperty } = animation;
      const cut = running.find(
        (entry) =>
          entry.animation.transitionProperty === transitionProperty &&
          entry.effect?.target === effect?.target &&
          entry.effect?.pseudoElement === effect?.pseudoElement,
      );
      if (cut === undefined || effect === null) {
        animation.cancel();
      } else {
        // 끊긴 자리부터 이어 간다.
        effect.setKeyframes([...cut.keyframes]);
        effect.updateTiming(cut.timing);
        seek(animation, cut.at);
      }
    }
    for (const { element, top, left } of scrolled) {
      if (element.scrollTop !== top || element.scrollLeft !== left) {
        element.scrollTo({ top, left, behavior: 'instant' });
      }
    }
  };
};

/** 확정 전 인라인 미리보기를 잠시 걷고, 다시 거는 함수를 반환한다. */
const liftElement = (snapshot: ElementSnapshot): (() => void) => {
  const { element, declarations } = snapshot;
  const style = styleOf(element);
  if (style === null) {
    return () => undefined;
  }
  const isUntouched = style.cssText === snapshot.appliedCssText;
  // 텍스트를 다시 넣으면 `!important` 선언이 뒤로 밀리므로, 값을 다 알면 바꾼 속성만 고친다.
  const isKnown = [...snapshot.applied.keys()].every(
    (property) =>
      snapshot.original.get(property)?.value !== '' || snapshot.applied.get(property)?.value === '',
  );
  if (isUntouched && isKnown) {
    restoreProperties(snapshot, style, 'keep');
    return () => setImportant(style, declarations);
  }
  const shown = isUntouched ? undefined : losslessTextOf(element, style);
  if (snapshot.originalCssText !== undefined && (isUntouched || shown !== undefined)) {
    restoreElement(snapshot);
    return () => {
      if (shown === undefined) {
        setImportant(style, declarations);
      } else {
        style.cssText = shown;
      }
    };
  }
  const lifted = restoreProperties(snapshot, style, 'keep');
  return () => {
    for (const property of lifted) {
      const { value, priority } = snapshot.applied.get(property) ?? { value: '', priority: '' };
      style.setProperty(property, value, priority);
    }
  };
};

/** 확정 전 인라인 미리보기와 `marked` 의 확정한 규칙을 잠시 걷고 읽는다. */
const readLifted = <T>(
  doc: Document,
  marked: Element | null,
  read: () => T,
  snapshots = activeByDocument.get(doc)?.elements ?? [],
): T => {
  const marks = marked?.getAttribute(PREVIEW_ATTR) ?? null;
  const stateMarked = Array.from(
    doc.querySelectorAll(`[${PREVIEW_ATTR}*="${STATE_PREVIEW_PREFIX}"]`),
  ).filter((element) => element !== marked);
  if (snapshots.length === 0 && marks === null && stateMarked.length === 0) {
    return read();
  }
  const release = holdPage(doc);
  const undo: (() => void)[] = [];
  try {
    for (const snapshot of snapshots) {
      undo.push(liftElement(snapshot));
    }
    for (const element of stateMarked) {
      const all = element.getAttribute(PREVIEW_ATTR) ?? '';
      undo.push(() => element.setAttribute(PREVIEW_ATTR, all));
      const kept = all.split(/\s+/).filter((mark) => !mark.startsWith(STATE_PREVIEW_PREFIX));
      if (kept.length === 0) {
        element.removeAttribute(PREVIEW_ATTR);
      } else {
        element.setAttribute(PREVIEW_ATTR, kept.join(' '));
      }
    }
    marked?.removeAttribute(PREVIEW_ATTR);
    return read();
  } finally {
    for (const show of undo) {
      show();
    }
    if (marks !== null) {
      marked?.setAttribute(PREVIEW_ATTR, marks);
    }
    release();
  }
};

/** `element` 에 걸린 미리보기를 걷고 읽는다. 걸린 미리보기가 없으면 페이지를 바꾸지 않는다. */
export const withoutPreview = <T>(element: Element, read: () => T): T => {
  const doc = element.ownerDocument;
  const marks = element.getAttribute(PREVIEW_ATTR);
  const rules =
    marks === null ? '' : (doc.querySelector(PREVIEW_STYLE_SELECTOR)?.textContent ?? '');
  const isMarked = (marks ?? '').split(/\s+/).some((mark) => mark !== '' && rules.includes(mark));
  return readLifted(doc, isMarked ? element : null, () => readSettled([element], read));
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
        originalCssText: losslessTextOf(element, style),
        original: readDeclarations(style),
        declarations,
        appliedCssText: '',
        applied: new Map(),
      };
      snapshots.push(snapshot);
      setImportant(style, declarations);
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
  const visibleSides = readSettled([element], () => countVisibleBorderSides(element));
  return requested.filter((property) =>
    property === 'border-color'
      ? visibleSides === 0
      : visibleSides < BORDER_SIDES.length &&
        !NO_BORDER_VALUE_PATTERN.test(local.get(property) ?? ''),
  );
};

const PARENT_BLOCKED_HINT = '페이지 전체를 감싸는 부모는 바꿀 수 없어요';

const EMPTY_LAYOUT: InlineStyleLayoutResult = {
  target: null,
  declarations: [],
  parentDeclarations: [],
  affectedCount: 0,
  notes: [],
  failures: [],
  choices: [],
};

/** 이 요소의 여백을 `auto` 로 만든 확정한 편집의 표식들. */
const autoOwnersOf = (self: Element, margin: string): readonly string[] => {
  const rules = (self.ownerDocument.querySelector(PREVIEW_STYLE_SELECTOR)?.textContent ?? '').split(
    '}',
  );
  return (self.getAttribute(PREVIEW_ATTR) ?? '').split(/\s+/).filter((mark) =>
    rules.some(
      (rule) =>
        rule.trim().startsWith(`[${PREVIEW_ATTR}~="${mark}"] {`) &&
        // 뒤에 적은 단축 속성이 덮었으면 걸려 있지 않다.
        Array.from(rule.matchAll(/ ([\w-]+): ([^;]*) !important;/g))
          .filter(([, property = '']) => covers(property, margin))
          .at(-1)?.[0] === ` ${margin}: auto !important;`,
    ),
  );
};

/** 페이지를 잠시 바꾸고 읽은 뒤 제자리로 돌린다. */
const readChanged = <T>(
  elements: readonly Element[],
  change: () => readonly (() => void)[],
  read: () => T,
): T => {
  const doc = elements[0]?.ownerDocument;
  const release = doc === undefined ? undefined : holdPage(doc);
  const undo = change();
  try {
    return readSettled(elements, read);
  } finally {
    for (const back of undo) {
      back();
    }
    release?.();
  }
};

/** 화면에 없는 저장값을 잠시 건다. */
const showSaved = (
  element: Element,
  declarations: readonly InlineStyleDeclarationInput[],
): (() => void) => {
  const before = element.getAttribute('style');
  const style = styleOf(element);
  const values = new Map(declarations.map(({ property, value }) => [property, value]));
  if (style !== null && before !== null && !isLosslessText(element, style, before)) {
    // 텍스트를 다시 넣으면 원본 선언이 빠지므로 바꾼 속성만 되돌린다. 값을 읽을 수 없는 속성은
    // 되살릴 수 없어 건드리지 않는다.
    const original = readDeclarations(style);
    const lost = [...original].flatMap(([property, { value }]) => (value === '' ? [property] : []));
    for (const property of values.keys()) {
      if (lost.some((other) => covers(property, other) || covers(other, property))) {
        values.delete(property);
      }
    }
    setImportant(style, values);
    const applied = readDeclarations(style);
    return () => {
      restoreProperties({ original, applied }, style, 'remove');
    };
  }
  if (style !== null) {
    setImportant(style, values);
  }
  return () => {
    // 속성을 한 번 읽어야 Chromium 이 빈 style="" 을 남기지 않는다.
    if (element.getAttribute('style') !== before) {
      if (before === null) {
        element.removeAttribute('style');
      } else {
        element.setAttribute('style', before);
      }
    }
  };
};

type ConfirmLayer = {
  readonly declarations: readonly InlineStyleDeclarationInput[];
  readonly parentDeclarations: readonly InlineStyleDeclarationInput[];
};

/** 확정하면 걸려 있을 값을 잠시 걸고 읽는다. 뒤의 층이 이긴다. */
const readAfterConfirm = <T>(
  self: Element,
  parent: Element | null,
  layers: readonly ConfirmLayer[],
  read: () => T,
): T => {
  const shown = [
    { element: self, declarations: layers.flatMap(({ declarations }) => declarations) },
    ...(parent === null
      ? []
      : [
          {
            element: parent,
            declarations: layers.flatMap(({ parentDeclarations }) => parentDeclarations),
          },
        ]),
  ].flatMap(({ element, declarations }) => {
    const values = new Map<string, string>();
    for (const { property, value } of declarations) {
      // 뒤에 다시 적어야 단축 속성과 겹칠 때 이긴다.
      values.delete(property);
      values.set(property, value);
    }
    return values.size === 0
      ? []
      : [
          {
            element,
            declarations: Array.from(values, ([property, value]) => ({ property, value })),
          },
        ];
  });
  return shown.length === 0
    ? readSettled([self, parent], read)
    : readChanged(
        parent === null ? [self] : [self, parent],
        () => shown.map(({ element, declarations }) => showSaved(element, declarations)),
        read,
      );
};

/** 확정한 규칙에서 고른 선언만 잠시 뺀다. */
const hideDeclarations = (
  doc: Document,
  isHidden: (mark: string, property: string, value: string) => boolean,
): (() => void) => {
  const style = doc.querySelector(PREVIEW_STYLE_SELECTOR);
  const before = style?.textContent ?? '';
  const after = before.replace(
    /\[data-cp-preview~="([^"]*)"\] \{([^}]*)\}/g,
    (_rule, mark: string, body: string) =>
      `[${PREVIEW_ATTR}~="${mark}"] {${body.replace(
        / ([\w-]+): ([^;]*) !important;/g,
        (declaration, property: string, value: string) =>
          isHidden(mark, property, value) ? '' : declaration,
      )}}`,
  );
  if (style === null || after === before) {
    return () => undefined;
  }
  style.textContent = after;
  return () => {
    style.textContent = before;
  };
};

const isMarkShown = (element: Element, mark: string): boolean =>
  (element.getAttribute(PREVIEW_ATTR) ?? '').split(/\s+/).includes(mark) &&
  (element.ownerDocument.querySelector(PREVIEW_STYLE_SELECTOR)?.textContent ?? '').includes(
    `[${PREVIEW_ATTR}~="${mark}"] {`,
  );

const MARGINS = ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'];

/** 이 항목이 저장한 이전 밀기를 걷은 상태를 읽는다. 저장했지만 화면에 없는 나머지 값은 함께 걸고 읽는다. */
const placementBaseOf =
  (self: Element, changeId: string, { saved, typed }: Known): SelfBox['readBase'] =>
  (lifted) => {
    const doc = self.ownerDocument;
    const hidden = [
      ...hiddenSelfOf(self, changeId, saved).filter(({ property }) => !lifted.includes(property)),
      ...typed,
    ];
    const isLifted = (mark: string, property: string): boolean =>
      mark === changeId && lifted.includes(property);
    const readAuto = (margin: string, value: string): boolean =>
      // 테스트 DOM 과 일부 브라우저에는 computedStyleMap 이 없다.
      (self.computedStyleMap?.().get(margin)?.toString() ?? value) === 'auto' ||
      (self.computedStyleMap === undefined &&
        !typed.some(({ property }) => covers(property, margin)) &&
        autoOwnersOf(self, margin).length > 0);
    const read = () => {
      const computed = doc.defaultView?.getComputedStyle(self);
      const values = Object.fromEntries(
        PLACEMENT_PROPERTIES.map((name) => [
          name,
          flexSideOf(computed?.getPropertyValue(name) ?? ''),
        ]),
      );
      return {
        values,
        autos: MARGINS.filter((margin) => readAuto(margin, values[margin] ?? '')),
        others: MARGINS.filter((margin) =>
          autoOwnersOf(self, margin).some((mark) => mark !== changeId),
        ),
      };
    };
    const readWithout = (isHidden: (mark: string, property: string, value: string) => boolean) =>
      readChanged(
        [self],
        () => [
          hideDeclarations(doc, isHidden),
          ...(hidden.length === 0 ? [] : [showSaved(self, hidden)]),
        ],
        read,
      );
    const base = lifted.length + hidden.length === 0 ? read() : readWithout(isLifted);
    const alone =
      base.others.length === 0
        ? undefined
        : readWithout(
            (mark, property, value) =>
              isLifted(mark, property) ||
              (mark !== changeId && value === 'auto' && MARGINS.includes(property)),
          );
    return {
      values: base.values,
      autos: base.autos,
      withoutOthers: Object.fromEntries(
        base.others
          .filter((margin) => alone?.autos.includes(margin) === false)
          .map((margin) => [margin, alone?.values[margin] || '0px']),
      ),
    };
  };

const readSelfBox = (self: Element, parent: Element, changeId: string, known: Known): SelfBox => {
  const { saved, typed } = known;
  const pending = [...hiddenSelfOf(self, changeId, saved), ...typed];
  const view = self.ownerDocument.defaultView;
  const read = (element: Element, property: string): string =>
    view?.getComputedStyle(element).getPropertyValue(property) ?? '';
  const items = Array.from(parent.children)
    .filter(
      (child) =>
        child === self ||
        !(
          isOwnCollectorElement(child) ||
          /^(?:script|style|template)$/i.test(child.localName) ||
          read(child, 'display') === 'none' ||
          /^(?:absolute|fixed)$/.test(read(child, 'position'))
        ),
    )
    .sort((left, right) => Number(read(left, 'order')) - Number(read(right, 'order')));
  const before = items.indexOf(self);
  return {
    position: read(self, 'position'),
    values: readChanged(
      [self],
      () => [showSaved(self, pending)],
      () =>
        Object.fromEntries(
          SELF_LAYOUT_PROPERTIES.map((name) => [name, flexSideOf(read(self, name))]),
        ),
    ),
    before,
    after: items.length - before - 1,
    isFilled: items.some((item) => Number(read(item, 'flex-grow')) > 0),
    placed: Object.fromEntries(
      saved.self.flatMap(({ property, value }) => {
        const axis = saved.placed[property];
        // 함께 적은 값이 덮는 밀기는 확정하면 사라진다.
        return axis === undefined || typed.some((entry) => covers(entry.property, property))
          ? []
          : [[property, { axis, value }]];
      }),
    ),
    readBase: placementBaseOf(self, changeId, known),
  };
};

const NOTHING_SAVED: SavedLayout = { self: [], parent: [], placed: {} };

/** 배치를 계산할 때 화면과 함께 볼 값. */
type Known = {
  readonly saved: SavedLayout;
  /** 같은 요청에서 직접 적은 선언. 저장한 값 뒤, 배치 앞에 걸린다. */
  readonly typed: readonly InlineStyleDeclarationInput[];
};

/** 저장했지만 화면에 없는 선택 요소의 값. */
const hiddenSelfOf = (self: Element, changeId: string, saved: SavedLayout): SavedLayout['self'] =>
  isMarkShown(self, changeId) ? [] : saved.self;

/** AI 가 준 선언도 저장되므로 로컬 문법에 없는 속성은 공유 문법으로 본다. */
const isSafeSaved = ({ property, value }: InlineStyleDeclarationInput): boolean =>
  isSafeDeclaration({ property, value }) || validateStylePreviewDeclaration(property, value).ok;

/** 저장값도 화면에 거므로 다른 선언과 같은 기준으로 거른다. */
const safeSavedOf = (saved: SavedLayout = NOTHING_SAVED): SavedLayout => ({
  self: saved.self.filter(isSafeSaved),
  parent: saved.parent.filter(isSafeSaved),
  placed: saved.placed,
});

/** 저장했지만 화면에 없는 부모 배치. 미리보기를 껐거나 표식을 붙일 수 없는 요소다. */
const hiddenParentOf = (
  { parent }: RelatedTargets,
  changeId: string,
  saved: SavedLayout,
): SavedLayout['parent'] =>
  parent === null || isMarkShown(parent, parentPreviewKey(changeId)) ? [] : saved.parent;

/** 이전 미리보기를 지운 뒤에 불러야 미리보기 전 값을 기준으로 계산한다. */
const planLayout = (
  self: Element,
  related: RelatedTargets,
  intents: readonly LayoutIntent[],
  answers: LayoutAnswers,
  changeId: string,
  known: Known,
): InlineStyleLayoutResult => {
  const { parent } = related;
  const hidden = hiddenParentOf(related, changeId, known.saved);
  if (parent === null || hidden.length === 0) {
    return planShownLayout(self, related, intents, answers, changeId, known);
  }
  // 저장한 부모 배치 안에서 놓이므로 그 상태로 계산하고 함께 보여 준다.
  const plan = readChanged(
    [self, parent],
    () => [showSaved(parent, hidden)],
    () => planShownLayout(self, related, intents, answers, changeId, known),
  );
  // 저장만 되어 있고 화면에는 없으므로 이미 그렇다고 하지 않고 보여 준다.
  const isOnlySaved = plan.notes.includes(LAYOUT_SAME_NOTE);
  if (
    (plan.target === 'self' && !intents.some(isSelfIntent)) ||
    (plan.declarations.length + plan.parentDeclarations.length === 0 && !isOnlySaved)
  ) {
    return plan;
  }
  const next = plan.parentDeclarations.map(({ property }) => property);
  return {
    ...plan,
    notes: plan.notes.filter((note) => note !== LAYOUT_SAME_NOTE),
    target: plan.target ?? 'parent',
    affectedCount: plan.affectedCount || resolveRelatedTargets(parent).childCount,
    parentDeclarations: [
      ...hidden
        .filter(({ property }) => !next.includes(property))
        .map((entry) => ({ ...entry, source: '', isSaved: true })),
      ...plan.parentDeclarations,
    ],
  };
};

const planShownLayout = (
  self: Element,
  related: RelatedTargets,
  intents: readonly LayoutIntent[],
  answers: LayoutAnswers,
  changeId: string,
  known: Known,
): InlineStyleLayoutResult => {
  const selfIntents = intents.filter(isSelfIntent);
  const boxIntents = intents.filter((intent) => !isSelfIntent(intent));
  const { box, ...plan } =
    boxIntents.length === 0
      ? { ...EMPTY_LAYOUT, box: undefined }
      : planBoxLayout(self, related, boxIntents, answers);
  // 부모 배치가 정해지지 않았으면 그 안에서 어떻게 놓을지도 정할 수 없다.
  if (selfIntents.length === 0 || plan.choices.includes('target')) {
    return plan;
  }
  const { parent } = related;
  if (parent === null) {
    const failures = selfIntents.map(({ source }) => ({ source, hint: LAYOUT_FIRST_HINT }));
    return { ...plan, failures: [...plan.failures, ...failures] };
  }
  const own = resolveSelfLayout(
    box ?? readLayoutBox(parent),
    readSelfBox(self, parent, changeId, known),
    selfIntents,
  );
  const placed = own.declarations.filter(isSafeDeclaration);
  // 저장했지만 화면에 없는 나머지 값도 함께 보여 준다.
  const isSame = own.notes.includes(LAYOUT_SAME_NOTE);
  const hidden =
    placed.length > 0 || isSame
      ? hiddenSelfOf(self, changeId, known.saved).filter(
          ({ property }) =>
            ![...known.typed, ...placed].some((entry) => covers(entry.property, property)),
        )
      : [];
  const hasBox = plan.declarations.length + plan.parentDeclarations.length > 0;
  return {
    ...plan,
    ...(hasBox ? {} : { target: null, affectedCount: 0 }),
    declarations: [
      ...plan.declarations,
      ...hidden.map((entry) => ({ ...entry, source: '', isSaved: true })),
      ...placed,
    ],
    notes: [...new Set([...plan.notes, ...own.notes])].filter(
      // 저장만 되어 있고 화면에는 없으므로 이미 그렇다고 하지 않고 보여 준다.
      (note) => note !== LAYOUT_SAME_NOTE || hidden.length === 0,
    ),
    failures: [...plan.failures, ...own.failures],
  };
};

/** 화면에 보이는 배치에서 쓸 수 없는 배치 컨트롤과 이유. 읽기만 한다. */
export const readLayoutState = (
  self: Element,
  answers: LayoutAnswers,
  changeId = '',
  savedLayout?: SavedLayout,
): LayoutState => {
  const saved = safeSavedOf(savedLayout);
  const related = resolveRelatedTargets(self);
  // 확정 전 미리보기가 걸려 있으면 저장한 부모 배치도 이미 함께 걸려 있다.
  const hidden = activeByDocument.has(self.ownerDocument)
    ? []
    : hiddenParentOf(related, changeId, saved);
  const read = () => readShownLayoutState(self, related, answers, changeId, saved);
  return related.parent === null || hidden.length === 0
    ? read()
    : readChanged([self, related.parent], () => [showSaved(related.parent ?? self, hidden)], read);
};

const readShownLayoutState = (
  self: Element,
  related: RelatedTargets,
  answers: LayoutAnswers,
  changeId: string,
  saved: SavedLayout,
): LayoutState => {
  const { parent } = related;
  const wrap = planBoxLayout(self, related, [{ kind: 'wrap', value: 'wrap', source: '' }], answers);
  const blocked: Record<string, string | undefined> = {
    // 안쪽을 고르면 되는 때는 막지 않는다.
    wrap: wrap.choices.length > 0 ? undefined : wrap.failures[0]?.hint,
  };
  if (parent !== null) {
    const box = readLayoutBox(parent);
    const own = readSelfBox(self, parent, changeId, { saved, typed: [] });
    for (const intent of [
      ...(['left', 'right', 'top', 'bottom', 'center'] as const).map(
        (to) => ({ kind: 'self-place', to }) as const,
      ),
      { kind: 'fill' } as const,
      { kind: 'span', count: 2 } as const,
    ]) {
      blocked['to' in intent ? intent.to : intent.kind] = resolveSelfLayout(box, own, [
        { ...intent, source: '' },
      ]).failures[0]?.hint;
    }
  }
  return { isWrapped: wrap.notes.includes(LAYOUT_SAME_NOTE), blocked };
};

/** `box` 는 부모를 바꿨을 때 바뀐 뒤의 부모 배치다. */
const planBoxLayout = (
  self: Element,
  related: RelatedTargets,
  intents: readonly BoxIntent[],
  answers: LayoutAnswers,
  isElsewhere = false,
): InlineStyleLayoutResult & { readonly box?: LayoutBox } => {
  const parentChildCount =
    related.parent === null ? 0 : resolveRelatedTargets(related.parent).childCount;
  const target = chooseLayoutTarget({
    parentAllowed: related.parentAllowed,
    parentChildCount,
    selfChildCount: related.childCount,
    ...(answers.target === undefined ? {} : { answer: answers.target }),
  });
  if (target === 'choose') {
    return { ...EMPTY_LAYOUT, choices: ['target'] };
  }
  if (target === 'inside' || target === 'blocked') {
    return {
      ...EMPTY_LAYOUT,
      choices: target === 'inside' ? [target] : [],
      failures: intents.map(({ source }) => ({ source, hint: PARENT_BLOCKED_HINT })),
    };
  }
  const { axis } = answers;
  const choices: LayoutChoice[] = [];
  const settled = intents.flatMap((intent): readonly BoxIntent[] => {
    if (intent.kind !== 'align' || intent.axis !== 'choose') {
      return [intent];
    }
    if (axis === undefined) {
      choices.push('axis');
      return [];
    }
    const axes = axis === 'both' ? (['horizontal', 'vertical'] as const) : [axis];
    return axes.map((chosen) => ({ ...intent, axis: chosen }));
  });
  const isParent = target === 'parent' && related.parent !== null;
  const { box, ...resolution } = resolveLayout(
    readLayoutBox(isParent ? related.parent : self),
    settled,
    isElsewhere,
  );
  const declarations = resolution.declarations.filter(isSafeDeclaration);
  return {
    ...resolution,
    target,
    declarations: isParent ? [] : declarations,
    parentDeclarations: isParent ? declarations : [],
    affectedCount: isParent ? parentChildCount : related.childCount,
    choices,
    ...(isParent ? { box } : {}),
  };
};

export function applyInlineStylePreview(
  doc: Document,
  input: InlineStyleApplyInput,
): InlineStyleApplyResult {
  // 이전 미리보기를 걷고 읽은 뒤 제자리로 돌려놓고, 새 미리보기로는 읽기 없이 한 번에 바꾼다.
  const planned = readLifted(doc, null, () => planPreview(doc, input));
  clearInlineStylePreview(doc);
  return typeof planned === 'function' ? planned() : planned;
}

/** 계산된 전환. 속성과 시간의 개수가 다르면 `transition` 은 비어 있으므로 하나씩 맞춰 적는다. */
const transitionOf = (element: Element): string => {
  const style = getComputedStyle(element);
  const listOf = (name: string): string[] =>
    style
      .getPropertyValue(`transition-${name}`)
      .split(/,(?![^(]*\))/)
      .map((value) => value.trim());
  const properties = listOf('property').filter((name) => name !== '');
  if (properties.length === 0) {
    return style.getPropertyValue('transition');
  }
  const [durations, timings, delays, behaviors] = [
    'duration',
    'timing-function',
    'delay',
    'behavior',
  ].map(listOf);
  return properties
    .map((property, index) => {
      const at = (values: readonly string[] = [], initial: string): string => {
        const value = values[index % values.length] ?? '';
        return value === '' || value === initial ? '' : ` ${value}`;
      };
      const delay = at(delays, '0s');
      return `${property}${at(durations, '') || ' 0s'}${at(timings, 'ease')}${delay}${at(behaviors, 'normal')}`;
    })
    .join(', ');
};

/**
 * 전달하고 견본으로 보일 변수의 색. 테마나 글자색을 따르는 색은 실제로 쓸 자리마다 계산하고,
 * 자리마다 다른 색만 따로 적는다.
 */
const tokenColorsOf = (
  element: Element,
  tokens: ReadonlyMap<string, TokenColor>,
  self: ReadonlyMap<string, string>,
  rules: ReadonlyMap<PseudoState, ReadonlyMap<string, string>>,
): readonly TokenColor[] =>
  [...tokens.values()].flatMap((token): readonly TokenColor[] => {
    const { name, value, color: raw } = token;
    if (raw === undefined || value === null) {
      return [token];
    }
    const { ownerDocument: doc } = element;
    const color = rgbOf(doc, raw);
    const placed = (property: string, state?: PseudoState): readonly TokenColor[] => {
      const shown = new Map([...self, ...(state === undefined ? [] : (rules.get(state) ?? []))]);
      const values = new Map(
        Array.from(shown.set(property, value), ([key, text]) => [
          key,
          tokens.get(tokenNameOf(text) ?? '')?.color ?? text,
        ]),
      );
      const computed = readSettled([element, element.parentElement], () =>
        colorAt(element, property, values),
      );
      const own = computed ? rgbOf(doc, computed) : color;
      return own === color
        ? []
        : [
            {
              name,
              value,
              color: own,
              property: state === undefined ? property : `${state}:${property}`,
            },
          ];
    };
    return [
      { ...token, color },
      ...(dependsOnElement(raw)
        ? [...TOKEN_PROPERTIES].flatMap((property) => [
            ...placed(property),
            ...[...rules].flatMap(([state, values]) =>
              values.get(property) === value ? placed(property, state) : [],
            ),
          ])
        : []),
    ];
  });

/** 이전 미리보기를 걷은 상태에서 부른다. 적용할 것이 있으면 적용하는 함수를 반환한다. */
function planPreview(
  doc: Document,
  input: InlineStyleApplyInput,
): InlineStyleApplyResult | (() => InlineStyleApplyResult) {
  const {
    llmPatches = [],
    intents = [],
    answers = {},
    asksFit = false,
    stateDeclarations = [],
    conditional = [],
  } = input;
  if (
    input.declarations.length === 0 &&
    llmPatches.length === 0 &&
    intents.length === 0 &&
    stateDeclarations.length === 0 &&
    input.conditional === undefined &&
    input.tokenNames === undefined &&
    !asksFit
  ) {
    return { applied: false, appliedCount: 0 };
  }
  const isSafeTyped = (entry: InlineStyleDeclarationInput): boolean =>
    isSafeDeclaration(entry) && (!entry.value.includes('var(') || isTokenDeclaration(entry));
  const local = new Map<string, string>();
  for (const declaration of input.declarations) {
    if (!isSafeTyped(declaration)) {
      return { applied: false, appliedCount: 0, reason: 'safety-rejected' };
    }
    local.delete(declaration.property);
    local.set(declaration.property, declaration.value);
  }
  if (!stateDeclarations.every((entry) => entry.declarations.every((one) => isSafeTyped(one)))) {
    return { applied: false, appliedCount: 0, reason: 'safety-rejected' };
  }
  const element = resolveSingleTarget(doc, input);
  if (element === 'detached' || element === 'ambiguous') {
    return { applied: false, appliedCount: 0, reason: element };
  }
  if (styleOf(element) === null) {
    return { applied: false, appliedCount: 0, reason: 'unsupported-target' };
  }

  const tokens = new Map(
    [
      ...(input.tokenNames ?? []),
      ...[input, ...stateDeclarations].flatMap(({ declarations }) =>
        declarations.flatMap(({ value }) => tokenNameOf(value) ?? []),
      ),
    ].map((name) => [name, readToken(element, name)]),
  );
  /** 변수를 색으로 쓸 수 있는 값으로 바꾸고, 색이 아니어서 뺀 속성을 돌려준다. */
  const resolveTokens = (values: Map<string, string>): string[] => {
    const dropped: string[] = [];
    for (const [property, value] of values) {
      const token = tokens.get(tokenNameOf(value) ?? '');
      if (token?.value === null) {
        values.delete(property);
        dropped.push(property);
      } else if (token !== undefined) {
        values.set(property, token.value);
      }
    }
    return dropped;
  };
  const droppedTokens = resolveTokens(local);

  const related = resolveRelatedTargets(element);
  const asked = sanitizeLlmDeclarations(
    llmPatches
      .filter(({ target }) => target === 'self')
      .flatMap(({ declarations }) => declarations),
  ).declarations;
  const typed = [
    ...asked.filter(({ property }) => !local.has(property)),
    // 전환은 자리를 바꾸지 않는다. 함께 걸면 배치를 읽는 동안 값이 움직인다.
    ...Array.from(local, ([property, value]) => ({ property, value })).filter(
      ({ property }) => property !== 'transition',
    ),
  ];
  const saved = safeSavedOf(input.saved);
  const layout =
    intents.length === 0
      ? undefined
      : readSettled([element, related.parent], () =>
          planLayout(element, related, intents, answers, input.changeId, { saved, typed }),
        );
  const isHidden = ({ isSaved }: LayoutDeclaration): boolean => isSaved === true;
  const hidden = (layout?.declarations ?? []).filter(isHidden);
  for (const { property, value } of (layout?.declarations ?? []).filter(
    (entry) => !isHidden(entry),
  )) {
    local.delete(property);
    local.set(property, value);
  }
  const localOf = {
    self: Array.from(local, ([property, value]) => ({ property, value })),
    parent: layout?.parentDeclarations ?? [],
    children: [],
  };

  let droppedCount = 0;
  const llmDeclarationsOf = (target: StylePreviewPatch['target']): Map<string, string> => {
    const sanitized = sanitizeLlmDeclarations(
      llmPatches.filter((patch) => patch.target === target).flatMap((patch) => patch.declarations),
    );
    droppedCount += sanitized.droppedCount;
    const declarations = withoutLocallyCovered(sanitized.declarations, localOf[target]);
    return new Map(declarations.map(({ property, value }) => [property, value]));
  };
  const llmSelf = llmDeclarationsOf('self');
  const llmParent = llmDeclarationsOf('parent');
  const llmChildren = llmDeclarationsOf('children');

  const confirmed: readonly ConfirmLayer[] = [
    {
      declarations: typed,
      parentDeclarations: related.parentAllowed
        ? Array.from(llmParent, ([property, value]) => ({ property, value }))
        : [],
    },
    // 저장해 둔 값은 아래에서 순서대로 건다.
    ...(layout === undefined
      ? []
      : [
          {
            declarations: layout.declarations.filter((entry) => !isHidden(entry)),
            parentDeclarations: layout.parentDeclarations.filter((entry) => !isHidden(entry)),
          },
        ]),
  ];
  const layersOf = (layers: readonly LayoutLayer[]): readonly ConfirmLayer[] =>
    layers.map(({ self: own, parent: outer }) => ({
      declarations: own.filter(isSafeSaved),
      parentDeclarations: outer.filter(isSafeSaved),
    }));
  const elsewhere: InlineStyleLayoutResult[] = [];
  for (const { intents: requested, under, saved: before, savedUnder } of conditional) {
    const earlier = under.flatMap((at) => elsewhere[at] ?? []);
    const { box: _box, ...plan } = readAfterConfirm(
      element,
      related.parent,
      [...layersOf(before), ...confirmed, ...layersOf(savedUnder), ...earlier],
      () =>
        planBoxLayout(
          element,
          related,
          requested.filter((intent) => !isSelfIntent(intent)),
          answers,
          true,
        ),
    );
    elsewhere.push(plan);
  }

  const plans: ElementPlan[] = [];
  const self = new Map<string, string>();
  // 저장한 값, AI 값, 직접 적은 값과 배치 순서로 뒤가 이긴다.
  for (const [property, value] of [
    ...hidden.map((entry) => [entry.property, entry.value] as const),
    ...llmSelf,
    ...local,
  ]) {
    self.delete(property);
    self.set(property, value);
  }
  const isMedia = /^(?:img|video)$/.test(element.localName);
  const skippedProperties = [
    ...droppedTokens,
    ...findSkippedBorderProperties(element, self, local),
    ...((asksFit || local.has('object-fit')) && !isMedia ? ['object-fit'] : []),
  ];
  for (const property of skippedProperties) {
    self.delete(property);
  }
  const rules = new Map<PseudoState, Map<string, string>>();
  for (const { state, declarations } of stateDeclarations) {
    const values = new Map(declarations.map(({ property, value }) => [property, value]));
    const skipped = [
      ...resolveTokens(values),
      ...findSkippedBorderProperties(element, new Map([...self, ...values]), values),
      ...(values.has('object-fit') && !isMedia ? ['object-fit'] : []),
    ];
    for (const property of skipped) {
      values.delete(property);
      skippedProperties.push(`${state}:${property}`);
    }
    rules.set(state, values);
  }
  const shownTokens = tokenColorsOf(element, tokens, self, rules);
  if (self.has('transition')) {
    const changed = [...rules.values()].flatMap((values) => [...values.keys()]);
    const merged = mergeTransition(input.savedTransition || transitionOf(element), changed);
    self.delete('transition');
    if (changed.length > 0 && merged === null) {
      skippedProperties.push('transition');
    } else if (changed.length > 0 && merged !== null) {
      self.set('transition', merged);
    }
  }
  const transition = self.get('transition');
  const stateCount = [...rules.values()].reduce((count, values) => count + values.size, 0);
  const isInState = (property: string): boolean =>
    [...rules.values()].some((values) =>
      [...values.keys()].some((other) => covers(other, property) || covers(property, other)),
    );
  const appliedCount = self.size + stateCount;
  const defaults = new Map<string, string>();
  for (const [property, value] of self) {
    if (property === 'transition' || isInState(property)) {
      self.delete(property);
      defaults.set(property, value);
    }
  }
  rules.set('default', defaults);
  if (self.size > 0) {
    plans.push({ element, declarations: self });
  }
  const parentPlan = new Map([
    ...llmParent,
    ...localOf.parent.map(({ property, value }) => [property, value] as const),
  ]);
  const parent =
    parentPlan.size > 0 && related.parentAllowed && related.parent !== null ? related.parent : null;
  if (parent !== null) {
    plans.push({ element: parent, declarations: parentPlan });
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
    ...(transition === undefined ? {} : { transition }),
    ...(shownTokens.length === 0 ? {} : { tokens: shownTokens }),
    ...(layout === undefined ? {} : { layout }),
    ...(input.conditional === undefined ? {} : { conditional: elsewhere }),
  };
  const hasRules = stateCount + defaults.size > 0;
  return () => {
    const elements = applyPlans(plans);
    if (elements === null) {
      return { applied: false, appliedCount: 0, reason: 'unsupported-target' };
    }
    if (elements.length === 0 && !hasRules) {
      return { applied: false, appliedCount: 0, reason: 'nothing-applied', ...extraFields };
    }
    activeByDocument.set(doc, { changeId: input.changeId, elements });
    // 새 미리보기를 다 건 뒤에 읽으므로 걷힌 상태로 레이아웃이 계산되지 않는다.
    const overflows =
      local.has('overflow') &&
      (element.scrollWidth > element.clientWidth ||
        (!local.has('text-overflow') && element.scrollHeight > element.clientHeight));
    return {
      applied: true,
      appliedCount: appliedCount + localOf.parent.length,
      ...extraFields,
      ...(hasRules ? { stateRules: { element, declarations: rules } } : {}),
      ...(local.has('overflow') ? { overflows } : {}),
      ...(parent === null
        ? {}
        : { parentChildCount: Math.max(resolveRelatedTargets(parent).childCount, 1) }),
      ...(parent === null || localOf.parent.length === 0
        ? {}
        : { layoutElements: { parent, self: element } }),
    };
  };
}

/** 자연어 미리보기가 요소나 조상에 걸려 있는지 판정한다(INT-20261225-011035 FR-4). */
export const isInlinePreviewActive = (doc: Document, element: Element): boolean =>
  (activeByDocument.get(doc)?.elements.some((snapshot) => snapshot.element.contains(element)) ??
    false) ||
  element.closest(`[${PREVIEW_ATTR}*="${STATE_PREVIEW_PREFIX}"]`) !== null;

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
