import { sanitizeStyleRequest } from '@csspicker/shared';
import type { NodePropsEntry, NodePropsEntryKind } from '../messages/types';
import { MASKED_TEXT } from './dom-sanitizer';

// INT-20261210-003123 §6.2 — 선택 노드 1건 props/computed style 직렬화 정책.
// 순수 모듈: DOM·chrome API·MAIN world import 금지(확장 페이지 번들에서도 안전해야 한다).
// 어떤 입력에도 throw 하지 않고 축약 문자열로 대체한다.

export const PROPS_MAX_ENTRIES = 64 as const;
export const PROPS_NAME_MAX = 128 as const;
export const PROPS_VALUE_PREVIEW_MAX = 512 as const;
export const PROPS_SERIALIZE_MAX_BYTES = 65_536 as const;
export const COMPUTED_STYLE_MAX_PROPS = 64 as const;
/** dom-sanitizer MASKED_TEXT 를 단일 소스로 재노출한다(마스킹 표기 정의 1곳). */
export { MASKED_TEXT as NODE_PROPS_MASKED_TEXT };

const MASKED_NAME_RE = /password|token|secret|auth|cookie|key/i;
const MASKED_EXACT_NAMES = new Set<string>(['value', 'placeholder']);

/** 민감 키 판정 — `password`/`token`/`secret`/`auth`/`cookie`/`key` 계열 + `value`·`placeholder`. */
export const isMaskedPropName = (name: string): boolean =>
  MASKED_NAME_RE.test(name) || MASKED_EXACT_NAMES.has(name.toLowerCase());

export type NodePropsPreview = {
  readonly kind: NodePropsEntryKind;
  readonly preview: string;
  readonly truncated: boolean;
};

const UNSERIALIZABLE: NodePropsPreview = {
  kind: 'object',
  preview: '[Unserializable]',
  truncated: false,
};

/** 1-depth 요약 안의 원시값 라벨 상한(전체 미리보기 상한과 별개로 짧게 유지한다). */
const NESTED_VALUE_MAX = 60;
const ARRAY_SUMMARY_ITEMS = 3;
const OBJECT_SUMMARY_KEYS = 3;
const EMPTY_SEEN: ReadonlySet<object> = new Set<object>();

const isObjectLike = (value: unknown): value is object =>
  typeof value === 'object' && value !== null;

/** DOM 요소(Element) 판정 — nodeType 1 + tagName 문자열. */
const elementTagOf = (value: object): string | null => {
  const nodeType = (value as { nodeType?: unknown }).nodeType;
  const tagName = (value as { tagName?: unknown }).tagName;
  return nodeType === 1 && typeof tagName === 'string' ? tagName.toLowerCase() : null;
};

const isElementLike = (value: unknown): value is object =>
  isObjectLike(value) && elementTagOf(value) !== null;

const truncateText = (
  text: string,
  max: number,
): { readonly text: string; readonly truncated: boolean } =>
  text.length > max ? { text: text.slice(0, max), truncated: true } : { text, truncated: false };

/**
 * 확정 상한으로 먼저 절단한 뒤 공유 정제(sanitizeStyleRequest)를 적용한다.
 * 정제는 문자 제거만 수행하므로 이 순서면 최종 길이가 확정 상한을 넘지 않는다(NFR-03).
 */
const limitedPreviewText = (
  text: string,
  max: number,
): { readonly text: string; readonly truncated: boolean } => {
  const limited = truncateText(text, max);
  return { text: sanitizeStyleRequest(limited.text), truncated: limited.truncated };
};

const functionLabelOf = (value: CallableFunction): string => {
  const raw = (value as { name?: unknown }).name;
  const name = typeof raw === 'string' ? raw : '';
  return name.length > 0 ? `ƒ ${name}` : 'ƒ';
};

/** 스칼라 값 라벨. getter·Proxy 예외는 호출부에서 `[Unserializable]` 로 대체한다. */
const scalarLabelOf = (value: unknown): string => {
  if (value === null) {
    return 'null';
  }
  switch (typeof value) {
    case 'string':
      return limitedPreviewText(value, NESTED_VALUE_MAX).text;
    case 'number':
    case 'boolean':
      return String(value);
    case 'undefined':
      return 'undefined';
    case 'bigint':
      return `${String(value)}n`;
    case 'function':
      return functionLabelOf(value);
    case 'symbol':
      return String(value);
    default:
      return String(value);
  }
};

const nestedLabelOf = (value: unknown, root: object, seen: ReadonlySet<object>): string => {
  try {
    if (isObjectLike(value)) {
      if (value === root || seen.has(value)) {
        return '[Circular]';
      }
      const tag = elementTagOf(value);
      if (tag !== null) {
        return `<${tag}>`;
      }
      if (Array.isArray(value)) {
        return `[${value.length}]`;
      }
      return '{…}';
    }
    return scalarLabelOf(value);
  } catch {
    return '[Unserializable]';
  }
};

const kindOf = (value: unknown): NodePropsEntryKind => {
  if (value === null) {
    return 'null';
  }
  switch (typeof value) {
    case 'string':
      return 'string';
    case 'number':
    case 'bigint':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'undefined':
      return 'undefined';
    case 'function':
      return 'function';
    case 'symbol':
      return 'symbol';
    default:
      break;
  }
  if (isElementLike(value)) {
    return 'element';
  }
  return Array.isArray(value) ? 'array' : 'object';
};

const previewOfArray = (value: readonly unknown[], raw: object): NodePropsPreview => {
  const head = value
    .slice(0, ARRAY_SUMMARY_ITEMS)
    .map((item) => nestedLabelOf(item, raw, EMPTY_SEEN))
    .join(', ');
  const text = `[${value.length}]${head.length > 0 ? ` ${head}` : ''}`;
  const limited = limitedPreviewText(text, PROPS_VALUE_PREVIEW_MAX);
  return {
    kind: 'array',
    preview: limited.text,
    truncated: limited.truncated || value.length > ARRAY_SUMMARY_ITEMS,
  };
};

const previewOfObject = (value: object): NodePropsPreview => {
  const keys = Object.keys(value);
  const head = keys.slice(0, OBJECT_SUMMARY_KEYS).map((key) => {
    try {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      const child =
        descriptor !== undefined && 'value' in descriptor ? descriptor.value : undefined;
      // getter 를 호출하지 않고 직접 자기 참조만 표시한다.
      if (isObjectLike(child) && child === value) {
        return `${key}: [Circular]`;
      }
    } catch {
      // 키 라벨만 남긴다.
    }
    return key;
  });
  const text = `{${head.join(', ')}}`;
  const limited = limitedPreviewText(text, PROPS_VALUE_PREVIEW_MAX);
  return {
    kind: 'object',
    preview: limited.text,
    truncated: limited.truncated || keys.length > OBJECT_SUMMARY_KEYS,
  };
};

/** 값 1건 미리보기. 절대 throw 하지 않는다(함수·DOM·심볼·순환 참조 포함). */
export const previewOf = (value: unknown): NodePropsPreview => {
  try {
    const kind = kindOf(value);
    switch (kind) {
      case 'string': {
        const limited = limitedPreviewText(value as string, PROPS_VALUE_PREVIEW_MAX);
        return { kind, preview: limited.text, truncated: limited.truncated };
      }
      case 'function': {
        const limited = limitedPreviewText(
          functionLabelOf(value as CallableFunction),
          PROPS_VALUE_PREVIEW_MAX,
        );
        return { kind, preview: limited.text, truncated: limited.truncated };
      }
      case 'symbol':
        return { kind, preview: sanitizeStyleRequest(String(value)), truncated: false };
      case 'element':
        return {
          kind,
          preview: `<${elementTagOf(value as object) ?? 'element'}>`,
          truncated: false,
        };
      case 'array':
        return previewOfArray(value as readonly unknown[], value as object);
      case 'object':
        return previewOfObject(value as object);
      default:
        return { kind, preview: scalarLabelOf(value), truncated: false };
    }
  } catch {
    return UNSERIALIZABLE;
  }
};

const sortedKeysOf = (value: Readonly<Record<string, unknown>>): readonly string[] => {
  try {
    return Object.keys(value).sort();
  } catch {
    return [];
  }
};

/** 직렬화 가능 props 항목 — 키 정렬·상한·마스킹 적용. */
export const serializeProps = (
  props: Readonly<Record<string, unknown>>,
): { readonly entries: readonly NodePropsEntry[]; readonly truncated: boolean } => {
  const keys = sortedKeysOf(props);
  const limited = keys.slice(0, PROPS_MAX_ENTRIES);
  let truncated = keys.length > PROPS_MAX_ENTRIES;
  const entries: NodePropsEntry[] = [];
  for (const key of limited) {
    const limitedName = limitedPreviewText(key, PROPS_NAME_MAX);
    const name = limitedName.text;
    if (limitedName.truncated) {
      truncated = true;
    }
    if (isMaskedPropName(key)) {
      // 값은 읽지 않는다(민감 원문 노출·getter 예외 차단).
      entries.push({ name, kind: 'string', preview: MASKED_TEXT, truncated: false });
      continue;
    }
    let preview: NodePropsPreview;
    try {
      preview = previewOf(props[key]);
    } catch {
      preview = UNSERIALIZABLE;
    }
    truncated = truncated || preview.truncated;
    entries.push({
      name,
      kind: preview.kind,
      preview: preview.preview,
      truncated: preview.truncated,
    });
  }
  return { entries, truncated };
};

export type StyleItem = { readonly name: string; readonly value: string };

export type StyleGroup = { readonly group: string; readonly items: readonly StyleItem[] };

export const STYLE_GROUP_ORDER = [
  'layout',
  'box',
  'color',
  'typography',
  'border',
  'other',
] as const;

const LAYOUT_KEYS = [
  'display',
  'position',
  'top',
  'right',
  'bottom',
  'left',
  'inset',
  'width',
  'height',
  'min-width',
  'max-width',
  'min-height',
  'max-height',
  'flex',
  'gap',
  'row-gap',
  'column-gap',
  'grid',
  'justify-content',
  'justify-items',
  'justify-self',
  'align-content',
  'align-items',
  'align-self',
  'order',
  'z-index',
  'overflow',
  'box-sizing',
  'aspect-ratio',
  'transform',
  'transform-origin',
  'object-fit',
  'object-position',
] as const;

const COLOR_KEYS = ['color', 'background', 'opacity', 'fill', 'stroke'] as const;

const TYPOGRAPHY_KEYS = [
  'font',
  'line-height',
  'letter-spacing',
  'word-spacing',
  'text',
  'white-space',
  'writing-mode',
  'list-style',
] as const;

const BORDER_KEYS = ['border', 'border-radius', 'box-shadow', 'outline'] as const;

const matchesKey = (name: string, keys: readonly string[]): boolean =>
  keys.some((key) => name === key || name.startsWith(`${key}-`));

const BORDER_WIDTH_RE = /^border(-[a-z]+)*-width$/;

const styleGroupOf = (name: string): string => {
  if (name.startsWith('margin') || name.startsWith('padding') || BORDER_WIDTH_RE.test(name)) {
    return 'box';
  }
  if (matchesKey(name, LAYOUT_KEYS)) {
    return 'layout';
  }
  if (matchesKey(name, COLOR_KEYS)) {
    return 'color';
  }
  if (matchesKey(name, TYPOGRAPHY_KEYS)) {
    return 'typography';
  }
  if (matchesKey(name, BORDER_KEYS)) {
    return 'border';
  }
  return 'other';
};

const styleNamesOf = (style: Readonly<Record<string, string>>): readonly string[] => {
  try {
    return Object.keys(style).sort();
  } catch {
    return [];
  }
};

const styleValueOf = (
  style: Readonly<Record<string, string>>,
  name: string,
): { readonly value: string; readonly truncated: boolean } | null => {
  try {
    const value = style[name];
    if (typeof value !== 'string') {
      return null;
    }
    const limited = limitedPreviewText(value, PROPS_VALUE_PREVIEW_MAX);
    return { value: limited.text, truncated: limited.truncated };
  } catch {
    return null;
  }
};

/** computed style 을 레이아웃·박스·색상·타이포·보더·기타 그룹으로 나눈다(빈 그룹 제외). */
export const styleGroupsOf = (style: Readonly<Record<string, string>>): readonly StyleGroup[] => {
  const buckets = new Map<string, StyleItem[]>(
    STYLE_GROUP_ORDER.map((group) => [group, [] as StyleItem[]]),
  );
  for (const name of styleNamesOf(style).slice(0, COMPUTED_STYLE_MAX_PROPS)) {
    const resolved = styleValueOf(style, name);
    if (resolved === null) {
      continue;
    }
    buckets.get(styleGroupOf(name))?.push({ name, value: resolved.value });
  }
  const groups: StyleGroup[] = [];
  for (const group of STYLE_GROUP_ORDER) {
    const items = buckets.get(group) ?? [];
    if (items.length > 0) {
      groups.push({ group, items });
    }
  }
  return groups;
};

/** computed style 키 정렬·상한 적용 map. */
export const serializeStyle = (
  style: Readonly<Record<string, string>>,
): { readonly map: Readonly<Record<string, string>>; readonly truncated: boolean } => {
  const names = styleNamesOf(style);
  let truncated = names.length > COMPUTED_STYLE_MAX_PROPS;
  const map: Record<string, string> = {};
  for (const name of names.slice(0, COMPUTED_STYLE_MAX_PROPS)) {
    const resolved = styleValueOf(style, name);
    if (resolved === null) {
      continue;
    }
    map[name] = resolved.value;
    truncated = truncated || resolved.truncated;
  }
  return { map, truncated };
};

/** JSON 직렬화 UTF-8 바이트 길이. 직렬화 불가(순환·BigInt)면 Infinity. */
export const byteLengthOf = (value: unknown): number => {
  try {
    const json = JSON.stringify(value);
    if (typeof json !== 'string') {
      return Infinity;
    }
    return new TextEncoder().encode(json).length;
  } catch {
    return Infinity;
  }
};

/** diff 비교 대상(이전·다음 props/computed style). */
export type NodePropsComparison = {
  readonly props?: readonly NodePropsEntry[];
  readonly computedStyle?: Readonly<Record<string, string>>;
};

/** 변경 전 값만 담는 diff 결과. */
export type NodePropsDiff = {
  readonly props: Readonly<Record<string, string>>;
  readonly style: Readonly<Record<string, string>>;
};

const entryMapOf = (
  entries: readonly NodePropsEntry[] | undefined,
): ReadonlyMap<string, NodePropsEntry> => {
  const map = new Map<string, NodePropsEntry>();
  for (const entry of entries ?? []) {
    map.set(entry.name, entry);
  }
  return map;
};

/** preview/값이 바뀐 항목만 이전 값으로 수집한다(양쪽 모두 마스킹이면 제외). */
export const diffNodeProps = (
  prev: NodePropsComparison | null | undefined,
  next: NodePropsComparison | null | undefined,
): NodePropsDiff => {
  const beforeProps = entryMapOf(prev?.props);
  const afterProps = entryMapOf(next?.props);
  const props: Record<string, string> = {};
  for (const [name, before] of beforeProps) {
    const after = afterProps.get(name);
    if (after !== undefined && after.preview === before.preview) {
      continue;
    }
    if (before.preview === MASKED_TEXT && after?.preview === MASKED_TEXT) {
      continue;
    }
    props[name] = before.preview;
  }

  const beforeStyle = prev?.computedStyle ?? {};
  const afterStyle = next?.computedStyle ?? {};
  const style: Record<string, string> = {};
  for (const name of Object.keys(beforeStyle)) {
    if (afterStyle[name] !== beforeStyle[name]) {
      style[name] = beforeStyle[name] ?? '';
    }
  }
  return { props, style };
};
