import { defaultDevtoolsHook, reactVersionOf } from '../fiber/resolve-react-target';
import {
  CLONE_LIMITS,
  type Layer3DCloneBundle,
  type Layer3DPlaneClonePayload,
  type SanitizedCloneNode,
} from '../layer-3d/dom-clone-types';

// INT-20261206-005146 FR-02·NFR-01·D-03·D-04·D-11·D-12
// MAIN world 자기 박스 전용 computed-style DOM 복제 수집기(DOM 쓰기 0건).

export const REACT_CLONE_MIN_VERSION = [18, 2] as const;

const MASKED_TEXT = '••••';
const MAX_INLINE_CLONE_DEPTH = 4;
const DEFAULT_MAX_TIME_MS = 180;

const SEMVER_PREFIX_RE = /^\s*(\d+)\.(\d+)/;

const FORBIDDEN_CLONE_TAGS = new Set<string>([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'base',
  'meta',
  'link',
  'form',
  'picture',
  'source',
  'foreignobject',
  'animate',
  'set',
  'image',
  'use',
  'video',
  'audio',
  'canvas',
  'template',
  'noscript',
]);

const COLLECTED_ATTRS = new Set<string>([
  'src',
  'alt',
  'type',
  'value',
  'placeholder',
  'role',
  'aria-label',
  'aria-hidden',
  'title',
  'disabled',
  'readonly',
  'checked',
  'viewbox',
  'width',
  'height',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'points',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'fill-rule',
  'clip-rule',
  'transform',
]);

const VISUAL_MEDIA_OR_FORM_TAGS = new Set<string>([
  'img',
  'svg',
  'input',
  'textarea',
  'select',
  'hr',
]);

/** 정적 기본값 테이블 — DOM 쓰기 없이 기본값과 다른 시각 computed-style만 추출한다. */
const DEFAULT_STYLE_VALUES: Readonly<Record<string, readonly string[]>> = {
  display: ['inline'],
  position: ['static'],
  'box-sizing': ['content-box'],
  'margin-top': ['0px'],
  'margin-right': ['0px'],
  'margin-bottom': ['0px'],
  'margin-left': ['0px'],
  'padding-top': ['0px'],
  'padding-right': ['0px'],
  'padding-bottom': ['0px'],
  'padding-left': ['0px'],
  'background-color': ['rgba(0, 0, 0, 0)', 'transparent'],
  'background-image': ['none'],
  'background-size': ['auto'],
  'background-position': ['0% 0%'],
  'background-repeat': ['repeat'],
  color: ['rgb(0, 0, 0)'],
  'font-size': ['16px'],
  'font-weight': ['400', 'normal'],
  'font-style': ['normal'],
  'line-height': ['normal'],
  'letter-spacing': ['normal'],
  'text-align': ['start'],
  'text-decoration-line': ['none'],
  'text-transform': ['none'],
  'white-space': ['normal'],
  'border-top-width': ['0px'],
  'border-right-width': ['0px'],
  'border-bottom-width': ['0px'],
  'border-left-width': ['0px'],
  'border-top-style': ['none'],
  'border-right-style': ['none'],
  'border-bottom-style': ['none'],
  'border-left-style': ['none'],
  'border-top-color': ['rgb(0, 0, 0)'],
  'border-right-color': ['rgb(0, 0, 0)'],
  'border-bottom-color': ['rgb(0, 0, 0)'],
  'border-left-color': ['rgb(0, 0, 0)'],
  'border-top-left-radius': ['0px'],
  'border-top-right-radius': ['0px'],
  'border-bottom-right-radius': ['0px'],
  'border-bottom-left-radius': ['0px'],
  'box-shadow': ['none'],
  'outline-style': ['none'],
  'outline-width': ['0px'],
  opacity: ['1'],
  overflow: ['visible'],
  'overflow-x': ['visible'],
  'overflow-y': ['visible'],
  'flex-direction': ['row'],
  'justify-content': ['normal'],
  'align-items': ['normal'],
  gap: ['normal', '0px'],
  'vertical-align': ['baseline'],
  visibility: ['visible'],
  fill: ['rgb(0, 0, 0)'],
  stroke: ['none'],
  'stroke-width': ['1px'],
};

export const VISUAL_STYLE_PROPS = Object.keys(DEFAULT_STYLE_VALUES);

const CSS_TO_CAMEL: Readonly<Record<string, string>> = Object.fromEntries(
  VISUAL_STYLE_PROPS.map((prop) => [
    prop,
    prop.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase()),
  ]),
);

export type DomClonePlaneTarget = {
  readonly nodeId: string;
  readonly element: Element | null;
  readonly rect: { readonly width: number; readonly height: number };
  readonly isOffscreen?: boolean;
  readonly collapsed?: boolean;
};

export type CollectDomCloneBundleDeps = {
  readonly targetOrigin: string;
  readonly targets: readonly DomClonePlaneTarget[];
  readonly hasFiber: boolean;
  readonly fiberKey?: string;
  readonly reactVersion?: string;
  readonly devtoolsHook?: unknown;
  readonly getComputedStyle?: (element: Element) => CSSStyleDeclaration;
  readonly now?: () => number;
  readonly maxTimeMs?: number;
  readonly maxBytes?: number;
};

/** React 버전 문자열에서 [major, minor]를 파싱한다. */
export const parseReactSemver = (version: string | undefined): readonly [number, number] | null => {
  if (typeof version !== 'string') {
    return null;
  }
  const match = SEMVER_PREFIX_RE.exec(version);
  if (match === null) {
    return null;
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  if (!Number.isInteger(major) || !Number.isInteger(minor)) {
    return null;
  }
  return [major, minor] as const;
};

/** React 18.2+ 및 `__reactFiber$` 환경에서만 DOM 복제 경로를 활성화한다. */
export const isReactVersionSupportedForClone = (
  version: string | undefined,
  fiberKey?: string,
): boolean => {
  if (fiberKey?.startsWith('__reactInternalInstance$') === true) {
    return false;
  }
  if (version === undefined) {
    return fiberKey === undefined || fiberKey.startsWith('__reactFiber$');
  }
  const parsed = parseReactSemver(version);
  if (parsed === null) {
    return false;
  }
  const [major, minor] = parsed;
  const [minMajor, minMinor] = REACT_CLONE_MIN_VERSION;
  return major > minMajor || (major === minMajor && minor >= minMinor);
};

const defaultNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

const readStyleProp = (computed: CSSStyleDeclaration, prop: string): string => {
  if (typeof computed.getPropertyValue === 'function') {
    const val = computed.getPropertyValue(prop);
    if (typeof val === 'string' && val.length > 0) {
      return val.trim();
    }
  }
  const camel = CSS_TO_CAMEL[prop];
  if (camel !== undefined) {
    const fallback = (computed as unknown as Record<string, unknown>)[camel];
    if (typeof fallback === 'string' && fallback.length > 0) {
      return fallback.trim();
    }
  }
  return '';
};

const isTransparentColor = (value: string): boolean =>
  value === '' || value === 'transparent' || value === 'rgba(0, 0, 0, 0)';

const isZeroPx = (value: string): boolean => value === '' || value === '0px' || value === '0';

const hasVisualBoxStyle = (computed: CSSStyleDeclaration): boolean => {
  const bgColor = readStyleProp(computed, 'background-color');
  if (!isTransparentColor(bgColor)) {
    return true;
  }
  const bgImage = readStyleProp(computed, 'background-image');
  if (bgImage !== '' && bgImage !== 'none') {
    return true;
  }
  const sides = ['top', 'right', 'bottom', 'left'] as const;
  for (const side of sides) {
    const width = readStyleProp(computed, `border-${side}-width`);
    const style = readStyleProp(computed, `border-${side}-style`);
    if (!isZeroPx(width) && style !== 'none' && style !== 'hidden') {
      return true;
    }
  }
  const boxShadow = readStyleProp(computed, 'box-shadow');
  if (boxShadow !== '' && boxShadow !== 'none') {
    return true;
  }
  const outlineStyle = readStyleProp(computed, 'outline-style');
  if (outlineStyle !== '' && outlineStyle !== 'none') {
    return true;
  }
  return false;
};

const serializeStyleDiff = (computed: CSSStyleDeclaration): string => {
  const declarations: string[] = [];
  for (const prop of VISUAL_STYLE_PROPS) {
    const value = readStyleProp(computed, prop);
    if (value.length === 0) {
      continue;
    }
    const defaults = DEFAULT_STYLE_VALUES[prop];
    if (defaults !== undefined && defaults.includes(value)) {
      continue;
    }
    declarations.push(`${prop}:${value}`);
  }
  const joined = declarations.join(';');
  return joined.length <= CLONE_LIMITS.MAX_STYLE_ENTRY_LEN
    ? joined
    : joined.slice(0, CLONE_LIMITS.MAX_STYLE_ENTRY_LEN);
};

const isElementContentEditable = (element: Element): boolean => {
  const attr = element.getAttribute('contenteditable');
  if (attr !== null) {
    const normalized = attr.trim().toLowerCase();
    if (normalized === '' || normalized === 'true' || normalized === 'plaintext-only') {
      return true;
    }
  }
  return (element as Partial<HTMLElement>).isContentEditable === true;
};

const collectSafeAttrs = (
  element: Element,
  tag: string,
): Readonly<Record<string, string>> | undefined => {
  const attrs: Record<string, string> = {};
  let count = 0;

  for (
    let i = 0;
    i < element.attributes.length && count < CLONE_LIMITS.MAX_ATTRS_PER_NODE;
    i += 1
  ) {
    const attr = element.attributes[i];
    if (attr === undefined) {
      continue;
    }
    const lower = attr.name.toLowerCase();
    if (lower.startsWith('data-') || lower.startsWith('on') || !COLLECTED_ATTRS.has(lower)) {
      continue;
    }
    if ((tag === 'input' || tag === 'textarea') && (lower === 'value' || lower === 'placeholder')) {
      attrs[lower] = MASKED_TEXT;
      count += 1;
      continue;
    }
    const key = lower === 'viewbox' ? 'viewBox' : lower;
    attrs[key] = attr.value.slice(0, CLONE_LIMITS.MAX_ATTR_LEN);
    count += 1;
  }

  if (tag === 'input' || tag === 'textarea') {
    const liveValue = (element as Partial<HTMLInputElement>).value;
    if (typeof liveValue === 'string' && liveValue.length > 0 && attrs.value === undefined) {
      attrs.value = MASKED_TEXT;
    }
  }

  return Object.keys(attrs).length > 0 ? attrs : undefined;
};

const estimateNodeBytes = (node: SanitizedCloneNode): number => {
  if (node.kind === 'text') {
    return 24 + node.text.length * 2;
  }
  let bytes = 48 + node.tag.length;
  if (node.attrs !== undefined) {
    for (const [k, v] of Object.entries(node.attrs)) {
      bytes += k.length + v.length + 8;
    }
  }
  if (node.children !== undefined) {
    for (const child of node.children) {
      bytes += estimateNodeBytes(child);
    }
  }
  return bytes;
};

export const utf8ByteLength = (text: string): number => {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).byteLength;
  }
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
};

/**
 * MAIN world에서 각 층의 자기 박스 전용 computed-style 복제 번들을 수집한다.
 * - 하위 층 요소(`layerElementSet`)는 절대 재귀 복제하지 않는다(D-12).
 * - DOM 쓰기 0건, 스타일 테이블 중복 제거, 2MB/시간 예산 하드 컷을 적용한다.
 */
export const collectDomCloneBundle = (deps: CollectDomCloneBundleDeps): Layer3DCloneBundle => {
  const now = deps.now ?? defaultNow;
  const start = now();
  const resolvedVersion =
    deps.reactVersion ?? reactVersionOf(deps.devtoolsHook ?? defaultDevtoolsHook());

  const makeFallback = (
    fallbackReason: Layer3DCloneBundle['fallbackReason'],
  ): Layer3DCloneBundle => {
    const base: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: deps.targetOrigin,
      styleTable: [],
      planes: [],
      byteLength: 0,
      captureMs: Math.max(0, Math.round(now() - start)),
      ...(fallbackReason === undefined ? {} : { fallbackReason }),
    };
    return { ...base, byteLength: utf8ByteLength(JSON.stringify(base)) };
  };

  if (!deps.hasFiber) {
    return makeFallback('non-react');
  }

  if (!isReactVersionSupportedForClone(resolvedVersion, deps.fiberKey)) {
    return makeFallback('react-version-below-18.2');
  }

  const readComputedStyle =
    deps.getComputedStyle ??
    ((el: Element): CSSStyleDeclaration => {
      const view = el.ownerDocument?.defaultView ?? globalThis;
      return view.getComputedStyle(el);
    });

  const maxTimeMs = deps.maxTimeMs ?? DEFAULT_MAX_TIME_MS;
  const maxBytes = Math.min(
    deps.maxBytes ?? CLONE_LIMITS.MAX_BUNDLE_BYTES,
    CLONE_LIMITS.MAX_BUNDLE_BYTES,
  );

  const cappedTargets = deps.targets.slice(0, CLONE_LIMITS.MAX_PLANES);
  const layerElementSet = new Set<Element>();
  for (const target of cappedTargets) {
    if (target.element !== null) {
      layerElementSet.add(target.element);
    }
  }

  const styleTable: string[] = [];
  const styleIndexByCss = new Map<string, number>();
  let estimatedBytes = 128 + deps.targetOrigin.length;

  const internStyle = (css: string): number => {
    const existing = styleIndexByCss.get(css);
    if (existing !== undefined) {
      return existing;
    }
    if (styleTable.length >= CLONE_LIMITS.MAX_STYLE_TABLE) {
      return 0;
    }
    const idx = styleTable.length;
    styleTable.push(css);
    styleIndexByCss.set(css, idx);
    estimatedBytes += css.length + 8;
    return idx;
  };

  // 인덱스 0은 빈 스타일 슬롯으로 예약해 styleTable 초과 시 안전 폴백으로 사용한다.
  internStyle('');

  const cloneOwnBox = (
    element: Element,
    rootElement: Element,
    depth: number,
    budget: { remainingNodes: number },
    maskDescendants: boolean,
  ): SanitizedCloneNode | null => {
    if (depth > MAX_INLINE_CLONE_DEPTH || budget.remainingNodes <= 0) {
      return null;
    }
    const tag = element.tagName.toLowerCase();
    if (FORBIDDEN_CLONE_TAGS.has(tag)) {
      return null;
    }

    budget.remainingNodes -= 1;
    const computed = readComputedStyle(element);
    const styleIdx = internStyle(serializeStyleDiff(computed));
    const attrs = collectSafeAttrs(element, tag);
    const maskSelf =
      maskDescendants ||
      isElementContentEditable(element) ||
      tag === 'textarea' ||
      tag === 'select';

    let children: SanitizedCloneNode[] | undefined;
    if (tag === 'select') {
      if (budget.remainingNodes > 0) {
        budget.remainingNodes -= 1;
        children = [{ kind: 'text', text: MASKED_TEXT }];
      }
    } else if (depth < MAX_INLINE_CLONE_DEPTH) {
      const collected: SanitizedCloneNode[] = [];
      for (let i = 0; i < element.childNodes.length; i += 1) {
        if (budget.remainingNodes <= 0) {
          break;
        }
        const child = element.childNodes[i];
        if (child === undefined) {
          continue;
        }
        if (child.nodeType === 3) {
          const rawText = child.textContent ?? '';
          if (rawText.trim().length === 0) {
            continue;
          }
          budget.remainingNodes -= 1;
          const text = maskSelf ? MASKED_TEXT : rawText.slice(0, CLONE_LIMITS.MAX_TEXT_LEN);
          collected.push({ kind: 'text', text });
          continue;
        }
        if (child.nodeType === 1) {
          const childEl = child as Element;
          // D-12: 다른 3D 층에 속한 자식 요소는 절대 재귀 복제하지 않는다.
          if (childEl !== rootElement && layerElementSet.has(childEl)) {
            continue;
          }
          const clonedChild = cloneOwnBox(childEl, rootElement, depth + 1, budget, maskSelf);
          if (clonedChild !== null) {
            collected.push(clonedChild);
          }
        }
      }
      if (collected.length > 0) {
        children = collected;
      }
    }

    return {
      kind: 'element',
      tag,
      styleIdx,
      ...(attrs === undefined ? {} : { attrs }),
      ...(children === undefined ? {} : { children }),
    };
  };

  const planes: Layer3DPlaneClonePayload[] = [];
  let budgetExceeded = false;

  for (const target of cappedTargets) {
    const width = Math.max(0, Number.isFinite(target.rect.width) ? target.rect.width : 0);
    const height = Math.max(0, Number.isFinite(target.rect.height) ? target.rect.height : 0);

    if (target.isOffscreen === true) {
      planes.push({ nodeId: target.nodeId, width, height, skippedReason: 'offscreen' });
      estimatedBytes += 80 + target.nodeId.length;
      continue;
    }

    if (target.collapsed === true) {
      planes.push({ nodeId: target.nodeId, width, height, skippedReason: 'collapsed' });
      estimatedBytes += 80 + target.nodeId.length;
      continue;
    }

    if (budgetExceeded || now() - start >= maxTimeMs || estimatedBytes >= maxBytes) {
      budgetExceeded = true;
      planes.push({ nodeId: target.nodeId, width, height, skippedReason: 'budget-exceeded' });
      continue;
    }

    if (target.element === null) {
      planes.push({ nodeId: target.nodeId, width, height, skippedReason: 'transparent-wrapper' });
      continue;
    }

    const rootTag = target.element.tagName.toLowerCase();
    const rootComputed = readComputedStyle(target.element);
    const root = cloneOwnBox(
      target.element,
      target.element,
      0,
      { remainingNodes: CLONE_LIMITS.MAX_PLANE_NODES },
      false,
    );

    if (root === null) {
      planes.push({ nodeId: target.nodeId, width, height, skippedReason: 'transparent-wrapper' });
      continue;
    }

    const hasChildren =
      root.kind === 'element' && root.children !== undefined && root.children.length > 0;
    const isVisualBox =
      hasVisualBoxStyle(rootComputed) || VISUAL_MEDIA_OR_FORM_TAGS.has(rootTag) || hasChildren;

    if (!isVisualBox) {
      planes.push({ nodeId: target.nodeId, width, height, skippedReason: 'transparent-wrapper' });
      estimatedBytes += 80 + target.nodeId.length;
      continue;
    }

    const nodeBytes = 80 + target.nodeId.length + estimateNodeBytes(root);
    if (estimatedBytes + nodeBytes > maxBytes) {
      budgetExceeded = true;
      planes.push({ nodeId: target.nodeId, width, height, skippedReason: 'budget-exceeded' });
      continue;
    }

    estimatedBytes += nodeBytes;
    planes.push({ nodeId: target.nodeId, width, height, root });
  }

  const draft: Layer3DCloneBundle = {
    schemaVersion: 1,
    targetOrigin: deps.targetOrigin,
    styleTable,
    planes,
    byteLength: 0,
    captureMs: Math.max(0, Math.round(now() - start)),
  };
  const byteLength = utf8ByteLength(JSON.stringify(draft));
  return { ...draft, byteLength };
};
