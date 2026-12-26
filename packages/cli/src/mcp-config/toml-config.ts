import type { EditResult, TomlMcpServer } from './types.js';
import {
  type TomlLine,
  readTomlBasicString,
  readTomlLiteralString,
  parseTomlKey,
  findTomlEquals,
  parseTomlDocument,
} from './toml-parser.js';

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
