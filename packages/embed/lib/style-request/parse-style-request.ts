import { validateSafePreviewDeclaration } from '@csspicker/shared';
import {
  AMBIGUOUS_EXPRESSIONS,
  BORDER_STYLE_KEYWORDS,
  BORDER_WIDTH_KEYWORDS,
  CSS_NAMED_COLORS,
  DISPLAY_IMPLICIT_KEYWORDS,
  DISPLAY_KEYWORDS,
  FONT_SIZE_KEYWORDS,
  FONT_WEIGHT_KEYWORDS,
  INLINE_PREVIEW_PROPERTY_SET,
  KOREAN_COLOR_KEYWORDS,
  LENGTH_UNITS_BY_PROPERTY,
  OUT_OF_SCOPE_KEYWORDS,
  PROPERTY_KEYWORDS,
  TEXT_ALIGN_KEYWORDS,
  type InlinePreviewProperty,
} from './dictionary';

// INT-20261218-123839 — 자연어 스타일 요청 로컬 규칙 파서(동기·결정적, D-04·D-08).
// 명시적 속성·값만 CSS 선언으로 변환하고, 상대·모호·미해석 표현은 실패/에이전트 위임으로 분류한다.

export const STYLE_REQUEST_FAILURE_REASONS = [
  'unsupported-property',
  'unresolved-value',
  'relative-or-ambiguous',
  'invalid-value',
  'safety-rejected',
] as const;

export type StyleRequestFailureReason = (typeof STYLE_REQUEST_FAILURE_REASONS)[number];

export type ParsedStyleDeclaration = {
  readonly property: string;
  readonly value: string;
  readonly source: string;
};

export type StyleRequestFailure = {
  readonly input: string;
  readonly reason: StyleRequestFailureReason;
  readonly deferredToAgent: boolean;
};

export type StyleRequestParseResult = {
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
};

export const STYLE_REQUEST_PREVIEW_STATUSES = [
  'idle',
  'applied',
  'partial',
  'failed',
  'detached',
  'ambiguous',
] as const;

export type StyleRequestPreviewStatus = (typeof STYLE_REQUEST_PREVIEW_STATUSES)[number];

export type StyleRequestPreviewState = {
  readonly active: boolean;
  readonly status: StyleRequestPreviewStatus;
  readonly appliedCount: number;
  readonly failures: readonly StyleRequestFailure[];
};

type ParseOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly reason: 'invalid-value' | 'unresolved-value' };

const ok = <T>(value: T): ParseOutcome<T> => ({ ok: true, value });

const failValue = (reason: 'invalid-value' | 'unresolved-value'): ParseOutcome<never> => ({
  ok: false,
  reason,
});

const isAsciiWordChar = (char: string): boolean => /[A-Za-z0-9_-]/.test(char);

const isAsciiKeyword = (keyword: string): boolean => /^[A-Za-z0-9 _-]+$/.test(keyword);

const matchesKeywordAtStart = (phrase: string, keyword: string): boolean => {
  const lowerPhrase = phrase.toLowerCase();
  const lowerKeyword = keyword.toLowerCase();
  if (!lowerPhrase.startsWith(lowerKeyword)) {
    return false;
  }
  if (!isAsciiKeyword(keyword)) {
    return true;
  }
  const next = phrase.charAt(keyword.length);
  if (next.length === 0) {
    return true;
  }
  const last = keyword.charAt(keyword.length - 1);
  if (last === ' ') {
    return true;
  }
  return !isAsciiWordChar(next);
};

const DANGEROUS_PATTERN = /[;{}<>'"\u0000-\u001f\u007f]/;
const DANGEROUS_KEYWORDS = [
  /!important/i,
  /\burl\s*\(/i,
  /@import\b/i,
  /@media\b/i,
  /\bexpression\s*\(/i,
  /(?:-webkit-)?image-set\s*\(/i,
  /-moz-binding\b/i,
  /\bbehavior\s*:/i,
];

const hasDangerousSyntax = (phrase: string): boolean => {
  if (DANGEROUS_PATTERN.test(phrase)) {
    return true;
  }
  return DANGEROUS_KEYWORDS.some((pattern) => pattern.test(phrase));
};

const splitTopLevel = (input: string): string[] => {
  const segments: string[] = [];
  let current = '';
  let depth = 0;
  for (const char of input) {
    if (char === '(') {
      depth += 1;
    } else if (char === ')' && depth > 0) {
      depth -= 1;
    }
    if (depth === 0 && (char === ',' || char === '\n' || char === '\r')) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        segments.push(trimmed);
      }
      current = '';
      continue;
    }
    current += char;
  }
  const tail = current.trim();
  if (tail.length > 0) {
    segments.push(tail);
  }
  return segments;
};

const stripLeadingParticles = (raw: string): string => {
  let rest = raw.trim();
  if (rest.startsWith(':')) {
    rest = rest.slice(1).trim();
  }
  for (;;) {
    const next = rest.replace(/^(?:으로|로|을|를|은|는|이|가|의|도)(?=\s|$)/u, '').trim();
    if (next === rest) {
      return rest;
    }
    rest = next;
  }
};

const stripTrailingParticles = (raw: string): string => {
  let value = raw.trim();
  value = value.replace(/\s*(?:으로|로)?\s*(?:해줘|해주세요|해라|설정해줘|설정해)$/u, '').trim();
  value = value.replace(/(?:으로|로)$/u, '').trim();
  return value;
};

const hasExplicitTextAlignKeyword = (phrase: string): boolean =>
  PROPERTY_KEYWORDS.some(
    (entry) =>
      entry.property === 'text-align' && matchesKeywordAtStart(phrase, entry.keyword),
  );

const isRelativeOrAmbiguous = (phrase: string): boolean => {
  const explicitTextAlign = hasExplicitTextAlignKeyword(phrase);
  for (const expression of AMBIGUOUS_EXPRESSIONS) {
    if (explicitTextAlign && (expression === '가운데 정렬' || expression === '중앙 정렬')) {
      continue;
    }
    if (phrase.includes(expression)) {
      return true;
    }
  }
  return false;
};

const matchesOutOfScope = (phrase: string): boolean => {
  for (const keyword of OUT_OF_SCOPE_KEYWORDS) {
    if (matchesKeywordAtStart(phrase, keyword)) {
      return true;
    }
  }
  return false;
};

const parseColorValue = (raw: string): string | null => {
  const value = stripTrailingParticles(raw);
  if (value.length === 0) {
    return null;
  }
  const lower = value.toLowerCase();
  if (/^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(value)) {
    return lower;
  }
  const functionMatch = /^(rgba?|hsla?)\(([^()]*)\)$/i.exec(value);
  if (functionMatch !== null) {
    const name = (functionMatch[1] ?? '').toLowerCase();
    const args = functionMatch[2] ?? '';
    const cleaned = args.replace(/deg|grad|rad|turn/gi, '');
    if (!/^[-+0-9.%,\s/]*$/.test(cleaned)) {
      return null;
    }
    return `${name}(${args.trim()})`;
  }
  if (CSS_NAMED_COLORS.has(lower)) {
    return lower;
  }
  const compact = value.replace(/\s+/g, '');
  const stripped = compact.replace(/(?:색상|색)$/u, '');
  const korean = KOREAN_COLOR_KEYWORDS[stripped] ?? KOREAN_COLOR_KEYWORDS[compact];
  if (korean !== undefined) {
    return korean;
  }
  return null;
};

const parseLengthToken = (
  rawToken: string,
  property: string,
  options: { readonly allowAuto: boolean; readonly allowNegative: boolean },
): ParseOutcome<string> => {
  const token = stripTrailingParticles(rawToken);
  if (token.length === 0) {
    return failValue('unresolved-value');
  }
  if (token.toLowerCase() === 'auto') {
    return options.allowAuto ? ok('auto') : failValue('invalid-value');
  }
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))([a-zA-Z%]*)$/.exec(token);
  if (match === null) {
    return failValue(/[0-9]/.test(token) ? 'invalid-value' : 'unresolved-value');
  }
  const rawNumber = match[1] ?? '';
  const unit = (match[2] ?? '').toLowerCase();
  const number = Number(rawNumber);
  if (!Number.isFinite(number)) {
    return failValue('invalid-value');
  }
  if (number < 0 && !options.allowNegative) {
    return failValue('invalid-value');
  }
  if (unit.length > 0) {
    const allowedUnits = LENGTH_UNITS_BY_PROPERTY[property];
    if (allowedUnits === undefined || !allowedUnits.includes(unit)) {
      return failValue('invalid-value');
    }
  }
  const normalizedNumber = rawNumber.startsWith('+') ? rawNumber.slice(1) : rawNumber;
  return ok(unit.length === 0 ? `${normalizedNumber}px` : `${normalizedNumber}${unit}`);
};

const tokenizeSpaceOutsideParens = (raw: string): string[] => {
  const tokens: string[] = [];
  let current = '';
  let depth = 0;
  for (const char of raw) {
    if (char === '(') {
      depth += 1;
    } else if (char === ')' && depth > 0) {
      depth -= 1;
    }
    if (depth === 0 && /\s/.test(char)) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
      continue;
    }
    current += char;
  }
  if (current.length > 0) {
    tokens.push(current);
  }
  return tokens;
};

const parseMultiLengths = (
  raw: string,
  property: string,
  options: { readonly allowAuto: boolean; readonly allowNegative: boolean },
): ParseOutcome<string> => {
  const tokens = tokenizeSpaceOutsideParens(stripTrailingParticles(raw));
  if (tokens.length === 0 || tokens.length > 4) {
    return failValue(tokens.length === 0 ? 'unresolved-value' : 'invalid-value');
  }
  const parsed: string[] = [];
  for (const token of tokens) {
    const outcome = parseLengthToken(token, property, options);
    if (!outcome.ok) {
      return outcome;
    }
    parsed.push(outcome.value);
  }
  return ok(parsed.join(' '));
};

const parseBorderValue = (raw: string): ParseOutcome<string> => {
  const value = stripTrailingParticles(raw);
  if (value.length === 0) {
    return failValue('unresolved-value');
  }
  const tokens = tokenizeSpaceOutsideParens(value);
  let width: string | undefined;
  let style: string | undefined;
  const colorTokens: string[] = [];
  for (const token of tokens) {
    const lowered = token.toLowerCase();
    const styleMatch = BORDER_STYLE_KEYWORDS[lowered] ?? BORDER_STYLE_KEYWORDS[token];
    if (styleMatch !== undefined) {
      if (style !== undefined) {
        return failValue('invalid-value');
      }
      style = styleMatch;
      continue;
    }
    const widthKeyword = BORDER_WIDTH_KEYWORDS[lowered] ?? BORDER_WIDTH_KEYWORDS[token];
    if (widthKeyword !== undefined) {
      if (width !== undefined) {
        return failValue('invalid-value');
      }
      width = widthKeyword;
      continue;
    }
    const lengthOutcome = parseLengthToken(token, 'border-width', {
      allowAuto: false,
      allowNegative: false,
    });
    if (lengthOutcome.ok) {
      if (width !== undefined) {
        return failValue('invalid-value');
      }
      width = lengthOutcome.value;
      continue;
    }
    colorTokens.push(token);
  }
  let color: string | undefined;
  if (colorTokens.length > 0) {
    const parsedColor = parseColorValue(colorTokens.join(' '));
    if (parsedColor === null) {
      return failValue('unresolved-value');
    }
    color = parsedColor;
  }
  if (width === undefined && style === undefined && color === undefined) {
    return failValue('unresolved-value');
  }
  return ok(
    [width, style, color].filter((part): part is string => part !== undefined).join(' '),
  );
};

const parseBorderWidthValue = (raw: string): ParseOutcome<string> => {
  const tokens = tokenizeSpaceOutsideParens(stripTrailingParticles(raw));
  if (tokens.length === 0 || tokens.length > 4) {
    return failValue(tokens.length === 0 ? 'unresolved-value' : 'invalid-value');
  }
  const parsed: string[] = [];
  for (const token of tokens) {
    const keyword = BORDER_WIDTH_KEYWORDS[token.toLowerCase()] ?? BORDER_WIDTH_KEYWORDS[token];
    if (keyword !== undefined) {
      parsed.push(keyword);
      continue;
    }
    const outcome = parseLengthToken(token, 'border-width', {
      allowAuto: false,
      allowNegative: false,
    });
    if (!outcome.ok) {
      return outcome;
    }
    parsed.push(outcome.value);
  }
  return ok(parsed.join(' '));
};

const parseBorderStyleValue = (raw: string): ParseOutcome<string> => {
  const tokens = tokenizeSpaceOutsideParens(stripTrailingParticles(raw));
  if (tokens.length === 0 || tokens.length > 4) {
    return failValue(tokens.length === 0 ? 'unresolved-value' : 'invalid-value');
  }
  const parsed: string[] = [];
  for (const token of tokens) {
    const keyword = BORDER_STYLE_KEYWORDS[token.toLowerCase()] ?? BORDER_STYLE_KEYWORDS[token];
    if (keyword === undefined) {
      return failValue('unresolved-value');
    }
    parsed.push(keyword);
  }
  return ok(parsed.join(' '));
};

const parseBorderColorValue = (raw: string): ParseOutcome<string> => {
  const tokens = tokenizeSpaceOutsideParens(stripTrailingParticles(raw));
  if (tokens.length === 0 || tokens.length > 4) {
    return failValue(tokens.length === 0 ? 'unresolved-value' : 'invalid-value');
  }
  const parsed: string[] = [];
  for (const token of tokens) {
    const color = parseColorValue(token);
    if (color === null) {
      return failValue('unresolved-value');
    }
    parsed.push(color);
  }
  return ok(parsed.join(' '));
};

const normalizeLookupKey = (raw: string): string =>
  stripTrailingParticles(raw).toLowerCase().replace(/\s+/g, '');

const parseFontSizeValue = (raw: string): ParseOutcome<string> => {
  const value = stripTrailingParticles(raw);
  const lowered = value.toLowerCase();
  const sizeKeyword =
    FONT_SIZE_KEYWORDS[lowered] ?? FONT_SIZE_KEYWORDS[normalizeLookupKey(value)];
  if (sizeKeyword !== undefined) {
    return ok(sizeKeyword);
  }
  return parseLengthToken(value, 'font-size', { allowAuto: false, allowNegative: false });
};

const parseFontWeightValue = (raw: string): ParseOutcome<string> => {
  const compact = normalizeLookupKey(raw);
  const keyword = FONT_WEIGHT_KEYWORDS[compact];
  if (keyword !== undefined) {
    return ok(keyword);
  }
  if (/^(?:100|200|300|400|500|600|700|800|900)$/.test(compact)) {
    return ok(compact);
  }
  return failValue('unresolved-value');
};

const parseTextAlignValue = (raw: string): ParseOutcome<string> => {
  const compact = normalizeLookupKey(raw);
  const keyword = TEXT_ALIGN_KEYWORDS[compact];
  if (keyword === undefined) {
    return failValue('unresolved-value');
  }
  return ok(keyword);
};

const parseDisplayValue = (raw: string): ParseOutcome<string> => {
  const compact = normalizeLookupKey(raw);
  const keyword = DISPLAY_KEYWORDS[compact];
  if (keyword === undefined) {
    return failValue('unresolved-value');
  }
  return ok(keyword);
};

const parseOpacityValue = (raw: string): ParseOutcome<string> => {
  const value = stripTrailingParticles(raw);
  if (value.length === 0) {
    return failValue('unresolved-value');
  }
  if (value.endsWith('%')) {
    const numeric = value.slice(0, -1).trim();
    if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(numeric)) {
      return failValue('invalid-value');
    }
    const number = Number(numeric);
    if (!Number.isFinite(number) || number < 0 || number > 100) {
      return failValue('invalid-value');
    }
    const normalized = numeric.startsWith('+') ? numeric.slice(1) : numeric;
    return ok(`${normalized}%`);
  }
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) {
    return failValue('unresolved-value');
  }
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) {
    return failValue('invalid-value');
  }
  const normalized = value.startsWith('+') ? value.slice(1) : value;
  return ok(normalized);
};

const parseBoxShadowValue = (raw: string): ParseOutcome<string> => {
  const value = stripTrailingParticles(raw);
  if (value.length === 0) {
    return failValue('unresolved-value');
  }
  if (value.toLowerCase() === 'none' || value === '없음') {
    return ok('none');
  }
  const tokens = tokenizeSpaceOutsideParens(value);
  let inset = false;
  const lengths: string[] = [];
  const colorTokens: string[] = [];
  for (const token of tokens) {
    if (token.toLowerCase() === 'inset') {
      if (inset) {
        return failValue('invalid-value');
      }
      inset = true;
      continue;
    }
    const outcome = parseLengthToken(token, 'box-shadow', {
      allowAuto: false,
      allowNegative: true,
    });
    if (outcome.ok) {
      if (lengths.length >= 2 && /^\s*-/.test(token)) {
        return failValue('invalid-value');
      }
      lengths.push(outcome.value);
      continue;
    }
    colorTokens.push(token);
  }
  if (lengths.length < 2 || lengths.length > 4) {
    return failValue(lengths.length === 0 ? 'unresolved-value' : 'invalid-value');
  }
  let color: string | undefined;
  if (colorTokens.length > 0) {
    const parsedColor = parseColorValue(colorTokens.join(' '));
    if (parsedColor === null) {
      return failValue('unresolved-value');
    }
    color = parsedColor;
  }
  return ok(
    `${inset ? 'inset ' : ''}${lengths.join(' ')}${color === undefined ? '' : ` ${color}`}`,
  );
};

const parseValueForProperty = (
  property: InlinePreviewProperty,
  rawValue: string,
): ParseOutcome<string> => {
  const value = stripTrailingParticles(rawValue);
  if (value.length === 0) {
    return failValue('unresolved-value');
  }
  switch (property) {
    case 'background-color':
    case 'color': {
      const color = parseColorValue(value);
      return color === null ? failValue('unresolved-value') : ok(color);
    }
    case 'border-color':
      return parseBorderColorValue(value);
    case 'border-radius':
      return parseMultiLengths(value, property, { allowAuto: false, allowNegative: false });
    case 'padding':
      return parseMultiLengths(value, property, { allowAuto: false, allowNegative: false });
    case 'margin':
      return parseMultiLengths(value, property, { allowAuto: false, allowNegative: true });
    case 'width':
      return parseLengthToken(value, property, { allowAuto: true, allowNegative: false });
    case 'height':
      return parseLengthToken(value, property, { allowAuto: true, allowNegative: false });
    case 'border':
      return parseBorderValue(value);
    case 'border-width':
      return parseBorderWidthValue(value);
    case 'border-style':
      return parseBorderStyleValue(value);
    case 'font-size':
      return parseFontSizeValue(value);
    case 'font-weight':
      return parseFontWeightValue(value);
    case 'text-align':
      return parseTextAlignValue(value);
    case 'box-shadow':
      return parseBoxShadowValue(value);
    case 'opacity':
      return parseOpacityValue(value);
    case 'display':
      return parseDisplayValue(value);
    default:
      return failValue('unresolved-value');
  }
};

const parseCssNotation = (
  phrase: string,
): { readonly matched: true; readonly property: string; readonly rawValue: string } | null => {
  const match =
    /^(--[A-Za-z0-9_-]+|[A-Za-z][A-Za-z0-9-]*)\s*:\s*(.*)$/u.exec(phrase);
  if (match === null) {
    return null;
  }
  return {
    matched: true,
    property: (match[1] ?? '').toLowerCase(),
    rawValue: (match[2] ?? '').trim(),
  };
};

const displayImplicitValue = (phrase: string): string | null => {
  const compact = phrase.replace(/\s+/g, '').replace(/(?:으로|로)$/u, '');
  for (const keyword of Object.keys(DISPLAY_IMPLICIT_KEYWORDS)) {
    const compactKeyword = keyword.replace(/\s+/g, '');
    const normalizedCompact = compact.replace(/^(?:요소|이|그|해당)/u, '');
    if (normalizedCompact === compactKeyword) {
      return DISPLAY_IMPLICIT_KEYWORDS[keyword] ?? null;
    }
  }
  return null;
};

export function parseStyleRequest(input: string): StyleRequestParseResult {
  const declarations: ParsedStyleDeclaration[] = [];
  const failures: StyleRequestFailure[] = [];
  const candidates: ParsedStyleDeclaration[] = [];
  const pushFailure = (text: string, reason: StyleRequestFailureReason, deferred: boolean): void => {
    failures.push({ input: text, reason, deferredToAgent: deferred });
  };

  for (const phrase of splitTopLevel(input)) {
    if (hasDangerousSyntax(phrase)) {
      pushFailure(phrase, 'safety-rejected', false);
      continue;
    }
    const cssNotation = parseCssNotation(phrase);
    if (cssNotation !== null) {
      if (!INLINE_PREVIEW_PROPERTY_SET.has(cssNotation.property)) {
        pushFailure(phrase, 'safety-rejected', false);
        continue;
      }
      const property = cssNotation.property as InlinePreviewProperty;
      const outcome = parseValueForProperty(property, cssNotation.rawValue);
      if (!outcome.ok) {
        pushFailure(phrase, outcome.reason, false);
        continue;
      }
      const safe = validateSafePreviewDeclaration(property, outcome.value);
      if (!safe.ok) {
        pushFailure(phrase, 'safety-rejected', false);
        continue;
      }
      candidates.push({ property, value: outcome.value, source: phrase });
      continue;
    }
    if (isRelativeOrAmbiguous(phrase)) {
      pushFailure(phrase, 'relative-or-ambiguous', true);
      continue;
    }
    if (matchesOutOfScope(phrase)) {
      pushFailure(phrase, 'unsupported-property', true);
      continue;
    }
    const implicitDisplay = displayImplicitValue(phrase);
    if (implicitDisplay !== null) {
      const safe = validateSafePreviewDeclaration('display', implicitDisplay);
      if (!safe.ok) {
        pushFailure(phrase, 'safety-rejected', false);
        continue;
      }
      candidates.push({ property: 'display', value: implicitDisplay, source: phrase });
      continue;
    }
    let matchedEntry: (typeof PROPERTY_KEYWORDS)[number] | undefined;
    for (const entry of PROPERTY_KEYWORDS) {
      if (matchesKeywordAtStart(phrase, entry.keyword)) {
        matchedEntry = entry;
        break;
      }
    }
    if (matchedEntry !== undefined) {
      const remainder = stripLeadingParticles(phrase.slice(matchedEntry.keyword.length));
      if (remainder.length === 0) {
        pushFailure(phrase, 'unresolved-value', true);
        continue;
      }
      const outcome = parseValueForProperty(matchedEntry.property, remainder);
      if (!outcome.ok) {
        pushFailure(phrase, outcome.reason, outcome.reason === 'unresolved-value');
        continue;
      }
      const safe = validateSafePreviewDeclaration(matchedEntry.property, outcome.value);
      if (!safe.ok) {
        pushFailure(phrase, 'safety-rejected', false);
        continue;
      }
      candidates.push({
        property: matchedEntry.property,
        value: outcome.value,
        source: phrase,
      });
      continue;
    }
    const asciiToken = /^([A-Za-z][A-Za-z0-9-]*)\s+/u.exec(phrase);
    if (asciiToken !== null) {
      const token = (asciiToken[1] ?? '').toLowerCase();
      if (!CSS_NAMED_COLORS.has(token) && !KOREAN_COLOR_KEYWORDS[token]) {
        pushFailure(phrase, 'unsupported-property', true);
        continue;
      }
    }
    pushFailure(phrase, 'unresolved-value', true);
  }

  const byProperty = new Map<string, ParsedStyleDeclaration>();
  for (const candidate of candidates) {
    byProperty.delete(candidate.property);
    byProperty.set(candidate.property, candidate);
  }
  for (const declaration of byProperty.values()) {
    declarations.push(declaration);
  }
  return { declarations, failures };
}
