import type { JsonValue, EditResult } from './types.js';
import { type JsonNode, parseJsonDocument, nodeToValue } from './json-parser.js';
import {
  detectJsonEol,
  resolveIndentUnit,
  leadingWhitespaceOfLine,
  serializeJsonValue,
  insertIntoJsonObject,
  removeJsonProperty,
} from './json-editor.js';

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
