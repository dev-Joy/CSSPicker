import type { JsonValue } from './types.js';
import type { JsonProperty, JsonObjectNode } from './json-parser.js';

type JsonEdit = {
  readonly start: number;
  readonly end: number;
  readonly text: string;
};

type JsonEditOptions = {
  readonly indent?: string;
  readonly eol?: string;
};

export const detectJsonEol = (source: string, options?: JsonEditOptions): string =>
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

export const resolveIndentUnit = (source: string, options?: JsonEditOptions): string =>
  options?.indent !== undefined && options.indent.length > 0
    ? options.indent
    : detectIndentUnit(source);

const lineStartOf = (source: string, index: number): number => {
  const newline = source.lastIndexOf('\n', index - 1);
  return newline + 1;
};

export const leadingWhitespaceOfLine = (source: string, index: number): string => {
  const lineStart = lineStartOf(source, index);
  let i = lineStart;
  while (i < source.length && (source[i] === ' ' || source[i] === '\t')) {
    i += 1;
  }
  return source.slice(lineStart, i);
};

export const serializeJsonValue = (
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

export const insertIntoJsonObject = (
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

export const removeJsonProperty = (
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
