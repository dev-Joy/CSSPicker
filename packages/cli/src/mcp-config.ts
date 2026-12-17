export type JsonValue =
  | null
  | boolean
  | number
  | string
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type EditResult =
  | { readonly ok: true; readonly changed: boolean; readonly source: string }
  | { readonly ok: false; readonly error: string };

export type TomlMcpServer = {
  readonly command: string;
  readonly args: readonly string[];
};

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

type JsonProperty = {
  readonly key: string;
  readonly keyStart: number;
  readonly value: JsonNode;
};

type JsonObjectNode = {
  readonly kind: 'object';
  readonly start: number;
  readonly end: number;
  readonly properties: readonly JsonProperty[];
};

type JsonNode = JsonScalarNode | JsonArrayNode | JsonObjectNode;

type JsonEdit = {
  readonly start: number;
  readonly end: number;
  readonly text: string;
};

type JsonEditOptions = {
  readonly indent?: string;
  readonly eol?: string;
};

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

const parseJsonDocument = (source: string): JsonNode => {
  const root = parseJsonNode(source, 0);
  const end = skipJsonTrivia(source, root.end);
  if (end < source.length) {
    throw new Error('unexpected trailing content in JSON');
  }
  return root;
};

const nodeToValue = (node: JsonNode): JsonValue => {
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

const jsonValuesEqual = (left: JsonValue, right: JsonValue): boolean => {
  if (left === right) {
    return true;
  }
  if (typeof left !== typeof right) {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) {
      return false;
    }
    const leftItems = left as readonly JsonValue[];
    const rightItems = right as readonly JsonValue[];
    if (leftItems.length !== rightItems.length) {
      return false;
    }
    return leftItems.every((item, index) => jsonValuesEqual(item, rightItems[index] as JsonValue));
  }
  if (left !== null && right !== null && typeof left === 'object' && typeof right === 'object') {
    const leftObject = left as Record<string, JsonValue>;
    const rightObject = right as Record<string, JsonValue>;
    const leftKeys = Object.keys(leftObject);
    const rightKeys = Object.keys(rightObject);
    if (leftKeys.length !== rightKeys.length) {
      return false;
    }
    return leftKeys.every(
      (key) =>
        Object.prototype.hasOwnProperty.call(rightObject, key) &&
        jsonValuesEqual(leftObject[key] as JsonValue, rightObject[key] as JsonValue),
    );
  }
  return false;
};

const detectJsonEol = (source: string, options?: JsonEditOptions): string =>
  options?.eol ?? (source.includes('\r\n') ? '\r\n' : '\n');

const detectIndentUnit = (source: string): string => {
  let best: string | null = null;
  for (const line of source.split('\n')) {
    const match = /^([ \t]+)\S/.exec(line);
    if (match === null) {
      continue;
    }
    const indent = match[1] as string;
    if (best === null || indent.length < best.length) {
      best = indent;
    }
  }
  return best ?? '  ';
};

const resolveIndentUnit = (source: string, options?: JsonEditOptions): string =>
  options?.indent !== undefined && options.indent.length > 0
    ? options.indent
    : detectIndentUnit(source);

const lineStartOf = (source: string, index: number): number => {
  const newline = source.lastIndexOf('\n', index - 1);
  return newline + 1;
};

const leadingWhitespaceOfLine = (source: string, index: number): string => {
  const lineStart = lineStartOf(source, index);
  let i = lineStart;
  while (i < source.length && (source[i] === ' ' || source[i] === '\t')) {
    i += 1;
  }
  return source.slice(lineStart, i);
};

const serializeJsonValue = (
  value: JsonValue,
  baseIndent: string,
  indentUnit: string,
  eol: string,
): string => {
  const text = JSON.stringify(value, null, indentUnit);
  if (text === undefined) {
    return 'null';
  }
  const lines = text.split('\n');
  if (lines.length === 1) {
    return text;
  }
  return [lines[0] as string, ...lines.slice(1).map((line) => `${baseIndent}${line}`)].join(eol);
};

const findNextSignificant = (
  source: string,
  start: number,
  limit: number,
): { readonly index: number; readonly char: string } => {
  let i = start;
  while (i < limit) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      i += 2;
      while (i < limit && source[i] !== '\n') {
        i += 1;
      }
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 || end >= limit ? limit : end + 2;
      continue;
    }
    return { index: i, char: ch ?? '' };
  }
  return { index: limit, char: '' };
};

const findPreviousSignificant = (
  source: string,
  start: number,
  lowerBound: number,
): { readonly index: number; readonly char: string } => {
  let i = start - 1;
  while (i >= lowerBound) {
    const ch = source[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i -= 1;
      continue;
    }
    return { index: i, char: ch ?? '' };
  }
  return { index: -1, char: '' };
};

const applyJsonEdits = (source: string, edits: readonly JsonEdit[]): string => {
  const sorted = [...edits].sort((left, right) => right.start - left.start);
  let result = source;
  for (const edit of sorted) {
    result = `${result.slice(0, edit.start)}${edit.text}${result.slice(edit.end)}`;
  }
  return result;
};

const insertIntoJsonObject = (
  source: string,
  objectNode: JsonObjectNode,
  key: string,
  value: JsonValue,
  options?: JsonEditOptions,
): string => {
  const eol = detectJsonEol(source, options);
  const unit = resolveIndentUnit(source, options);
  const keyLiteral = JSON.stringify(key);
  const openEnd = objectNode.start + 1;
  const closeStart = objectNode.end - 1;
  const parentIndent = leadingWhitespaceOfLine(source, objectNode.start);
  const inner = source.slice(openEnd, closeStart);

  if (objectNode.properties.length === 0) {
    if (inner.includes('\n')) {
      const closeLineStart = lineStartOf(source, closeStart);
      const closePrefix = source.slice(closeLineStart, closeStart);
      const childIndent =
        closePrefix.trim() === '' ? `${closePrefix}${unit}` : `${parentIndent}${unit}`;
      const serialized = serializeJsonValue(value, childIndent, unit, eol);
      const member = `${childIndent}${keyLiteral}: ${serialized}${eol}`;
      if (closePrefix.trim() === '') {
        return `${source.slice(0, closeLineStart)}${member}${source.slice(closeLineStart)}`;
      }
      return `${source.slice(0, closeStart)}${member}${source.slice(closeStart)}`;
    }
    const childIndent = `${parentIndent}${unit}`;
    const serialized = serializeJsonValue(value, childIndent, unit, eol);
    if (serialized.includes('\n')) {
      return `${source.slice(0, objectNode.start)}{${eol}${childIndent}${keyLiteral}: ${serialized}${eol}${parentIndent}${source.slice(closeStart)}`;
    }
    return `${source.slice(0, objectNode.start)}{ ${keyLiteral}: ${serialized} }${source.slice(objectNode.end)}`;
  }

  const lastProperty = objectNode.properties[objectNode.properties.length - 1];
  if (lastProperty === undefined) {
    return source;
  }
  const nextAfterLast = findNextSignificant(source, lastProperty.value.end, closeStart);
  const hasTrailingComma = nextAfterLast.char === ',';
  const spansMultipleLines = inner.includes('\n');

  if (!spansMultipleLines) {
    const compact = serializeJsonValue(value, parentIndent, unit, eol);
    let insertAt = closeStart;
    while (
      insertAt > lastProperty.value.end &&
      (source[insertAt - 1] === ' ' || source[insertAt - 1] === '\t')
    ) {
      insertAt -= 1;
    }
    if (hasTrailingComma) {
      return `${source.slice(0, insertAt)} ${keyLiteral}: ${compact}${source.slice(insertAt)}`;
    }
    return `${source.slice(0, insertAt)}, ${keyLiteral}: ${compact}${source.slice(insertAt)}`;
  }

  const closeLineStart = lineStartOf(source, closeStart);
  const closePrefix = source.slice(closeLineStart, closeStart);
  const lastLineIndent = leadingWhitespaceOfLine(source, lastProperty.keyStart);
  const childIndent =
    lastLineIndent.length > closePrefix.length && lastLineIndent.startsWith(closePrefix)
      ? lastLineIndent
      : `${closePrefix}${unit}`;
  const serialized = serializeJsonValue(value, childIndent, unit, eol);
  const edits: JsonEdit[] = [];
  if (!hasTrailingComma) {
    edits.push({ start: lastProperty.value.end, end: lastProperty.value.end, text: ',' });
  }
  if (closePrefix.trim() === '') {
    const member = `${childIndent}${keyLiteral}: ${serialized}${eol}`;
    edits.push({ start: closeLineStart, end: closeLineStart, text: member });
  } else {
    const member = `${eol}${childIndent}${keyLiteral}: ${serialized}${eol}${closePrefix}`;
    edits.push({ start: closeStart, end: closeStart, text: member });
  }
  return applyJsonEdits(source, edits);
};

const parseJsonOrError = (
  source: string,
):
  | { readonly ok: true; readonly root: JsonNode }
  | { readonly ok: false; readonly error: string } => {
  try {
    return { ok: true, root: parseJsonDocument(source) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'invalid JSON' };
  }
};

export const upsertJsonPath = (
  source: string,
  path: readonly string[],
  value: JsonValue,
  options?: { readonly indent?: string; readonly eol?: string },
): EditResult => {
  if (path.length === 0) {
    return { ok: false, error: 'path must not be empty' };
  }
  if (source.trim().length === 0) {
    let nested: JsonValue = value;
    for (let i = path.length - 1; i >= 0; i -= 1) {
      const key = path[i] as string;
      nested = { [key]: nested };
    }
    const eol = options?.eol ?? '\n';
    const indent =
      options?.indent !== undefined && options.indent.length > 0 ? options.indent : '  ';
    const text = JSON.stringify(nested, null, indent);
    return { ok: true, changed: true, source: `${text.split('\n').join(eol)}${eol}` };
  }
  const parsed = parseJsonOrError(source);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  if (parsed.root.kind !== 'object') {
    return { ok: false, error: 'root value must be an object' };
  }
  let currentObject = parsed.root;
  for (let i = 0; i < path.length; i += 1) {
    const key = path[i] as string;
    const property = currentObject.properties.find((entry) => entry.key === key);
    const isLast = i === path.length - 1;
    if (isLast) {
      if (property === undefined) {
        return {
          ok: true,
          changed: true,
          source: insertIntoJsonObject(source, currentObject, key, value, options),
        };
      }
      if (jsonValuesEqual(nodeToValue(property.value), value)) {
        return { ok: true, changed: false, source };
      }
      const eol = detectJsonEol(source, options);
      const unit = resolveIndentUnit(source, options);
      const baseIndent = leadingWhitespaceOfLine(source, property.value.start);
      const replacement = serializeJsonValue(value, baseIndent, unit, eol);
      const nextSource = `${source.slice(0, property.value.start)}${replacement}${source.slice(property.value.end)}`;
      return { ok: true, changed: true, source: nextSource };
    }
    if (property === undefined) {
      let nested: JsonValue = value;
      for (let j = path.length - 1; j > i; j -= 1) {
        const nestedKey = path[j] as string;
        nested = { [nestedKey]: nested };
      }
      return {
        ok: true,
        changed: true,
        source: insertIntoJsonObject(source, currentObject, key, nested, options),
      };
    }
    if (property.value.kind !== 'object') {
      return { ok: false, error: `cannot edit non-object property: ${key}` };
    }
    currentObject = property.value;
  }
  return { ok: false, error: 'internal error' };
};

const removeJsonProperty = (
  source: string,
  objectNode: JsonObjectNode,
  property: JsonProperty,
): string => {
  const keyStart = property.keyStart;
  const valueEnd = property.value.end;
  const closeStart = objectNode.end - 1;
  const after = findNextSignificant(source, valueEnd, closeStart);
  const hasCommaAfter = after.char === ',';
  const before = findPreviousSignificant(source, keyStart, objectNode.start + 1);
  const hasCommaBefore = before.char === ',';
  const isOnlyProperty = objectNode.properties.length === 1;

  const lineStart = lineStartOf(source, keyStart);
  const prefix = source.slice(lineStart, keyStart);
  const lineIsolatedStart = prefix.trim() === '';
  let lineEnd = source.indexOf('\n', valueEnd);
  if (lineEnd === -1) {
    lineEnd = source.length;
  }
  const remainder = source.slice(valueEnd, lineEnd);
  const remainderClean = remainder
    .replace(/\/\/.*$/, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim();
  const isolatedEnd = remainderClean === ',' || remainderClean === '';

  if (lineIsolatedStart && isolatedEnd) {
    const removeEnd = lineEnd === source.length ? lineEnd : lineEnd + 1;
    const edits: JsonEdit[] = [{ start: lineStart, end: removeEnd, text: '' }];
    if (!hasCommaAfter && !isOnlyProperty && hasCommaBefore) {
      edits.push({ start: before.index, end: before.index + 1, text: '' });
    }
    return applyJsonEdits(source, edits);
  }

  let removeStart = keyStart;
  let removeEnd = valueEnd;
  if (hasCommaAfter) {
    removeEnd = after.index + 1;
    while (removeEnd < closeStart && (source[removeEnd] === ' ' || source[removeEnd] === '\t')) {
      removeEnd += 1;
    }
  } else if (!isOnlyProperty && hasCommaBefore) {
    removeStart = before.index;
  }
  return applyJsonEdits(source, [{ start: removeStart, end: removeEnd, text: '' }]);
};

export const removeJsonPath = (source: string, path: readonly string[]): EditResult => {
  if (path.length === 0) {
    return { ok: false, error: 'path must not be empty' };
  }
  if (source.trim().length === 0) {
    return { ok: true, changed: false, source };
  }
  const parsed = parseJsonOrError(source);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  if (parsed.root.kind !== 'object') {
    return { ok: true, changed: false, source };
  }
  let currentObject = parsed.root;
  for (let i = 0; i < path.length - 1; i += 1) {
    const key = path[i] as string;
    const property = currentObject.properties.find((entry) => entry.key === key);
    if (property === undefined || property.value.kind !== 'object') {
      return { ok: true, changed: false, source };
    }
    currentObject = property.value;
  }
  const lastKey = path[path.length - 1] as string;
  const target = currentObject.properties.find((entry) => entry.key === lastKey);
  if (target === undefined) {
    return { ok: true, changed: false, source };
  }
  return {
    ok: true,
    changed: true,
    source: removeJsonProperty(source, currentObject, target),
  };
};

export const hasJsonPath = (source: string, path: readonly string[]): boolean | 'parse-error' => {
  if (path.length === 0) {
    return false;
  }
  if (source.trim().length === 0) {
    return false;
  }
  const parsed = parseJsonOrError(source);
  if (!parsed.ok) {
    return 'parse-error';
  }
  let current: JsonNode = parsed.root;
  for (const key of path) {
    if (current.kind !== 'object') {
      return false;
    }
    const property = current.properties.find((entry) => entry.key === key);
    if (property === undefined) {
      return false;
    }
    current = property.value;
  }
  return true;
};

export const buildNewJsonConfig = (rootKey: string, server: JsonValue, schema?: string): string => {
  const root: Record<string, JsonValue> = {};
  if (schema !== undefined) {
    root['$schema'] = schema;
  }
  root[rootKey] = { csspicker: server };
  return `${JSON.stringify(root, null, 2)}\n`;
};

// ---- TOML -------------------------------------------------------------------------------

type TomlLine = {
  readonly content: string;
  readonly eol: string;
};

type TomlTableInfo = {
  readonly headerIndex: number;
  readonly endIndex: number;
};

type TomlValueState = {
  quote: null | '"' | "'" | '"""' | "'''";
  brackets: string[];
};

type TomlParseResult =
  | {
      readonly ok: true;
      readonly lines: readonly TomlLine[];
      readonly tables: ReadonlyMap<string, TomlTableInfo>;
    }
  | { readonly ok: false; readonly error: string };

const splitTomlLines = (source: string): TomlLine[] => {
  const lines: TomlLine[] = [];
  let start = 0;
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === '\n') {
      const hasCr = i > 0 && source[i - 1] === '\r';
      const contentEnd = hasCr ? i - 1 : i;
      lines.push({
        content: source.slice(start, contentEnd),
        eol: hasCr ? '\r\n' : '\n',
      });
      start = i + 1;
    }
  }
  if (start < source.length) {
    lines.push({ content: source.slice(start), eol: '' });
  }
  return lines;
};

const readTomlBasicString = (
  text: string,
  start: number,
): { readonly value: string; readonly end: number } | null => {
  if (text[start] !== '"') {
    return null;
  }
  let i = start + 1;
  let value = '';
  while (i < text.length) {
    const ch = text[i] as string;
    if (ch === '"') {
      return { value, end: i + 1 };
    }
    if (ch === '\\') {
      const next = text[i + 1];
      if (next === undefined) {
        return null;
      }
      switch (next) {
        case 'b':
          value += '\b';
          break;
        case 't':
          value += '\t';
          break;
        case 'n':
          value += '\n';
          break;
        case 'f':
          value += '\f';
          break;
        case 'r':
          value += '\r';
          break;
        case '"':
          value += '"';
          break;
        case '\\':
          value += '\\';
          break;
        case 'u': {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
            return null;
          }
          value += String.fromCharCode(parseInt(hex, 16));
          i += 4;
          break;
        }
        case 'U': {
          const hex = text.slice(i + 2, i + 10);
          if (!/^[0-9a-fA-F]{8}$/.test(hex)) {
            return null;
          }
          value += String.fromCodePoint(parseInt(hex, 16));
          i += 8;
          break;
        }
        default:
          return null;
      }
      i += 2;
      continue;
    }
    value += ch;
    i += 1;
  }
  return null;
};

const readTomlLiteralString = (
  text: string,
  start: number,
): { readonly value: string; readonly end: number } | null => {
  if (text[start] !== "'") {
    return null;
  }
  const end = text.indexOf("'", start + 1);
  if (end === -1) {
    return null;
  }
  return { value: text.slice(start + 1, end), end: end + 1 };
};

const formatTomlString = (value: string): string => {
  let out = '"';
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === '"') {
      out += '\\"';
    } else if (ch === '\\') {
      out += '\\\\';
    } else if (ch === '\n') {
      out += '\\n';
    } else if (ch === '\r') {
      out += '\\r';
    } else if (ch === '\t') {
      out += '\\t';
    } else if (ch === '\b') {
      out += '\\b';
    } else if (ch === '\f') {
      out += '\\f';
    } else if (code < 0x20 || code === 0x7f) {
      out += `\\u${code.toString(16).padStart(4, '0').toUpperCase()}`;
    } else {
      out += ch;
    }
  }
  return `${out}"`;
};

const parseTomlKey = (text: string): string | null => {
  const segments: string[] = [];
  let i = 0;
  const skipWs = (): void => {
    while (i < text.length && (text[i] === ' ' || text[i] === '\t')) {
      i += 1;
    }
  };
  for (;;) {
    skipWs();
    if (i >= text.length) {
      return null;
    }
    const ch = text[i];
    if (ch === '"') {
      const token = readTomlBasicString(text, i);
      if (token === null) {
        return null;
      }
      segments.push(token.value);
      i = token.end;
    } else if (ch === "'") {
      const token = readTomlLiteralString(text, i);
      if (token === null) {
        return null;
      }
      segments.push(token.value);
      i = token.end;
    } else {
      const start = i;
      while (i < text.length && /[A-Za-z0-9_-]/.test(text[i] as string)) {
        i += 1;
      }
      if (i === start) {
        return null;
      }
      segments.push(text.slice(start, i));
    }
    skipWs();
    if (i >= text.length) {
      break;
    }
    if (text[i] !== '.') {
      return null;
    }
    i += 1;
  }
  return segments.join('.');
};

const findTomlEquals = (line: string): number => {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i] as string;
    if (quote === '"') {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') {
        quote = null;
      }
      continue;
    }
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      }
      continue;
    }
    if (ch === '"') {
      quote = '"';
      continue;
    }
    if (ch === "'") {
      quote = "'";
      continue;
    }
    if (ch === '#') {
      return -1;
    }
    if (ch === '=') {
      return i;
    }
  }
  return -1;
};

const scanTomlValueText = (text: string, state: TomlValueState): string | null => {
  let i = 0;
  while (i < text.length) {
    if (state.quote === '"""' || state.quote === "'''") {
      const delim = state.quote;
      if (delim === '"""' && text[i] === '\\') {
        i += 2;
        continue;
      }
      if (text.startsWith(delim, i)) {
        state.quote = null;
        i += 3;
        continue;
      }
      i += 1;
      continue;
    }
    if (state.quote === '"') {
      const ch = text[i];
      if (ch === '\\') {
        if (i + 1 >= text.length) {
          return 'unterminated escape';
        }
        i += 2;
        continue;
      }
      if (ch === '"') {
        state.quote = null;
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }
    if (state.quote === "'") {
      if (text[i] === "'") {
        state.quote = null;
      }
      i += 1;
      continue;
    }
    const ch = text[i] as string;
    if (ch === '#') {
      break;
    }
    if (ch === '"') {
      if (text.startsWith('"""', i)) {
        state.quote = '"""';
        i += 3;
        continue;
      }
      state.quote = '"';
      i += 1;
      continue;
    }
    if (ch === "'") {
      if (text.startsWith("'''", i)) {
        state.quote = "'''";
        i += 3;
        continue;
      }
      state.quote = "'";
      i += 1;
      continue;
    }
    if (ch === '[') {
      state.brackets.push('[');
      i += 1;
      continue;
    }
    if (ch === '{') {
      return 'inline tables are not supported';
    }
    if (ch === ']' || ch === '}') {
      const expected = ch === ']' ? '[' : '{';
      if (state.brackets.pop() !== expected) {
        return `unexpected "${ch}"`;
      }
      i += 1;
      continue;
    }
    i += 1;
  }
  if (state.quote === '"' || state.quote === "'") {
    return 'unterminated string';
  }
  return null;
};

const parseTomlHeader = (
  content: string,
):
  | { readonly ok: true; readonly key: string | null }
  | { readonly ok: false; readonly error: string } => {
  const trimmed = content.trimStart();
  if (!trimmed.startsWith('[')) {
    return { ok: false, error: 'invalid table header' };
  }
  if (trimmed.startsWith('[[')) {
    return { ok: false, error: 'array tables are not supported' };
  }
  const openLen = 1;
  let quote: '"' | "'" | null = null;
  let i = openLen;
  let closeIndex = -1;
  while (i < trimmed.length) {
    const ch = trimmed[i] as string;
    if (quote === '"') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '"') {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      }
      i += 1;
      continue;
    }
    if (ch === '"') {
      quote = '"';
      i += 1;
      continue;
    }
    if (ch === "'") {
      quote = "'";
      i += 1;
      continue;
    }
    if (ch === '[') {
      return { ok: false, error: 'nested table header' };
    }
    if (ch === ']') {
      closeIndex = i;
      i += 1;
      break;
    }
    i += 1;
  }
  if (quote !== null) {
    return { ok: false, error: 'unterminated string in table header' };
  }
  if (closeIndex === -1) {
    return { ok: false, error: 'unterminated table header' };
  }
  const rest = trimmed.slice(i).trimStart();
  if (rest.length > 0 && !rest.startsWith('#')) {
    return { ok: false, error: 'unexpected content after table header' };
  }
  const rawKey = trimmed.slice(openLen, closeIndex).trim();
  if (rawKey.length === 0) {
    return { ok: false, error: 'empty table header' };
  }
  const key = parseTomlKey(rawKey);
  if (key === null) {
    return { ok: false, error: 'invalid table header key' };
  }
  if (key === 'mcp_servers') {
    return { ok: false, error: 'mcp_servers table is not supported' };
  }
  return { ok: true, key };
};

const hasTomlDottedKey = (rawKey: string): boolean => {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < rawKey.length; i += 1) {
    const ch = rawKey[i] as string;
    if (quote === '"') {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === '"') {
        quote = null;
      }
      continue;
    }
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      }
      continue;
    }
    if (ch === '"') {
      quote = '"';
      continue;
    }
    if (ch === "'") {
      quote = "'";
      continue;
    }
    if (ch === '.') {
      return true;
    }
  }
  return false;
};

const parseTomlDocument = (source: string): TomlParseResult => {
  const lines = splitTomlLines(source);
  const seenTables = new Set<string>();
  const seenKeys = new Set<string>();
  const headerIndices: Array<{ readonly key: string | null; readonly index: number }> = [];
  const state: TomlValueState = { quote: null, brackets: [] };
  let currentTable = '';

  for (let index = 0; index < lines.length; index += 1) {
    const content = lines[index]?.content ?? '';
    if (state.quote !== null || state.brackets.length > 0) {
      const error = scanTomlValueText(content, state);
      if (error !== null) {
        return { ok: false, error };
      }
      continue;
    }
    const trimmed = content.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }
    if (trimmed.startsWith('[')) {
      const header = parseTomlHeader(content);
      if (!header.ok) {
        return { ok: false, error: header.error };
      }
      headerIndices.push({ key: header.key, index });
      if (header.key !== null) {
        if (seenTables.has(header.key)) {
          return { ok: false, error: `duplicate table: ${header.key}` };
        }
        seenTables.add(header.key);
        currentTable = header.key;
      } else {
        currentTable = '';
      }
      continue;
    }
    const eq = findTomlEquals(content);
    if (eq === -1) {
      return { ok: false, error: 'invalid TOML line' };
    }
    const rawKey = content.slice(0, eq).trim();
    if (hasTomlDottedKey(rawKey)) {
      return { ok: false, error: 'dotted keys are not supported' };
    }
    const keyCanonical = parseTomlKey(rawKey);
    if (keyCanonical === null) {
      return { ok: false, error: 'invalid TOML key' };
    }
    if (currentTable === '' && keyCanonical === 'mcp_servers') {
      return { ok: false, error: 'mcp_servers key is not supported' };
    }
    const fullKey = `${currentTable}\u0000${keyCanonical}`;
    if (seenKeys.has(fullKey)) {
      return { ok: false, error: `duplicate key: ${keyCanonical}` };
    }
    seenKeys.add(fullKey);
    const rawValue = content.slice(eq + 1);
    const valueTrimmed = rawValue.trimStart();
    if (valueTrimmed.length === 0 || valueTrimmed.startsWith('#')) {
      return { ok: false, error: 'missing TOML value' };
    }
    const error = scanTomlValueText(rawValue, state);
    if (error !== null) {
      return { ok: false, error };
    }
  }

  if (state.quote !== null || state.brackets.length > 0) {
    return { ok: false, error: 'unterminated TOML value' };
  }

  const tables = new Map<string, TomlTableInfo>();
  for (let index = 0; index < headerIndices.length; index += 1) {
    const entry = headerIndices[index];
    if (entry === undefined || entry.key === null) {
      continue;
    }
    const nextHeader = headerIndices[index + 1];
    tables.set(entry.key, {
      headerIndex: entry.index,
      endIndex: nextHeader === undefined ? lines.length : nextHeader.index,
    });
  }
  return { ok: true, lines, tables };
};

const findTomlValueRange = (
  line: string,
  eqIndex: number,
): { readonly start: number; readonly end: number } | null => {
  let i = eqIndex + 1;
  while (i < line.length && (line[i] === ' ' || line[i] === '\t')) {
    i += 1;
  }
  const start = i;
  if (i >= line.length || line[i] === '#') {
    return null;
  }
  const ch = line[i];
  if (ch === '"' || ch === "'") {
    if (line.startsWith('"""', i) || line.startsWith("'''", i)) {
      return null;
    }
    const token = ch === '"' ? readTomlBasicString(line, i) : readTomlLiteralString(line, i);
    if (token === null) {
      return null;
    }
    return { start, end: token.end };
  }
  if (ch === '[') {
    let depth = 0;
    let j = i;
    while (j < line.length) {
      const current = line[j] as string;
      if (current === '"') {
        const token = readTomlBasicString(line, j);
        if (token === null) {
          return null;
        }
        j = token.end;
        continue;
      }
      if (current === "'") {
        const token = readTomlLiteralString(line, j);
        if (token === null) {
          return null;
        }
        j = token.end;
        continue;
      }
      if (current === '#') {
        return null;
      }
      if (current === '[') {
        depth += 1;
      } else if (current === ']') {
        depth -= 1;
        if (depth === 0) {
          return { start, end: j + 1 };
        }
      }
      j += 1;
    }
    return null;
  }
  let j = i;
  while (j < line.length && line[j] !== '#') {
    if (line[j] === ' ' || line[j] === '\t') {
      break;
    }
    j += 1;
  }
  while (j > start && (line[j - 1] === ' ' || line[j - 1] === '\t')) {
    j -= 1;
  }
  return { start, end: j };
};

const parseTomlStringToken = (token: string): string | null => {
  const trimmed = token.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    const parsed = readTomlBasicString(trimmed, 0);
    return parsed !== null && parsed.end === trimmed.length ? parsed.value : null;
  }
  if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
    const parsed = readTomlLiteralString(trimmed, 0);
    return parsed !== null && parsed.end === trimmed.length ? parsed.value : null;
  }
  return null;
};

const parseTomlStringArray = (raw: string): string[] | null => {
  const text = raw.trim();
  if (!text.startsWith('[') || !text.endsWith(']')) {
    return null;
  }
  const inner = text.slice(1, -1);
  const values: string[] = [];
  let i = 0;
  const skipWsComments = (): void => {
    for (;;) {
      while (
        i < inner.length &&
        (inner[i] === ' ' || inner[i] === '\t' || inner[i] === '\n' || inner[i] === '\r')
      ) {
        i += 1;
      }
      if (inner[i] === '#') {
        while (i < inner.length && inner[i] !== '\n') {
          i += 1;
        }
        continue;
      }
      break;
    }
  };
  skipWsComments();
  if (i >= inner.length) {
    return values;
  }
  for (;;) {
    skipWsComments();
    if (i >= inner.length) {
      return null;
    }
    const ch = inner[i];
    const token =
      ch === '"'
        ? readTomlBasicString(inner, i)
        : ch === "'"
          ? readTomlLiteralString(inner, i)
          : null;
    if (token === null) {
      return null;
    }
    values.push(token.value);
    i = token.end;
    skipWsComments();
    if (i >= inner.length) {
      break;
    }
    if (inner[i] !== ',') {
      return null;
    }
    i += 1;
    skipWsComments();
    if (i >= inner.length) {
      break;
    }
  }
  return values;
};

export const upsertTomlMcpServer = (
  source: string,
  name: string,
  server: TomlMcpServer,
): EditResult => {
  const parsed = parseTomlDocument(source);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const tableKey = `mcp_servers.${name}`;
  const table = parsed.tables.get(tableKey);
  const desiredCommand = formatTomlString(server.command);
  const desiredArgs = `[${server.args.map(formatTomlString).join(', ')}]`;

  if (table === undefined) {
    const newContent = [
      `[${tableKey}]`,
      `command = ${desiredCommand}`,
      `args = ${desiredArgs}`,
      '',
    ].join(eol);
    if (source.length === 0) {
      return { ok: true, changed: true, source: newContent };
    }
    let prefix = source;
    if (!prefix.endsWith('\n')) {
      prefix += eol;
    }
    if (!prefix.endsWith(`${eol}${eol}`)) {
      prefix += eol;
    }
    return { ok: true, changed: true, source: `${prefix}${newContent}` };
  }

  const lines = parsed.lines.map((line) => ({ ...line }));
  const findKeyLine = (
    keyName: 'command' | 'args',
  ): { readonly index: number; readonly eqIndex: number } | null => {
    for (let i = table.headerIndex + 1; i < table.endIndex; i += 1) {
      const content = lines[i]?.content ?? '';
      const trimmed = content.trim();
      if (trimmed === '' || trimmed.startsWith('#')) {
        continue;
      }
      const eq = findTomlEquals(content);
      if (eq === -1) {
        continue;
      }
      const keyCanonical = parseTomlKey(content.slice(0, eq).trim());
      if (keyCanonical === keyName) {
        return { index: i, eqIndex: eq };
      }
    }
    return null;
  };

  const commandLine = findKeyLine('command');
  const argsLine = findKeyLine('args');
  const valueOf = (entry: { index: number; eqIndex: number } | null): string | null => {
    if (entry === null) {
      return null;
    }
    const content = lines[entry.index]?.content ?? '';
    const range = findTomlValueRange(content, entry.eqIndex);
    if (range === null) {
      return null;
    }
    return content.slice(range.start, range.end);
  };
  const commandRaw = valueOf(commandLine);
  const argsRaw = valueOf(argsLine);
  const existingCommand = commandRaw === null ? null : parseTomlStringToken(commandRaw);
  const existingArgs = argsRaw === null ? null : parseTomlStringArray(argsRaw);
  const commandMatches = existingCommand === server.command;
  const argsMatches =
    existingArgs !== null &&
    existingArgs.length === server.args.length &&
    existingArgs.every((value, index) => value === server.args[index]);

  if (commandLine !== null && argsLine !== null && commandMatches && argsMatches) {
    return { ok: true, changed: false, source };
  }

  if (commandLine !== null && !commandMatches) {
    const content = lines[commandLine.index]?.content ?? '';
    const range = findTomlValueRange(content, commandLine.eqIndex);
    if (range === null) {
      return { ok: false, error: 'unsupported command value' };
    }
    lines[commandLine.index] = {
      ...(lines[commandLine.index] as TomlLine),
      content: `${content.slice(0, range.start)}${desiredCommand}${content.slice(range.end)}`,
    };
  }
  if (argsLine !== null && !argsMatches) {
    const content = lines[argsLine.index]?.content ?? '';
    const range = findTomlValueRange(content, argsLine.eqIndex);
    if (range === null) {
      return { ok: false, error: 'unsupported args value' };
    }
    lines[argsLine.index] = {
      ...(lines[argsLine.index] as TomlLine),
      content: `${content.slice(0, range.start)}${desiredArgs}${content.slice(range.end)}`,
    };
  }

  const additions: TomlLine[] = [];
  if (commandLine === null) {
    additions.push({ content: `command = ${desiredCommand}`, eol });
  }
  if (argsLine === null) {
    additions.push({ content: `args = ${desiredArgs}`, eol });
  }
  if (additions.length > 0) {
    let insertAt = table.endIndex;
    while (insertAt > table.headerIndex + 1 && (lines[insertAt - 1]?.content ?? '').trim() === '') {
      insertAt -= 1;
    }
    const previousIndex = insertAt - 1;
    if (previousIndex >= 0 && lines[previousIndex]?.eol === '') {
      lines[previousIndex] = { ...(lines[previousIndex] as TomlLine), eol };
    }
    lines.splice(insertAt, 0, ...additions);
  }

  const nextSource = lines.map((line) => `${line.content}${line.eol}`).join('');
  return { ok: true, changed: true, source: nextSource };
};

export const removeTomlMcpServer = (source: string, name: string): EditResult => {
  const parsed = parseTomlDocument(source);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }
  const table = parsed.tables.get(`mcp_servers.${name}`);
  if (table === undefined) {
    return { ok: true, changed: false, source };
  }
  const lines = parsed.lines.map((line) => ({ ...line }));
  let start = table.headerIndex;
  const end = table.endIndex;
  if (end === lines.length && start > 0 && (lines[start - 1]?.content ?? '').trim() === '') {
    start -= 1;
  }
  lines.splice(start, end - start);
  const nextSource = lines.map((line) => `${line.content}${line.eol}`).join('');
  return { ok: true, changed: true, source: nextSource };
};

export const hasTomlMcpServer = (source: string, name: string): boolean | 'parse-error' => {
  const parsed = parseTomlDocument(source);
  if (!parsed.ok) {
    return 'parse-error';
  }
  return parsed.tables.has(`mcp_servers.${name}`);
};

export const buildNewTomlConfig = (name: string, server: TomlMcpServer): string => {
  const lines = [
    `[mcp_servers.${name}]`,
    `command = ${formatTomlString(server.command)}`,
    `args = [${server.args.map(formatTomlString).join(', ')}]`,
  ];
  return `${lines.join('\n')}\n`;
};
