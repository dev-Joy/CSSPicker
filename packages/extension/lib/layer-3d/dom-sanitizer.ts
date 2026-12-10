import {
  CLONE_FALLBACK_REASONS,
  CLONE_LIMITS,
  CLONE_SKIPPED_REASONS,
  type CloneFallbackReason,
  type CloneSkippedReason,
  type Layer3DCloneBundle,
  type Layer3DPlaneClonePayload,
  type SanitizedCloneNode,
} from './dom-clone-types';

// INT-20261206-005146 FR-03·NFR-02·D-10·D-12 — 비신뢰 MAIN world 복제 DOM 파서·allowlist 정제기.
// 단 하나의 예외도 던지지 않고, 동일 입력에 대해 멱등(idempotent)하게 동작한다.

/** 마스킹 표기 단일 정의 — node-props 등 다른 모듈은 이 상수를 import 한다. */
export const MASKED_TEXT = '••••';

const ALLOWED_HTML_TAGS = new Set<string>([
  'div',
  'span',
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'section',
  'article',
  'header',
  'footer',
  'nav',
  'main',
  'aside',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'a',
  'strong',
  'em',
  'b',
  'i',
  'u',
  'small',
  'code',
  'pre',
  'blockquote',
  'label',
  'button',
  'img',
  'input',
  'textarea',
  'select',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'figure',
  'figcaption',
  'hr',
  'br',
  'mark',
  'time',
  'kbd',
  'sub',
  'sup',
  'abbr',
  'cite',
  'q',
]);

const ALLOWED_SVG_TAGS = new Set<string>([
  'svg',
  'g',
  'path',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'defs',
  'lineargradient',
  'radialgradient',
  'stop',
  'clippath',
]);

const ALLOWED_GENERAL_ATTRS = new Set<string>([
  'role',
  'aria-label',
  'aria-hidden',
  'title',
  'alt',
  'disabled',
  'readonly',
  'checked',
]);

const ALLOWED_INPUT_TYPES = new Set<string>([
  'text',
  'password',
  'email',
  'number',
  'search',
  'tel',
  'url',
  'checkbox',
  'radio',
  'range',
  'date',
  'color',
]);

const ALLOWED_SVG_ATTRS = new Set<string>([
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

const SVG_ATTR_CANONICAL_NAME: Readonly<Record<string, string>> = {
  viewbox: 'viewBox',
};

const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i;
const CSS_CLOSE_STYLE_RE = /<\/\s*style/gi;
const CSS_BLOCK_COMMENT_RE = /\/\*[\s\S]*?\*\//g;
const CSS_COMMENT_MARKERS_RE = /<!--|-->/g;
const DANGEROUS_CSS_RE =
  /@import|@charset|@font-face|@namespace|url\s*\(|(?:-webkit-)?image-set\s*\(|cross-fade\s*\(|expression\s*\(|behavior\s*:|-moz-binding|javascript\s*:/i;
const CSS_PROP_NAME_RE = /^[a-z-]{1,64}$/i;
const SAFE_SVG_TRANSFORM_RE =
  /^(?:(?:translate|scale|rotate|skewX|skewY|matrix)\s*\([^()]*\)\s*)+$/i;

const hasControlChars = (value: string): boolean => {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
};

const stripControlChars = (value: string): string => {
  if (!hasControlChars(value)) {
    return value;
  }
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += value[i];
    }
  }
  return out;
};

const SKIPPED_REASON_SET = new Set<string>(CLONE_SKIPPED_REASONS);
const FALLBACK_REASON_SET = new Set<string>(CLONE_FALLBACK_REASONS);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isContentEditableAttr = (rawAttrs: Record<string, unknown>): boolean => {
  for (const [key, val] of Object.entries(rawAttrs)) {
    if (key.toLowerCase() !== 'contenteditable') {
      continue;
    }
    if (typeof val !== 'string') {
      continue;
    }
    const normalized = val.trim().toLowerCase();
    if (normalized === '' || normalized === 'true' || normalized === 'plaintext-only') {
      return true;
    }
  }
  return false;
};

const utf8ByteLength = (text: string): number => {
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

/** http:/https: 단일 유효 origin만 허용한다(와일드카드·경로·쿼리·해시·javascript:/data:/file: 거부). */
export const validateTargetOrigin = (raw: unknown): string | null => {
  if (typeof raw !== 'string') {
    return null;
  }
  if (raw.length === 0 || raw.length > CLONE_LIMITS.MAX_ATTR_LEN) {
    return null;
  }
  if (/[\s*?#]/.test(raw) || hasControlChars(raw)) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (parsed.origin === 'null' || parsed.origin !== raw) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
};

/** CSS 선언 문자열에서 위험 토큰(@import, url(, image-set(, cross-fade(, expression(, behavior:, -moz-binding, </style, 주석, 제어문자)을 제거한다. */
export const sanitizeCssDeclarations = (raw: string): string => {
  if (typeof raw !== 'string' || raw.length === 0) {
    return '';
  }
  const cleaned = stripControlChars(raw)
    .replace(CSS_BLOCK_COMMENT_RE, '')
    .replace(CSS_CLOSE_STYLE_RE, '')
    .replace(CSS_COMMENT_MARKERS_RE, '')
    .replaceAll('\\', '');

  const parts = cleaned.split(';');
  const safeDeclarations: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.length === 0) {
      continue;
    }
    if (trimmed.includes('/*')) {
      break;
    }
    if (trimmed.includes('*/')) {
      continue;
    }
    if (DANGEROUS_CSS_RE.test(trimmed)) {
      continue;
    }
    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) {
      continue;
    }
    const prop = trimmed.slice(0, colonIdx).trim();
    const val = trimmed.slice(colonIdx + 1).trim();
    if (!CSS_PROP_NAME_RE.test(prop) || val.length === 0) {
      continue;
    }
    if (val.includes('{') || val.includes('}') || val.includes('<') || val.includes('>')) {
      continue;
    }
    safeDeclarations.push(`${prop}:${val}`);
  }

  const joined = safeDeclarations.join(';');
  if (joined.length <= CLONE_LIMITS.MAX_STYLE_ENTRY_LEN) {
    return joined;
  }
  const truncated = joined.slice(0, CLONE_LIMITS.MAX_STYLE_ENTRY_LEN);
  const lastSemi = truncated.lastIndexOf(';');
  return lastSemi > 0 ? truncated.slice(0, lastSemi) : '';
};

/** data:image/(png|jpeg|jpg|gif|webp);base64 또는 targetOrigin 동일 origin http/https URL만 허용한다. */
export const sanitizeImageSrc = (raw: string, targetOrigin: string): string | null => {
  const validOrigin = validateTargetOrigin(targetOrigin);
  if (validOrigin === null || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > CLONE_LIMITS.MAX_ATTR_LEN ||
    hasControlChars(trimmed)
  ) {
    return null;
  }
  if (/^data:/i.test(trimmed)) {
    return SAFE_DATA_IMAGE_RE.test(trimmed) ? trimmed : null;
  }
  try {
    const resolved = new URL(trimmed, validOrigin);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    if (resolved.origin !== validOrigin) {
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
};

export type SanitizeCloneNodeOptions = {
  readonly targetOrigin: string;
  readonly styleTableLength: number;
};

type SanitizeWalkState = {
  remainingNodes: number;
  readonly targetOrigin: string;
  readonly styleTableLength: number;
};

const sanitizeElementAttrs = (
  tag: string,
  rawAttrs: Record<string, unknown> | undefined,
  targetOrigin: string,
): Readonly<Record<string, string>> | undefined => {
  const isSvg = ALLOWED_SVG_TAGS.has(tag);
  const out: Record<string, string> = {};
  let attrCount = 0;

  if (rawAttrs !== undefined) {
    for (const [rawKey, rawVal] of Object.entries(rawAttrs)) {
      if (attrCount >= CLONE_LIMITS.MAX_ATTRS_PER_NODE) {
        break;
      }
      if (typeof rawVal !== 'string') {
        continue;
      }
      const key = rawKey.trim().toLowerCase();
      if (
        key.length === 0 ||
        key.startsWith('on') ||
        key.startsWith('data-') ||
        key === 'style' ||
        key === 'srcset' ||
        key === 'srcdoc' ||
        key === 'action' ||
        key === 'formaction' ||
        key === 'href' ||
        key === 'xlink:href' ||
        key === 'contenteditable'
      ) {
        continue;
      }

      const cleanVal = stripControlChars(rawVal).slice(0, CLONE_LIMITS.MAX_ATTR_LEN);

      if (tag === 'img') {
        if (key === 'src') {
          const safeSrc = sanitizeImageSrc(cleanVal, targetOrigin);
          if (safeSrc !== null) {
            out.src = safeSrc;
            attrCount += 1;
          }
          continue;
        }
        if (key === 'width' || key === 'height') {
          if (/^\d{1,5}$/.test(cleanVal)) {
            out[key] = cleanVal;
            attrCount += 1;
          }
          continue;
        }
      }

      if (tag === 'input' || tag === 'textarea') {
        if (key === 'value' || key === 'placeholder') {
          out[key] = MASKED_TEXT;
          attrCount += 1;
          continue;
        }
        if (tag === 'input' && key === 'type') {
          const lowerType = cleanVal.toLowerCase();
          if (ALLOWED_INPUT_TYPES.has(lowerType)) {
            out.type = lowerType;
            attrCount += 1;
          }
          continue;
        }
      }

      if (isSvg && ALLOWED_SVG_ATTRS.has(key)) {
        if (key === 'transform' && !SAFE_SVG_TRANSFORM_RE.test(cleanVal)) {
          continue;
        }
        if (DANGEROUS_CSS_RE.test(cleanVal)) {
          continue;
        }
        const canonical = SVG_ATTR_CANONICAL_NAME[key] ?? key;
        out[canonical] = cleanVal;
        attrCount += 1;
        continue;
      }

      if (ALLOWED_GENERAL_ATTRS.has(key)) {
        out[key] = cleanVal;
        attrCount += 1;
      }
    }
  }

  if (tag === 'img') {
    out.referrerpolicy = 'no-referrer';
    out.crossorigin = 'anonymous';
  }

  return Object.keys(out).length > 0 ? out : undefined;
};

const walkSanitizeNode = (
  raw: unknown,
  state: SanitizeWalkState,
  depth: number,
  maskText: boolean,
): SanitizedCloneNode | null => {
  if (depth > CLONE_LIMITS.MAX_PLANE_DEPTH || state.remainingNodes <= 0 || !isRecord(raw)) {
    return null;
  }

  if (raw.kind === 'text') {
    if (typeof raw.text !== 'string') {
      return null;
    }
    state.remainingNodes -= 1;
    const cleaned = stripControlChars(raw.text).slice(0, CLONE_LIMITS.MAX_TEXT_LEN);
    const text = maskText && cleaned.trim().length > 0 ? MASKED_TEXT : cleaned;
    return { kind: 'text', text };
  }

  if (raw.kind !== 'element') {
    return null;
  }
  if (typeof raw.tag !== 'string') {
    return null;
  }
  const tag = raw.tag.trim().toLowerCase();
  if (!ALLOWED_HTML_TAGS.has(tag) && !ALLOWED_SVG_TAGS.has(tag)) {
    return null;
  }

  const styleIdx = raw.styleIdx;
  if (
    typeof styleIdx !== 'number' ||
    !Number.isInteger(styleIdx) ||
    styleIdx < 0 ||
    (state.styleTableLength > 0 ? styleIdx >= state.styleTableLength : styleIdx !== 0)
  ) {
    return null;
  }

  state.remainingNodes -= 1;

  const rawAttrs = isRecord(raw.attrs) ? raw.attrs : undefined;
  const contentEditable = rawAttrs !== undefined && isContentEditableAttr(rawAttrs);
  const childMaskText = maskText || contentEditable || tag === 'textarea' || tag === 'select';
  const attrs = sanitizeElementAttrs(tag, rawAttrs, state.targetOrigin);

  let children: SanitizedCloneNode[] | undefined;
  if (tag === 'select') {
    if (state.remainingNodes > 0) {
      state.remainingNodes -= 1;
      children = [{ kind: 'text', text: MASKED_TEXT }];
    }
  } else if (Array.isArray(raw.children) && depth < CLONE_LIMITS.MAX_PLANE_DEPTH) {
    const collected: SanitizedCloneNode[] = [];
    for (const child of raw.children) {
      if (state.remainingNodes <= 0) {
        break;
      }
      const sanitizedChild = walkSanitizeNode(child, state, depth + 1, childMaskText);
      if (sanitizedChild !== null) {
        collected.push(sanitizedChild);
      }
    }
    if (collected.length > 0) {
      children = collected;
    }
  }

  const node: SanitizedCloneNode = {
    kind: 'element',
    tag,
    styleIdx,
    ...(attrs === undefined ? {} : { attrs }),
    ...(children === undefined ? {} : { children }),
  };
  return node;
};

/** 단일 복제 노드를 allowlist 태그·속성·깊이·노드 수·민감정보 마스킹 규칙으로 정제한다. */
export const sanitizeCloneNode = (
  raw: unknown,
  options: SanitizeCloneNodeOptions,
): SanitizedCloneNode | null => {
  const validOrigin = validateTargetOrigin(options.targetOrigin);
  if (validOrigin === null) {
    return null;
  }
  const safeStyleTableLength =
    Number.isInteger(options.styleTableLength) && options.styleTableLength >= 0
      ? Math.min(options.styleTableLength, CLONE_LIMITS.MAX_STYLE_TABLE)
      : 0;
  return walkSanitizeNode(
    raw,
    {
      remainingNodes: CLONE_LIMITS.MAX_PLANE_NODES,
      targetOrigin: validOrigin,
      styleTableLength: safeStyleTableLength,
    },
    0,
    false,
  );
};

const safeNonNegativeNumber = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;

/** 비신뢰 MAIN world 복제 번들을 상한·origin·allowlist 규칙으로 검증·정제한다(예외 0건, 멱등). */
export const parseAndSanitizeCloneBundle = (
  raw: unknown,
  expectedOrigin?: string,
): Layer3DCloneBundle | null => {
  if (!isRecord(raw) || raw.schemaVersion !== 1) {
    return null;
  }

  const targetOrigin = validateTargetOrigin(raw.targetOrigin);
  if (targetOrigin === null) {
    return null;
  }

  if (expectedOrigin !== undefined) {
    const validExpected = validateTargetOrigin(expectedOrigin);
    if (validExpected === null || validExpected !== targetOrigin) {
      return null;
    }
  }

  if (!Array.isArray(raw.styleTable) || !Array.isArray(raw.planes)) {
    return null;
  }

  const styleTable: string[] = [];
  const styleLimit = Math.min(raw.styleTable.length, CLONE_LIMITS.MAX_STYLE_TABLE);
  for (let i = 0; i < styleLimit; i += 1) {
    const entry = raw.styleTable[i];
    styleTable.push(typeof entry === 'string' ? sanitizeCssDeclarations(entry) : '');
  }

  const planes: Layer3DPlaneClonePayload[] = [];
  const planeLimit = Math.min(raw.planes.length, CLONE_LIMITS.MAX_PLANES);
  for (let i = 0; i < planeLimit; i += 1) {
    const item = raw.planes[i];
    if (!isRecord(item) || typeof item.nodeId !== 'string' || item.nodeId.length === 0) {
      continue;
    }
    const nodeId = stripControlChars(item.nodeId).slice(0, 256);
    if (nodeId.length === 0) {
      continue;
    }
    const width = safeNonNegativeNumber(item.width);
    const height = safeNonNegativeNumber(item.height);
    const skippedReason =
      typeof item.skippedReason === 'string' && SKIPPED_REASON_SET.has(item.skippedReason)
        ? (item.skippedReason as CloneSkippedReason)
        : undefined;
    const root =
      skippedReason === undefined && item.root !== undefined
        ? (sanitizeCloneNode(item.root, {
            targetOrigin,
            styleTableLength: styleTable.length,
          }) ?? undefined)
        : undefined;

    planes.push({
      nodeId,
      width,
      height,
      ...(skippedReason === undefined ? {} : { skippedReason }),
      ...(root === undefined ? {} : { root }),
    });
  }

  const fallbackReason =
    typeof raw.fallbackReason === 'string' && FALLBACK_REASON_SET.has(raw.fallbackReason)
      ? (raw.fallbackReason as CloneFallbackReason)
      : undefined;
  const captureMs = Math.round(safeNonNegativeNumber(raw.captureMs));

  const buildBundle = (
    currentStyleTable: readonly string[],
    currentPlanes: readonly Layer3DPlaneClonePayload[],
    currentFallback?: CloneFallbackReason,
  ): Layer3DCloneBundle => {
    const draft: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin,
      styleTable: currentStyleTable,
      planes: currentPlanes,
      byteLength: 0,
      captureMs,
      ...(currentFallback === undefined ? {} : { fallbackReason: currentFallback }),
    };
    const byteLength = utf8ByteLength(JSON.stringify(draft));
    return { ...draft, byteLength };
  };

  let bundle = buildBundle(styleTable, planes, fallbackReason);
  if (bundle.byteLength <= CLONE_LIMITS.MAX_BUNDLE_BYTES) {
    return bundle;
  }

  // 2MB 상한 초과 시 뒤쪽 평면부터 경량 박스(budget-exceeded)로 강등한다.
  const demotedPlanes = [...planes];
  for (let i = demotedPlanes.length - 1; i >= 0; i -= 1) {
    const plane = demotedPlanes[i];
    if (plane === undefined || plane.root === undefined) {
      continue;
    }
    demotedPlanes[i] = {
      nodeId: plane.nodeId,
      width: plane.width,
      height: plane.height,
      skippedReason: 'budget-exceeded',
    };
    bundle = buildBundle(styleTable, demotedPlanes, fallbackReason);
    if (bundle.byteLength <= CLONE_LIMITS.MAX_BUNDLE_BYTES) {
      return bundle;
    }
  }

  return buildBundle([], [], 'budget-exceeded');
};
