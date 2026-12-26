import type { JsonValue } from './types.js';

type JsonScalarNode = {
  readonly kind: 'scalar';
  readonly start: number;
  readonly end: number;
  readonly value: JsonValue;
};

type JsonArrayNode = {
  readonly kind: 'array';
  readonly start: number;
  readonly end: number;
  readonly items: readonly JsonNode[];
};

export type JsonProperty = {
  readonly key: string;
  readonly keyStart: number;
  readonly value: JsonNode;
};

export type JsonObjectNode = {
  readonly kind: 'object';
  readonly start: number;
  readonly end: number;
  readonly properties: readonly JsonProperty[];
};

export type JsonNode = JsonScalarNode | JsonArrayNode | JsonObjectNode;

const skipJsonTrivia = (source: string, start: number): number => {
  let i = start;
  while (i < source.length) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      i += 2;
      while (i < source.length && source[i] !== '\n') {
        i += 1;
      }
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      if (end === -1) {
        throw new Error('unterminated block comment');
      }
      i = end + 2;
      continue;
    }
    break;
  }
  return i;
};

const parseJsonStringToken = (
  source: string,
  start: number,
): { readonly value: string; readonly end: number } => {
  if (source[start] !== '"') {
    throw new Error('expected string');
  }
  let i = start + 1;
  while (i < source.length) {
    const ch = source[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '"') {
      const raw = source.slice(start, i + 1);
      let value: string;
      try {
        value = JSON.parse(raw) as string;
      } catch {
        throw new Error('invalid string literal');
      }
      return { value, end: i + 1 };
    }
    if (ch === '\n' || ch === '\r') {
      throw new Error('unterminated string');
    }
    i += 1;
  }
  throw new Error('unterminated string');
};

const JSON_NUMBER_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/;

const parseJsonNode = (source: string, start: number): JsonNode => {
  const pos = skipJsonTrivia(source, start);
  if (pos >= source.length) {
    throw new Error('unexpected end of JSON');
  }
  const ch = source[pos];
  if (ch === '{') {
    return parseJsonObject(source, pos);
  }
  if (ch === '[') {
    return parseJsonArray(source, pos);
  }
  if (ch === '"') {
    const token = parseJsonStringToken(source, pos);
    return { kind: 'scalar', start: pos, end: token.end, value: token.value };
  }
  if (source.startsWith('true', pos)) {
    return { kind: 'scalar', start: pos, end: pos + 4, value: true };
  }
  if (source.startsWith('false', pos)) {
    return { kind: 'scalar', start: pos, end: pos + 5, value: false };
  }
  if (source.startsWith('null', pos)) {
    return { kind: 'scalar', start: pos, end: pos + 4, value: null };
  }
  const match = JSON_NUMBER_RE.exec(source.slice(pos));
  if (match !== null) {
    const end = pos + match[0].length;
    const next = source[end] ?? '';
    if (/[A-Za-z0-9_.]/.test(next)) {
      throw new Error('invalid number');
    }
    return { kind: 'scalar', start: pos, end, value: Number(match[0]) };
  }
  throw new Error(`unexpected character: ${ch ?? ''}`);
};

const parseJsonObject = (source: string, start: number): JsonObjectNode => {
  const properties: JsonProperty[] = [];
  let i = skipJsonTrivia(source, start + 1);
  if (source[i] === '}') {
    return { kind: 'object', start, end: i + 1, properties };
  }
  for (;;) {
    if (source[i] !== '"') {
      throw new Error('expected object key');
    }
    const keyStart = i;
    const keyToken = parseJsonStringToken(source, i);
    i = skipJsonTrivia(source, keyToken.end);
    if (source[i] !== ':') {
      throw new Error('expected ":" after object key');
    }
    const value = parseJsonNode(source, i + 1);
    properties.push({ key: keyToken.value, keyStart, value });
    i = skipJsonTrivia(source, value.end);
    const next = source[i];
    if (next === ',') {
      i = skipJsonTrivia(source, i + 1);
      if (source[i] === '}') {
        return { kind: 'object', start, end: i + 1, properties };
      }
      continue;
    }
    if (next === '}') {
      return { kind: 'object', start, end: i + 1, properties };
    }
    throw new Error('expected "," or "}" in object');
  }
};

const parseJsonArray = (source: string, start: number): JsonArrayNode => {
  const items: JsonNode[] = [];
  let i = skipJsonTrivia(source, start + 1);
  if (source[i] === ']') {
    return { kind: 'array', start, end: i + 1, items };
  }
  for (;;) {
    const item = parseJsonNode(source, i);
    items.push(item);
    i = skipJsonTrivia(source, item.end);
    const next = source[i];
    if (next === ',') {
      i = skipJsonTrivia(source, i + 1);
      if (source[i] === ']') {
        return { kind: 'array', start, end: i + 1, items };
      }
      continue;
    }
    if (next === ']') {
      return { kind: 'array', start, end: i + 1, items };
    }
    throw new Error('expected "," or "]" in array');
  }
};

export const parseJsonDocument = (source: string): JsonNode => {
  const root = parseJsonNode(source, 0);
  const end = skipJsonTrivia(source, root.end);
  if (end < source.length) {
    throw new Error('unexpected trailing content in JSON');
  }
  return root;
};

export const nodeToValue = (node: JsonNode): JsonValue => {
  if (node.kind === 'scalar') {
    return node.value;
  }
  if (node.kind === 'array') {
    return node.items.map(nodeToValue);
  }
  const object: Record<string, JsonValue> = {};
  for (const property of node.properties) {
    object[property.key] = nodeToValue(property.value);
  }
  return object;
};
