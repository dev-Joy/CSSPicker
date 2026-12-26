// ---- TOML -------------------------------------------------------------------------------

export type TomlLine = {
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

export const readTomlBasicString = (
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

export const readTomlLiteralString = (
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

export const parseTomlKey = (text: string): string | null => {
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

export const findTomlEquals = (line: string): number => {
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

export const parseTomlDocument = (source: string): TomlParseResult => {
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
