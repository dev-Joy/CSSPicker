import { validateSafePreviewDeclaration } from '@csspicker/shared';
import type { LlmProviderId, StylePreviewErrorCode } from '@csspicker/shared';
import type { InlineStyleLlmResult } from '../messages/types';
import {
  AMBIGUOUS_EXPRESSIONS,
  BORDER_RADIUS_KEYWORDS,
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
  QUALITATIVE_FONT_SIZE_KEYWORDS,
  QUALITATIVE_FONT_WEIGHT_KEYWORDS,
  QUALITATIVE_PRESET_BOUNDARY_KEYWORDS,
  STATE_MODIFIER_KEYWORDS,
  TEXT_ALIGN_KEYWORDS,
  TEXT_MULTIVALUE_KEYWORDS,
  type InlinePreviewProperty,
} from './dictionary';

// INT-20261218-123839 — 자연어 스타일 요청 로컬 규칙 파서(동기·결정적, D-04·D-08).
// 명시적 속성·값만 CSS 선언으로 변환하고, 상대·모호·미해석 표현은 실패/에이전트 위임으로 분류한다.

// 사전 조회는 own-property만 인정한다(`constructor`·`__proto__` 등 프로토타입 키 차단, FR-12).
const lookupOwn = <T>(dict: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(dict, key) ? dict[key] : undefined;

const KOREAN_PRIMARY_ENDING_PATTERN = /(?:는데|은데|으며|으로|게|고|며|다|로|데)$/u;
const KOREAN_DERIVED_ENDING_PATTERN = /(?:하는데|지는데|하게|하고|하며|지게|지고|지며)$/u;

const lookupKoreanKeyword = (
  dict: Readonly<Record<string, string>>,
  raw: string,
): string | undefined => {
  const direct = lookupOwn(dict, raw);
  if (direct !== undefined) {
    return direct;
  }
  const primary = raw.replace(KOREAN_PRIMARY_ENDING_PATTERN, '');
  if (primary !== raw && primary.length > 0) {
    const matched = lookupOwn(dict, primary);
    if (matched !== undefined) {
      return matched;
    }
  }
  const derived = raw.replace(KOREAN_DERIVED_ENDING_PATTERN, '');
  if (derived !== raw && derived.length > 0) {
    return lookupOwn(dict, derived);
  }
  return undefined;
};

export const STYLE_REQUEST_FAILURE_REASONS = [
  'unsupported-property',
  'unresolved-value',
  'relative-or-ambiguous',
  'invalid-value',
  'safety-rejected',
  'no-border',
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

/** INT-20261224-123630 FR-18 — LLM 2단계 진행 상태(로컬 결과 status 와 별개). */
export type StyleRequestLlmFailureReason =
  | StylePreviewErrorCode
  | 'invalid-request'
  | 'rate-limited'
  | 'timeout'
  | 'pairing-required'
  | 'network';

export type StyleRequestLlmState = {
  readonly phase: 'available' | 'generating' | 'applied' | 'failed' | 'not-configured';
  readonly provider?: LlmProviderId | null;
  readonly reason?: StyleRequestLlmFailureReason;
  readonly counts?: InlineStyleLlmResult;
};

export type StyleRequestPreviewState = {
  readonly active: boolean;
  readonly status: StyleRequestPreviewStatus;
  readonly appliedCount: number;
  readonly failures: readonly StyleRequestFailure[];
  readonly llm?: StyleRequestLlmState;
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

const TRAILING_REQUEST_VERB_PATTERN =
  /\s*(?:으로|로)?\s*(?:해\s*줘|해\s*주세요|해\s*라|설정\s*해\s*줘|설정\s*해|바꿔\s*주세요|바꿔\s*줘|바꿔|변경\s*해\s*주세요|변경\s*해\s*줘|변경\s*해\s*라|변경\s*해|변경)$/u;

const TRAILING_CONNECTOR_PATTERN = /\s*(?:으로|로)?\s*(?:그리고|하고|이고|이며|이랑|및|와|과)$/u;

const TRAILING_SENTENCE_PUNCTUATION_PATTERN = /[.!?~]+$/u;

const stripTrailingSentencePunctuation = (raw: string): string =>
  raw.replace(TRAILING_SENTENCE_PUNCTUATION_PATTERN, '');

const stripTrailingParticles = (raw: string): string => {
  let value = raw.trim();
  for (;;) {
    const withoutPunctuation = value.replace(TRAILING_SENTENCE_PUNCTUATION_PATTERN, '').trim();
    if (withoutPunctuation !== value) {
      value = withoutPunctuation;
      continue;
    }
    const withoutVerb = value.replace(TRAILING_REQUEST_VERB_PATTERN, '').trim();
    if (withoutVerb !== value) {
      value = withoutVerb;
      continue;
    }
    const withoutConnector = value.replace(TRAILING_CONNECTOR_PATTERN, '').trim();
    if (withoutConnector !== value) {
      value = withoutConnector;
      continue;
    }
    const withoutParticle = value.replace(/(?:으로|로)$/u, '').trim();
    if (withoutParticle !== value) {
      value = withoutParticle;
      continue;
    }
    return value;
  }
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
  const korean =
    lookupKoreanKeyword(KOREAN_COLOR_KEYWORDS, compact) ??
    (stripped !== compact ? lookupKoreanKeyword(KOREAN_COLOR_KEYWORDS, stripped) : undefined);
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
    const allowedUnits = lookupOwn(LENGTH_UNITS_BY_PROPERTY, property);
    if (allowedUnits === undefined || !allowedUnits.includes(unit)) {
      return failValue('invalid-value');
    }
  }
  const normalizedNumber = rawNumber.startsWith('+') ? rawNumber.slice(1) : rawNumber;
  return ok(unit.length === 0 ? `${normalizedNumber}px` : `${normalizedNumber}${unit}`);
};

type SpaceToken = {
  readonly text: string;
  readonly start: number;
  readonly end: number;
};

const tokenizeSpaceOutsideParensWithOffsets = (raw: string): SpaceToken[] => {
  const tokens: SpaceToken[] = [];
  let tokenStart = -1;
  let depth = 0;
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw.charAt(index);
    if (char === '(') {
      depth += 1;
    } else if (char === ')' && depth > 0) {
      depth -= 1;
    }
    if (depth === 0 && /\s/.test(char)) {
      if (tokenStart >= 0) {
        tokens.push({ text: raw.slice(tokenStart, index), start: tokenStart, end: index });
        tokenStart = -1;
      }
      continue;
    }
    if (tokenStart < 0) {
      tokenStart = index;
    }
  }
  if (tokenStart >= 0) {
    tokens.push({ text: raw.slice(tokenStart), start: tokenStart, end: raw.length });
  }
  return tokens;
};

const tokenizeSpaceOutsideParens = (raw: string): string[] =>
  tokenizeSpaceOutsideParensWithOffsets(raw).map((token) => token.text);

const stripTokenTrailingPunctuation = (text: string): string =>
  stripTrailingSentencePunctuation(text);

const matchesTokenPrefix = (tokenText: string, keywordPart: string): boolean => {
  const lowerToken = tokenText.toLowerCase();
  const lowerKeyword = keywordPart.toLowerCase();
  if (!lowerToken.startsWith(lowerKeyword)) {
    return false;
  }
  if (!isAsciiKeyword(keywordPart)) {
    return true;
  }
  const next = lowerToken.charAt(lowerKeyword.length);
  if (next.length === 0) {
    return true;
  }
  return !isAsciiWordChar(next);
};

type PropertyKeywordMatch = {
  readonly entry: (typeof PROPERTY_KEYWORDS)[number];
  readonly tokenCount: number;
};

const matchPropertyKeywordAt = (
  tokens: readonly SpaceToken[],
  index: number,
): PropertyKeywordMatch | null => {
  for (const entry of PROPERTY_KEYWORDS) {
    const keywordTokens = entry.keyword.trim().split(/\s+/u);
    const tokenCount = keywordTokens.length;
    if (tokenCount === 0 || index + tokenCount > tokens.length) {
      continue;
    }
    let matched = true;
    for (let offset = 0; offset < tokenCount - 1; offset += 1) {
      const token = tokens[index + offset];
      const keywordPart = keywordTokens[offset];
      if (
        token === undefined ||
        keywordPart === undefined ||
        stripTokenTrailingPunctuation(token.text).toLowerCase() !== keywordPart.toLowerCase()
      ) {
        matched = false;
        break;
      }
    }
    if (!matched) {
      continue;
    }
    const lastToken = tokens[index + tokenCount - 1];
    const lastKeywordPart = keywordTokens[tokenCount - 1];
    if (
      lastToken === undefined ||
      lastKeywordPart === undefined ||
      !matchesTokenPrefix(stripTokenTrailingPunctuation(lastToken.text), lastKeywordPart)
    ) {
      continue;
    }
    return { entry, tokenCount };
  }
  return null;
};

type BoundaryCandidateKeyword = {
  readonly keyword: string;
  readonly parts: readonly string[];
  readonly tokenCount: number;
};

const buildKeywordCandidates = (keywords: readonly string[]): readonly BoundaryCandidateKeyword[] =>
  keywords
    .map((keyword) => {
      const parts = keyword
        .trim()
        .split(/\s+/u)
        .filter((part) => part.length > 0);
      return { keyword, parts, tokenCount: parts.length };
    })
    .filter((candidate) => candidate.tokenCount > 0)
    .sort(
      (left, right) =>
        right.tokenCount - left.tokenCount || right.keyword.length - left.keyword.length,
    );

const BOUNDARY_CANDIDATE_KEYWORDS: readonly BoundaryCandidateKeyword[] = buildKeywordCandidates(
  Array.from(
    new Set([
      ...AMBIGUOUS_EXPRESSIONS,
      ...OUT_OF_SCOPE_KEYWORDS,
      ...Object.keys(DISPLAY_IMPLICIT_KEYWORDS),
      ...QUALITATIVE_PRESET_BOUNDARY_KEYWORDS,
    ]),
  ),
);

const QUALITATIVE_PRESET_CANDIDATES: readonly BoundaryCandidateKeyword[] = buildKeywordCandidates(
  QUALITATIVE_PRESET_BOUNDARY_KEYWORDS,
);

const STATE_MODIFIER_CANDIDATES: readonly BoundaryCandidateKeyword[] =
  buildKeywordCandidates(STATE_MODIFIER_KEYWORDS);

const matchBoundaryCandidateAt = (
  tokens: readonly SpaceToken[],
  index: number,
  candidates: readonly BoundaryCandidateKeyword[] = BOUNDARY_CANDIDATE_KEYWORDS,
): BoundaryCandidateKeyword | null => {
  for (const candidate of candidates) {
    const { parts, tokenCount } = candidate;
    if (index + tokenCount > tokens.length) {
      continue;
    }
    let matched = true;
    for (let offset = 0; offset < tokenCount - 1; offset += 1) {
      const token = tokens[index + offset];
      const keywordPart = parts[offset];
      if (
        token === undefined ||
        keywordPart === undefined ||
        stripTokenTrailingPunctuation(token.text).toLowerCase() !== keywordPart.toLowerCase()
      ) {
        matched = false;
        break;
      }
    }
    if (!matched) {
      continue;
    }
    const lastToken = tokens[index + tokenCount - 1];
    const lastPart = parts[tokenCount - 1];
    if (
      lastToken === undefined ||
      lastPart === undefined ||
      !matchesTokenPrefix(stripTokenTrailingPunctuation(lastToken.text), lastPart)
    ) {
      continue;
    }
    return candidate;
  }
  return null;
};

const normalizeStateModifierText = (text: string): string =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

const matchesStateModifierPrefix = (tokenText: string, keywordPart: string): boolean => {
  const lowerToken = tokenText.toLowerCase();
  const lowerKeyword = keywordPart.toLowerCase();
  if (!lowerToken.startsWith(lowerKeyword)) {
    return false;
  }
  if (!isAsciiKeyword(keywordPart)) {
    return true;
  }
  return !/[a-z0-9]/u.test(lowerToken.charAt(lowerKeyword.length));
};

const matchStateModifierAt = (tokens: readonly SpaceToken[], index: number): boolean => {
  for (const { parts, tokenCount } of STATE_MODIFIER_CANDIDATES) {
    if (index + tokenCount > tokens.length) {
      continue;
    }
    let matched = true;
    for (let offset = 0; offset < tokenCount; offset += 1) {
      const token = tokens[index + offset];
      const keywordPart = parts[offset];
      if (token === undefined || keywordPart === undefined) {
        matched = false;
        break;
      }
      const text = normalizeStateModifierText(token.text);
      const partMatched =
        offset === tokenCount - 1
          ? matchesStateModifierPrefix(text, keywordPart)
          : text.toLowerCase() === keywordPart.toLowerCase();
      if (!partMatched) {
        matched = false;
        break;
      }
    }
    if (matched) {
      return true;
    }
  }
  return false;
};

const STATE_MODIFIER_ATTACH_CHARS: ReadonlySet<string> = new Set([':', '(', '：', '（']);

const expandAttachedStateModifiers = (tokens: readonly SpaceToken[]): SpaceToken[] => {
  const expanded: SpaceToken[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === undefined) {
      continue;
    }
    let split = false;
    for (let offset = 1; offset < token.text.length; offset += 1) {
      if (!STATE_MODIFIER_ATTACH_CHARS.has(token.text.charAt(offset))) {
        continue;
      }
      const head = token.text.slice(0, offset);
      if (normalizeStateModifierText(head).length === 0) {
        continue;
      }
      const tail: SpaceToken = {
        text: token.text.slice(offset),
        start: token.start + offset,
        end: token.end,
      };
      if (matchStateModifierAt([tail, ...tokens.slice(index + 1)], 0)) {
        expanded.push({ text: head, start: token.start, end: token.start + offset }, tail);
        split = true;
        break;
      }
    }
    if (!split) {
      expanded.push(token);
    }
  }
  return expanded;
};

/** 호버·포커스 등 의사 상태 표현이 든 구절인지 판정한다(LLM 미리보기 대상에서 제외, FR-12). */
export const hasStateModifier = (phrase: string): boolean => {
  const tokens = expandAttachedStateModifiers(tokenizeSpaceOutsideParensWithOffsets(phrase));
  return tokens.some((_token, index) => matchStateModifierAt(tokens, index));
};

// 값형 숫자 단위는 길이 파서가 허용하는 단위 합집합으로 한정한다(임의 영문 접미 차단, FR-12).
const NUMERIC_VALUE_UNITS: ReadonlySet<string> = new Set(
  Object.values(LENGTH_UNITS_BY_PROPERTY).flatMap((units) => units),
);
const NUMERIC_VALUE_TOKEN_PATTERN = /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)([a-z]*|%)$/iu;

const isNumericValueToken = (value: string): boolean => {
  const match = NUMERIC_VALUE_TOKEN_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  const unit = (match[1] ?? '').toLowerCase();
  return unit.length === 0 || NUMERIC_VALUE_UNITS.has(unit);
};

const isValueLikeToken = (text: string): boolean => {
  const value = stripTrailingParticles(text);
  if (value.length === 0) {
    return false;
  }
  return isNumericValueToken(value) || parseColorValue(value) !== null;
};

// 숫자 바로 뒤의 크기 표현은 절대값인지 증감인지 문장만으로 정할 수 없다(INT-20261225-011027 FR-4).
const SIZE_AFTER_NUMBER_PATTERN =
  /^(?:더|조금|약간|크[게고며]|크는데|큰|작[게고며은]|넓[게은]|좁[게은]|길게|짧게)/u;

const isSizeAfterNumber = (tokens: readonly SpaceToken[], index: number): boolean => {
  const previous = tokens[index - 1];
  const current = tokens[index];
  return (
    previous !== undefined &&
    current !== undefined &&
    SIZE_AFTER_NUMBER_PATTERN.test(current.text) &&
    isNumericValueToken(stripTrailingParticles(previous.text))
  );
};

const hasSizeAfterNumber = (phrase: string): boolean => {
  const tokens = tokenizeSpaceOutsideParensWithOffsets(phrase);
  return tokens.some((_token, index) => isSizeAfterNumber(tokens, index));
};

const isCleanCandidateSegment = (
  tokens: readonly SpaceToken[],
  start: number,
  endExclusive: number,
): boolean => {
  let index = start;
  while (index < endExclusive) {
    let advanced = 0;
    for (const { parts, tokenCount } of BOUNDARY_CANDIDATE_KEYWORDS) {
      if (index + tokenCount > endExclusive) {
        continue;
      }
      const matched = parts.every((part, offset) => {
        const token = tokens[index + offset];
        return (
          token !== undefined &&
          stripTokenTrailingPunctuation(token.text).toLowerCase() === part.toLowerCase()
        );
      });
      if (matched) {
        advanced = tokenCount;
        break;
      }
    }
    if (advanced === 0) {
      const token = tokens[index];
      if (token === undefined || !isValueLikeToken(token.text)) {
        return false;
      }
      advanced = 1;
    }
    index += advanced;
  }
  return true;
};

type DeferredTail = {
  readonly input: string;
  readonly reason: StyleRequestFailureReason;
};

type SplitPropertyPhrasesResult = {
  readonly phrases: string[];
  readonly deferredTail: DeferredTail | null;
};

const splitPropertyPhrases = (
  chunk: string,
  evaluate: (phrase: string) => SinglePhraseResult,
): SplitPropertyPhrasesResult => {
  const tokens = expandAttachedStateModifiers(tokenizeSpaceOutsideParensWithOffsets(chunk));
  if (tokens.length === 0) {
    return { phrases: [chunk], deferredTail: null };
  }
  if (
    matchPropertyKeywordAt(tokens, 0) === null &&
    matchBoundaryCandidateAt(tokens, 0, QUALITATIVE_PRESET_CANDIDATES) === null
  ) {
    return { phrases: [chunk], deferredTail: null };
  }
  const phrases: string[] = [];
  const sliceTokens = (startIndex: number, endIndex: number): string | null => {
    const startToken = tokens[startIndex];
    const endToken = tokens[endIndex];
    if (startToken === undefined || endToken === undefined) {
      return null;
    }
    const segment = chunk.slice(startToken.start, endToken.end).trim();
    return segment.length > 0 ? segment : null;
  };
  const deferFrom = (
    startIndex: number,
    reason: StyleRequestFailureReason,
  ): SplitPropertyPhrasesResult => {
    const input = sliceTokens(startIndex, tokens.length - 1);
    return { phrases, deferredTail: input === null ? null : { input, reason } };
  };
  let segmentStartIndex = 0;
  let segmentStartsAtCandidate = false;
  let index = 0;
  while (index < tokens.length) {
    if (index > 0 && matchStateModifierAt(tokens, index)) {
      const prefix = index > segmentStartIndex ? sliceTokens(segmentStartIndex, index - 1) : null;
      if (prefix !== null && evaluate(prefix).ok) {
        phrases.push(prefix);
        return deferFrom(index, 'unsupported-property');
      }
      return deferFrom(segmentStartIndex, 'unsupported-property');
    }
    const propertyMatch = matchPropertyKeywordAt(tokens, index);
    const candidateMatch = matchBoundaryCandidateAt(tokens, index);
    let boundaryKind: 'property' | 'candidate' | null = null;
    let tokenCount = 0;
    if (propertyMatch !== null) {
      boundaryKind = 'property';
      tokenCount = propertyMatch.tokenCount;
    }
    if (
      candidateMatch !== null &&
      (candidateMatch.tokenCount > tokenCount ||
        (candidateMatch.tokenCount === tokenCount &&
          (propertyMatch === null ||
            candidateMatch.keyword.length >= propertyMatch.entry.keyword.length)))
    ) {
      boundaryKind = 'candidate';
      tokenCount = candidateMatch.tokenCount;
    }
    if (boundaryKind === 'property') {
      if (index > segmentStartIndex) {
        const segment = sliceTokens(segmentStartIndex, index - 1);
        if (segment !== null) {
          const result = evaluate(segment);
          if (
            !result.ok &&
            !(segmentStartsAtCandidate && isCleanCandidateSegment(tokens, segmentStartIndex, index))
          ) {
            return deferFrom(segmentStartIndex, result.failure.reason);
          }
          phrases.push(segment);
        }
      }
      segmentStartIndex = index;
      segmentStartsAtCandidate = false;
      index += tokenCount;
      continue;
    }
    if (boundaryKind === 'candidate') {
      if (index > segmentStartIndex && !isSizeAfterNumber(tokens, index)) {
        const prefix = sliceTokens(segmentStartIndex, index - 1);
        if (prefix !== null && evaluate(prefix).ok) {
          phrases.push(prefix);
          segmentStartIndex = index;
          segmentStartsAtCandidate = true;
        }
      }
      index += tokenCount;
      continue;
    }
    index += 1;
  }
  const tail = sliceTokens(segmentStartIndex, tokens.length - 1);
  if (tail !== null) {
    phrases.push(tail);
  }
  return { phrases: phrases.length > 0 ? phrases : [chunk], deferredTail: null };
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

type PropertyValue = { readonly property: InlinePreviewProperty; readonly value: string };

/** 말한 값만 낸다. 일부만 `border` 로 내면 빠진 값이 CSS 초기값이 되어 테두리가 사라진다. */
const parseBorderValue = (raw: string): ParseOutcome<readonly PropertyValue[]> => {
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
    const styleMatch =
      lookupOwn(BORDER_STYLE_KEYWORDS, lowered) ?? lookupOwn(BORDER_STYLE_KEYWORDS, token);
    if (styleMatch !== undefined) {
      if (style !== undefined) {
        return failValue('invalid-value');
      }
      style = styleMatch;
      continue;
    }
    const widthKeyword =
      lookupOwn(BORDER_WIDTH_KEYWORDS, lowered) ?? lookupOwn(BORDER_WIDTH_KEYWORDS, token);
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
  if (width !== undefined && style !== undefined && color !== undefined) {
    return ok([{ property: 'border', value: `${width} ${style} ${color}` }]);
  }
  if (style === 'none' && width === undefined && color === undefined) {
    return ok([{ property: 'border', value: style }]);
  }
  const declarations: PropertyValue[] = [];
  if (width !== undefined) {
    declarations.push({ property: 'border-width', value: width });
  }
  if (style !== undefined) {
    declarations.push({ property: 'border-style', value: style });
  }
  if (color !== undefined) {
    declarations.push({ property: 'border-color', value: color });
  }
  return ok(declarations);
};

const parseBorderWidthValue = (raw: string): ParseOutcome<string> => {
  const tokens = tokenizeSpaceOutsideParens(stripTrailingParticles(raw));
  if (tokens.length === 0 || tokens.length > 4) {
    return failValue(tokens.length === 0 ? 'unresolved-value' : 'invalid-value');
  }
  const parsed: string[] = [];
  for (const token of tokens) {
    const keyword =
      lookupOwn(BORDER_WIDTH_KEYWORDS, token.toLowerCase()) ??
      lookupOwn(BORDER_WIDTH_KEYWORDS, token);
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
    const keyword =
      lookupOwn(BORDER_STYLE_KEYWORDS, token.toLowerCase()) ??
      lookupOwn(BORDER_STYLE_KEYWORDS, token);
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
    lookupKoreanKeyword(FONT_SIZE_KEYWORDS, lowered) ??
    lookupKoreanKeyword(FONT_SIZE_KEYWORDS, normalizeLookupKey(value));
  if (sizeKeyword !== undefined) {
    return ok(sizeKeyword);
  }
  return parseLengthToken(value, 'font-size', { allowAuto: false, allowNegative: false });
};

const parseFontWeightValue = (raw: string): ParseOutcome<string> => {
  const compact = normalizeLookupKey(raw);
  const keyword = lookupKoreanKeyword(FONT_WEIGHT_KEYWORDS, compact);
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
  const keyword = lookupOwn(TEXT_ALIGN_KEYWORDS, compact);
  if (keyword === undefined) {
    return failValue('unresolved-value');
  }
  return ok(keyword);
};

const parseDisplayValue = (raw: string): ParseOutcome<string> => {
  const compact = normalizeLookupKey(raw);
  const keyword = lookupOwn(DISPLAY_KEYWORDS, compact);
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
    case 'border-radius': {
      const keyword = lookupKoreanKeyword(BORDER_RADIUS_KEYWORDS, normalizeLookupKey(value));
      if (keyword !== undefined) {
        return ok(keyword);
      }
      return parseMultiLengths(value, property, { allowAuto: false, allowNegative: false });
    }
    case 'padding':
      return parseMultiLengths(value, property, { allowAuto: false, allowNegative: false });
    case 'margin':
      return parseMultiLengths(value, property, { allowAuto: false, allowNegative: true });
    case 'width':
      return parseLengthToken(value, property, { allowAuto: true, allowNegative: false });
    case 'height':
      return parseLengthToken(value, property, { allowAuto: true, allowNegative: false });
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

/** 구절 하나가 선언 여러 개를 낼 수 있는 속성은 여기서 나눈다. */
const parseDeclarationsForProperty = (
  property: InlinePreviewProperty,
  rawValue: string,
): ParseOutcome<readonly PropertyValue[]> => {
  if (property === 'border') {
    return parseBorderValue(rawValue);
  }
  const outcome = parseValueForProperty(property, rawValue);
  return outcome.ok ? ok([{ property, value: outcome.value }]) : outcome;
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
  const compact = stripTrailingParticles(phrase).replace(/\s+/g, '');
  for (const keyword of Object.keys(DISPLAY_IMPLICIT_KEYWORDS)) {
    const compactKeyword = keyword.replace(/\s+/g, '');
    const normalizedCompact = compact.replace(/^(?:요소|이|그|해당)/u, '');
    if (normalizedCompact === compactKeyword) {
      return lookupOwn(DISPLAY_IMPLICIT_KEYWORDS, keyword) ?? null;
    }
  }
  return null;
};

const qualitativeImplicitDeclaration = (
  phrase: string,
): { readonly property: InlinePreviewProperty; readonly value: string } | null => {
  const compact = normalizeLookupKey(phrase);
  if (compact.length === 0) {
    return null;
  }
  const radius = lookupKoreanKeyword(BORDER_RADIUS_KEYWORDS, compact);
  if (radius !== undefined) {
    return { property: 'border-radius', value: radius };
  }
  const fontSize = lookupKoreanKeyword(QUALITATIVE_FONT_SIZE_KEYWORDS, compact);
  if (fontSize !== undefined) {
    return { property: 'font-size', value: fontSize };
  }
  const fontWeight = lookupKoreanKeyword(QUALITATIVE_FONT_WEIGHT_KEYWORDS, compact);
  if (fontWeight !== undefined) {
    return { property: 'font-weight', value: fontWeight };
  }
  return null;
};

const parseTextMultivalueFallback = (
  remainder: string,
): { readonly property: InlinePreviewProperty; readonly value: string } | null => {
  const value = stripTrailingParticles(remainder);
  const sizeKeyword =
    lookupKoreanKeyword(FONT_SIZE_KEYWORDS, value.toLowerCase()) ??
    lookupKoreanKeyword(FONT_SIZE_KEYWORDS, normalizeLookupKey(value));
  if (sizeKeyword !== undefined) {
    return { property: 'font-size', value: sizeKeyword };
  }
  if (/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)[a-zA-Z%]+$/.test(value)) {
    const lengthOutcome = parseLengthToken(value, 'font-size', {
      allowAuto: false,
      allowNegative: false,
    });
    if (lengthOutcome.ok) {
      return { property: 'font-size', value: lengthOutcome.value };
    }
  }
  const weightOutcome = parseFontWeightValue(value);
  if (weightOutcome.ok) {
    return { property: 'font-weight', value: weightOutcome.value };
  }
  return null;
};

type SinglePhraseResult =
  | { readonly ok: true; readonly declarations: readonly ParsedStyleDeclaration[] }
  | { readonly ok: false; readonly failure: StyleRequestFailure };

const evaluatePhrase = (phrase: string): SinglePhraseResult => {
  const failure = (reason: StyleRequestFailureReason, deferred: boolean): SinglePhraseResult => ({
    ok: false,
    failure: { input: phrase, reason, deferredToAgent: deferred },
  });
  /** 하나라도 안전 검증에 걸리면 구절 전체를 거부한다(일부만 적용하지 않는다). */
  const emit = (declarations: readonly PropertyValue[]): SinglePhraseResult =>
    declarations.every(({ property, value }) => validateSafePreviewDeclaration(property, value).ok)
      ? { ok: true, declarations: declarations.map((entry) => ({ ...entry, source: phrase })) }
      : failure('safety-rejected', false);

  const cssNotation = parseCssNotation(phrase);
  if (cssNotation !== null) {
    if (!INLINE_PREVIEW_PROPERTY_SET.has(cssNotation.property)) {
      return failure('safety-rejected', false);
    }
    const outcome = parseDeclarationsForProperty(
      cssNotation.property as InlinePreviewProperty,
      cssNotation.rawValue,
    );
    return outcome.ok ? emit(outcome.value) : failure(outcome.reason, false);
  }
  if (isRelativeOrAmbiguous(phrase) || hasSizeAfterNumber(phrase)) {
    return failure('relative-or-ambiguous', true);
  }
  if (matchesOutOfScope(phrase)) {
    return failure('unsupported-property', true);
  }
  const implicitDisplay = displayImplicitValue(phrase);
  if (implicitDisplay !== null) {
    return emit([{ property: 'display', value: implicitDisplay }]);
  }
  const implicitQualitative = qualitativeImplicitDeclaration(phrase);
  if (implicitQualitative !== null) {
    return emit([implicitQualitative]);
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
      return failure('unresolved-value', true);
    }
    const outcome = parseDeclarationsForProperty(matchedEntry.property, remainder);
    if (!outcome.ok) {
      if (
        matchedEntry.property === 'color' &&
        TEXT_MULTIVALUE_KEYWORDS.has(matchedEntry.keyword)
      ) {
        const fallback = parseTextMultivalueFallback(remainder);
        if (fallback !== null) {
          return emit([fallback]);
        }
      }
      return failure(outcome.reason, outcome.reason === 'unresolved-value');
    }
    return emit(outcome.value);
  }
  const asciiToken = /^([A-Za-z][A-Za-z0-9-]*)\s+/u.exec(phrase);
  if (asciiToken !== null) {
    const token = (asciiToken[1] ?? '').toLowerCase();
    if (!CSS_NAMED_COLORS.has(token) && !lookupOwn(KOREAN_COLOR_KEYWORDS, token)) {
      return failure('unsupported-property', true);
    }
  }
  return failure('unresolved-value', true);
};

export function parseStyleRequest(input: string): StyleRequestParseResult {
  if (hasDangerousSyntax(input.replace(/[\r\n]/g, ' '))) {
    return {
      declarations: [],
      failures: [{ input: input.trim(), reason: 'safety-rejected', deferredToAgent: false }],
    };
  }
  const declarations: ParsedStyleDeclaration[] = [];
  const failures: StyleRequestFailure[] = [];
  const candidates: ParsedStyleDeclaration[] = [];
  const phraseCache = new Map<string, SinglePhraseResult>();
  const evaluateCached = (phrase: string): SinglePhraseResult => {
    const cached = phraseCache.get(phrase);
    if (cached !== undefined) {
      return cached;
    }
    const result = evaluatePhrase(phrase);
    phraseCache.set(phrase, result);
    return result;
  };
  const consumePhrase = (phrase: string): SinglePhraseResult => {
    const result = evaluateCached(phrase);
    phraseCache.delete(phrase);
    return result;
  };

  for (const chunk of splitTopLevel(input)) {
    const { phrases, deferredTail } =
      parseCssNotation(chunk) === null
        ? splitPropertyPhrases(chunk, evaluateCached)
        : { phrases: [chunk], deferredTail: null };
    for (const phrase of phrases) {
      const result = consumePhrase(phrase);
      if (result.ok) {
        candidates.push(...result.declarations);
      } else {
        failures.push(result.failure);
      }
    }
    if (deferredTail !== null) {
      failures.push({ ...deferredTail, deferredToAgent: true });
    }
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
