import { validateSafePreviewDeclaration, validateStylePreviewDeclaration } from '@csspicker/shared';
import type { CssVariableEntry, LlmProviderId, StylePreviewErrorCode } from '@csspicker/shared';
import { layoutIntentKey, type LayoutIntent } from '../layout/layout-intent';
import { parseLayoutPhrase } from '../layout/parse-layout';
import type { InlineStyleLayoutResult, InlineStyleLlmResult } from '../messages/types';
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
  isAllowedLocalValue,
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
import {
  COLOR_JOIN_PATTERN,
  CONNECTIVE_PATTERN,
  cutPiece,
  normalizeInput,
  originalOf,
  resolveNegation,
  SCOPE_PATTERN,
  splitPiece,
  SYMBOL_PATTERN,
  type Piece,
  type PropertyOutline,
} from './normalize-request';
import { parseCommonPhrase } from './parse-common';
import { parseScopedRequest } from './parse-scoped-request';
import { DIRECTION_PATTERN, rewritePhrase, stripPolite } from './rewrite-phrase';
import type { RequestState } from './state-phrases';
import {
  styleChoiceKey,
  type OpenStyleChoice,
  type ParsedStructuredRequest,
  type StyleRequestChoice,
  type UnsourcedChoice,
} from './style-choice';
import { resolveTokenName, tokenHintFor, type TokenNameResult } from './token-names';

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
  'state-unclear',
  'condition-unclear',
  'transition-alone',
  'token-not-found',
  'not-color',
] as const;

export type StyleRequestFailureReason = (typeof STYLE_REQUEST_FAILURE_REASONS)[number];

export type ParsedStyleDeclaration = {
  readonly property: string;
  readonly value: string;
  readonly source: string;
  /** INT-20261225-011034 — 값을 쓸 상태. 없으면 기본 상태다. */
  readonly state?: RequestState;
  /** INT-20261225-011039 — 값이 변수일 때 선택한 요소에서 계산한 색. */
  readonly tokenValue?: string;
  /** INT-20261225-011031 — 배치 의도. 해석하는 동안만 선언 자리를 차지하고 결과에서는 layoutIntents 로 뺀다. */
  readonly intent?: LayoutIntent;
  /** INT-20261225-011032 — 이 말에서 고르게 할 것. 결과에서는 choices 로 뺀다. */
  readonly choice?: UnsourcedChoice;
};

export type StyleRequestFailure = {
  readonly input: string;
  readonly reason: StyleRequestFailureReason;
  readonly deferredToAgent: boolean;
  /** 상태·조건에 걸린 말이라 AI 미리보기에 보내지 않는다. */
  readonly isScoped?: boolean;
  /** 이유별 공통 안내 대신 보여 줄 안내. */
  readonly hint?: string;
};

export type StyleRequestParseResult = {
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
  readonly layoutIntents?: readonly LayoutIntent[];
  readonly choices?: readonly StyleRequestChoice[];
  /** INT-20261225-011034 — 미리보지 않고 확정하면 전달하는 화면 크기·위치 요청. */
  readonly structured?: readonly ParsedStructuredRequest[];
  /** 상태·조건·위치를 뺀 문장. AI 에는 이것만 보낸다. 없으면 입력 전체다. */
  readonly aiText?: string;
  /** `평소에는`·`부드럽게 바뀌게` 처럼 기본 상태를 콕 집어 말했다. */
  readonly saysDefault?: boolean;
};

export const STYLE_REQUEST_PREVIEW_STATUSES = [
  'idle',
  'applied',
  'partial',
  'failed',
  'detached',
  'ambiguous',
  /** 미리보기 없이 확정하면 전달할 요청만 있다. */
  'deferred',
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
  readonly layout?: InlineStyleLayoutResult;
  readonly parentChildCount?: number;
  /** 고르기 버튼과 지금까지 고른 답. */
  readonly choices?: readonly OpenStyleChoice[];
  readonly notes?: readonly string[];
  /** 확정하면 저장할 화면 크기·위치 요청 수. */
  readonly pendingRequests?: number;
  /** 확정을 눌렀지만 고친 문장을 먼저 보여 주느라 아직 저장하지 않았다. */
  readonly isUnsaved?: boolean;
  /** INT-20261225-011040 — 앞 요청 이어받기의 안내나 결과. */
  readonly followUp?: string;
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
    (entry) => entry.property === 'text-align' && matchesKeywordAtStart(phrase, entry.keyword),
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

const PROPERTY_KEYWORD_TOKENS = PROPERTY_KEYWORDS.map((entry) => {
  const keywordTokens = entry.keyword.trim().split(/\s+/u);
  return { entry, keywordTokens, firstPart: (keywordTokens[0] ?? '').toLowerCase() };
});

/** 마지막 말은 앞부분만, 그 앞의 말은 모두 같아야 한다. */
const matchesPartsAt = (
  tokens: readonly SpaceToken[],
  index: number,
  parts: readonly string[],
): boolean =>
  index + parts.length <= tokens.length &&
  parts.every((part, offset) => {
    const text = stripTokenTrailingPunctuation(tokens[index + offset]?.text ?? '');
    return offset === parts.length - 1
      ? matchesTokenPrefix(text, part)
      : text.toLowerCase() === part.toLowerCase();
  });

const matchPropertyKeywordAt = (
  tokens: readonly SpaceToken[],
  index: number,
): PropertyKeywordMatch | null => {
  const first = stripTokenTrailingPunctuation(tokens[index]?.text ?? '').toLowerCase();
  for (const { entry, keywordTokens, firstPart } of PROPERTY_KEYWORD_TOKENS) {
    if (first.startsWith(firstPart) && matchesPartsAt(tokens, index, keywordTokens)) {
      return { entry, tokenCount: keywordTokens.length };
    }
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
): BoundaryCandidateKeyword | null =>
  candidates.find(({ parts }) => matchesPartsAt(tokens, index, parts)) ?? null;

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
  readonly hint?: string;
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
    hint?: string,
  ): SplitPropertyPhrasesResult => {
    const input = sliceTokens(startIndex, tokens.length - 1);
    const tail = { reason, ...(hint === undefined ? {} : { hint }) };
    return { phrases, deferredTail: input === null ? null : { input, ...tail } };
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
            const { reason, hint } = result.failure;
            return deferFrom(
              segmentStartIndex,
              reason,
              reason === 'token-not-found' ? hint : undefined,
            );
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
const parseBorderValue = (
  raw: string,
  colorOf: (value: string) => string | null = parseColorValue,
): ParseOutcome<readonly PropertyValue[]> => {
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
    const parsedColor = colorOf(colorTokens.join(' '));
    if (parsedColor === null) {
      return failValue('unresolved-value');
    }
    color = parsedColor;
  }
  if (width === undefined && style === undefined && color === undefined) {
    return failValue('unresolved-value');
  }
  // 변수가 색이 아니면 단축 속성 전체가 무효가 되므로 나눠서 낸다.
  const isVariable = color?.startsWith('var(') === true;
  if (width !== undefined && style !== undefined && color !== undefined && !isVariable) {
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

const parseKeywordValue = (
  keywords: Readonly<Record<string, string>>,
  raw: string,
): ParseOutcome<string> => {
  const keyword = lookupOwn(keywords, normalizeLookupKey(raw));
  return keyword === undefined ? failValue('unresolved-value') : ok(keyword);
};

const parseOpacityValue = (raw: string): ParseOutcome<string> => {
  const value = stripTrailingParticles(raw);
  const isPercent = value.endsWith('%');
  const numeric = isPercent ? value.slice(0, -1).trim() : value;
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(numeric)) {
    return failValue(isPercent ? 'invalid-value' : 'unresolved-value');
  }
  const number = Number(numeric);
  if (number < 0 || number > (isPercent ? 100 : 1)) {
    return failValue('invalid-value');
  }
  return ok(`${numeric.replace('+', '')}${isPercent ? '%' : ''}`);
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
  const [, space, side] = /^(padding|margin)-(.*)$/.exec(property) ?? [];
  if (space !== undefined && side !== undefined) {
    const isMargin = space === 'margin';
    return parseLengthToken(value, space, { allowAuto: isMargin, allowNegative: isMargin });
  }
  switch (property) {
    case 'max-width':
      return /^(?:none|없음)$/i.test(value)
        ? ok('none')
        : parseLengthToken(value, property, { allowAuto: false, allowNegative: false });
    case 'line-height': {
      if (!(Number.parseFloat(value) > 0)) {
        return failValue(/\d/.test(value) ? 'invalid-value' : 'unresolved-value');
      }
      const outcome = parseLengthToken(value, property, { allowAuto: false, allowNegative: false });
      // 단위 없는 수는 배수다. 길이로 읽으며 붙은 px 를 뗀다.
      return outcome.ok && !/[a-z%]/i.test(value) ? ok(outcome.value.slice(0, -2)) : outcome;
    }
    case 'letter-spacing':
      return /[a-z]$/i.test(value)
        ? parseLengthToken(value, property, { allowAuto: false, allowNegative: true })
        : failValue('invalid-value');
    case 'white-space':
      return value === 'nowrap' ? ok(value) : failValue('invalid-value');
    case 'overflow':
    case 'text-overflow':
    case 'text-decoration':
    case 'object-fit':
      return isAllowedLocalValue(property, value) ? ok(value) : failValue('invalid-value');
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
      return parseKeywordValue(TEXT_ALIGN_KEYWORDS, value);
    case 'box-shadow':
      return parseBoxShadowValue(value);
    case 'opacity':
      return parseOpacityValue(value);
    case 'display':
      return parseKeywordValue(DISPLAY_KEYWORDS, value);
    default:
      return isAllowedLocalValue(property, value) &&
        validateStylePreviewDeclaration(property, value).ok
        ? ok(value)
        : failValue('invalid-value');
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
  const match = /^(--[A-Za-z0-9_-]+|[A-Za-z][A-Za-z0-9-]*)\s*:\s*(.*)$/u.exec(phrase);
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

const SPACING_PATTERN = /^(?:줄 ?[간높]|자간|글[자씨] ?간격|line-height|letter-spacing)/i;
const SPACING_HINT = '"줄간격 1.8", "자간 2px"처럼 숫자로 적어 주세요';

/** 화면에서 모은 변수. 없으면 토큰 이름을 찾지 않는다. */
export type Variables = readonly CssVariableEntry[] | undefined;

const COLOR_LABELS = {
  'background-color': '배경색',
  color: '글자색',
  'border-color': '테두리색',
} as const;

type ColorProperty = keyof typeof COLOR_LABELS;

/** 해석하기 전의 토큰 고르기가 차지하는 자리. 뒤에 바꿀 속성을 붙인다. */
const TOKEN_CHOICE = 'choice:token:';

const withoutTokenChoice = (property: string): string => property.replace(TOKEN_CHOICE, '');

const tokenOf = (raw: string, variables: Variables): TokenNameResult =>
  variables === undefined
    ? { kind: 'none' }
    : resolveTokenName(stripTrailingParticles(stripPolite(raw)), variables);

/** 속성 없이도 색 이야기인 것이 분명한 말. */
const saysColor = (text: string): boolean => /색|컬러|--/u.test(text);

type TokenPhrase = {
  /** 속성을 말하지 않았으면 null. */
  readonly property: ColorProperty | null;
  readonly token: Exclude<TokenNameResult, { readonly kind: 'none' }>;
  /** 함께 말한 테두리 두께·모양. */
  readonly others: readonly PropertyValue[];
};

/** INT-20261225-011039 — 색 자리에 변수 이름을 말한 구절. 기존 해석이 아는 값이면 null. */
const tokenPhraseOf = (phrase: string, variables: Variables): TokenPhrase | null => {
  if (variables === undefined) {
    return null;
  }
  const notation = parseCssNotation(phrase);
  const entry =
    notation === null
      ? PROPERTY_KEYWORDS.find(({ keyword }) => matchesKeywordAtStart(phrase, keyword))
      : undefined;
  const property = notation?.property ?? entry?.property;
  const raw =
    notation?.rawValue ??
    (entry === undefined ? phrase : stripLeadingParticles(phrase.slice(entry.keyword.length)));
  if (property === 'border') {
    if (parseBorderValue(raw).ok) {
      return null;
    }
    const tokens: TokenNameResult[] = [];
    const outcome = parseBorderValue(stripPolite(raw), (color) => {
      tokens.push(tokenOf(color, variables));
      return 'var()';
    });
    const [token] = tokens;
    return outcome.ok && token !== undefined && token.kind !== 'none'
      ? {
          property: 'border-color',
          token,
          others: outcome.value.filter((item) => item.property !== 'border-color'),
        }
      : null;
  }
  const isColorProperty = property !== undefined && Object.hasOwn(COLOR_LABELS, property);
  const isKnown =
    isColorProperty &&
    (parseValueForProperty(property as ColorProperty, raw).ok ||
      (property === 'color' && parseTextMultivalueFallback(raw) !== null));
  // `글자 강조해줘` 의 `강조` 는 색 이름이 아닐 수 있다.
  if (
    isKnown ||
    !(property === undefined || /^강조/u.test(raw) ? saysColor(phrase) : isColorProperty)
  ) {
    return null;
  }
  const token = tokenOf(raw, variables);
  return token.kind === 'none'
    ? null
    : { property: isColorProperty ? (property as ColorProperty) : null, token, others: [] };
};

const tokenChoiceOf = (
  { property, others }: TokenPhrase,
  names: readonly string[],
): UnsourcedChoice => {
  const properties =
    property === null ? (Object.keys(COLOR_LABELS) as ColorProperty[]) : [property];
  return {
    kind: 'options',
    label: property === null ? '어디에 쓸까요?' : `${COLOR_LABELS[property]} 변수 고르기`,
    ...(property === null ? {} : { property }),
    options: properties.flatMap((target) =>
      names.map((name) => ({
        label: `${COLOR_LABELS[target]} ${name}`,
        effect: {
          type: 'declare' as const,
          declarations: [...others, { property: target, value: `var(${name})` }],
        },
      })),
    ),
  };
};

const evaluatePhrase = (phrase: string, variables: Variables): SinglePhraseResult => {
  const failure = (
    reason: StyleRequestFailureReason,
    deferred: boolean,
    hint = SPACING_PATTERN.test(phrase) ? SPACING_HINT : undefined,
  ): SinglePhraseResult => ({
    ok: false,
    failure: {
      input: phrase,
      reason,
      deferredToAgent: deferred,
      ...(hint === undefined ? {} : { hint }),
    },
  });
  /** 하나라도 안전 검증에 걸리면 구절 전체를 거부한다(일부만 적용하지 않는다). */
  const emit = (declarations: readonly PropertyValue[]): SinglePhraseResult =>
    declarations.every(({ property, value }) => validateSafePreviewDeclaration(property, value).ok)
      ? {
          ok: true,
          declarations: declarations.map((entry) => ({
            ...entry,
            source: phrase,
            // 수치 없이 말한 `둥글게` 는 적용하고 정도도 고르게 한다.
            ...(entry.property === 'border-radius' && entry.value === '8px' && !/\d/.test(phrase)
              ? { choice: { kind: 'level', target: 'radius' } as const }
              : {}),
          })),
        }
      : failure('safety-rejected', false);

  const readToken = (): SinglePhraseResult | null => {
    const found = tokenPhraseOf(phrase, variables);
    if (found === null || variables === undefined) {
      return null;
    }
    const { property, token, others } = found;
    if (token.kind === 'not-found') {
      return failure('token-not-found', false, tokenHintFor(token.spoken, variables));
    }
    const [name = '', ...rest] = token.names;
    if (property !== null && rest.length === 0) {
      return emit([...others, { property, value: `var(${name})` }]);
    }
    const choice = tokenChoiceOf(found, token.names);
    const value = JSON.stringify(choice);
    const place = `${TOKEN_CHOICE}${property ?? ''}`;
    return { ok: true, declarations: [{ property: place, value, source: phrase, choice }] };
  };

  const cssNotation = parseCssNotation(phrase);
  if (cssNotation !== null) {
    if (
      !INLINE_PREVIEW_PROPERTY_SET.has(cssNotation.property) ||
      cssNotation.property === 'background-image'
    ) {
      return failure('safety-rejected', false);
    }
    const outcome = parseDeclarationsForProperty(
      cssNotation.property as InlinePreviewProperty,
      cssNotation.rawValue,
    );
    return outcome.ok ? emit(outcome.value) : (readToken() ?? failure(outcome.reason, false));
  }
  const common = parseCommonPhrase(
    phrase,
    (property, raw) => {
      const outcome = parseValueForProperty(property, raw);
      return outcome.ok ? outcome.value : null;
    },
    parseColorValue,
  );
  if (common !== null) {
    if ('hint' in common) {
      return failure('unsupported-property', true, common.hint);
    }
    if ('css' in common) {
      return emit(common.css.map(([property, value]) => ({ property, value })));
    }
    const { choice } = common;
    const value = JSON.stringify(choice);
    return {
      ok: true,
      declarations: [{ property: styleChoiceKey(choice), value, source: phrase, choice }],
    };
  }
  const layout = parseLayoutPhrase(phrase);
  if (layout !== null && 'choice' in layout) {
    const { choice } = layout;
    // 같은 줄바꿈을 다르게 말한 요청과 하나로 합쳐지게 의도와 같은 자리를 쓴다.
    const value = JSON.stringify(choice);
    return { ok: true, declarations: [{ property: 'layout:wrap', value, source: phrase, choice }] };
  }
  if (layout !== null && 'intent' in layout) {
    const intent = { ...layout.intent, source: phrase };
    const property = `layout:${layoutIntentKey(intent)}`;
    // 값이 다른 같은 배치를 충돌로 볼 수 있게 의도를 값으로 둔다.
    const value = JSON.stringify(layout.intent);
    return { ok: true, declarations: [{ property, value, source: phrase, intent }] };
  }
  if (layout !== null) {
    const { reason, hint } = layout;
    return {
      ok: false,
      failure: {
        input: phrase,
        reason,
        deferredToAgent: reason !== 'invalid-value',
        ...(hint === undefined ? {} : { hint }),
      },
    };
  }
  const token = readToken();
  if (token !== null) {
    return token;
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
      if (matchedEntry.property === 'color' && TEXT_MULTIVALUE_KEYWORDS.has(matchedEntry.keyword)) {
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
    const word = (asciiToken[1] ?? '').toLowerCase();
    if (!CSS_NAMED_COLORS.has(word) && !lookupOwn(KOREAN_COLOR_KEYWORDS, word)) {
      return failure('unsupported-property', true);
    }
  }
  return failure('unresolved-value', true);
};

const TEXT_PROPERTIES: ReadonlySet<string> = new Set([
  'color',
  'font-size',
  'font-weight',
  'text-align',
]);

/** `모서리 20px로 둥글게` 의 `둥글게` 는 앞에서 말한 수치를 꾸미는 말이라 기본값으로 덮지 않는다. */
const isModifierOfPrevious = (
  phrase: string,
  previous: ParsedStyleDeclaration | undefined,
): boolean => {
  const preset = qualitativeImplicitDeclaration(phrase);
  return (
    preset !== null &&
    preset.property === previous?.property &&
    (preset.value === '8px' || preset.value === 'bold') &&
    /\d/u.test(previous.source) &&
    !/^0(?:\D|$)/u.test(previous.value)
  );
};

/** 앞 구절을 해석하지 못했다는 표시. 뒤의 단독 `크게`·`색은` 이 무엇을 가리키는지 알 수 없다. */
const UNKNOWN_PROPERTY = '';

type ChunkResult = {
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
  /** 마지막으로 말한 속성. 다음 구절의 단독 `크게`·`색은` 이 무엇을 가리키는지 정한다. */
  readonly lastProperty: string | null;
  /** 해석하지 못한 구절. */
  readonly unknown: readonly string[];
};

const isColor = (value: string): boolean => parseColorValue(value) !== null;

const isToken = (value: string, variables: Variables): boolean =>
  saysColor(value) && tokenOf(value, variables).kind !== 'none';

const rewrite = (text: string, variables: Variables): string =>
  rewritePhrase(
    text,
    (value) => (!value.includes(' ') && isColor(value)) || isToken(value, variables),
  );

const outlineProperties = (text: string, variables: Variables): PropertyOutline => {
  const phrase = rewrite(text, variables);
  const tokens = tokenizeSpaceOutsideParensWithOffsets(phrase);
  let count = 0;
  let index = 0;
  while (index < tokens.length) {
    const match = matchPropertyKeywordAt(tokens, index);
    count += match === null ? 0 : 1;
    index += match?.tokenCount ?? 1;
  }
  const leading =
    PROPERTY_KEYWORDS.find((entry) => matchesKeywordAtStart(phrase, entry.keyword))?.keyword ??
    null;
  const value = leading === null ? '' : stripLeadingParticles(phrase.slice(leading.length));
  // `메인 색` 은 띄어 써도 값 하나다.
  const isOne = isToken(value, variables);
  return { leading, value: isOne ? value.replace(/\s+/gu, '') : value, count };
};

const lastWords = (text: string, count: number): string[] =>
  text.slice(-60).trim().split(/\s+/u).slice(-count);

const endsWithProperty = (text: string, variables: Variables): boolean => {
  const words = lastWords(text, 3);
  // 대부분 마지막 한 단어로 정해지므로 짧은 쪽부터 본다.
  return words.some((_word, index) => {
    const { leading, value } = outlineProperties(words.slice(-1 - index).join(' '), variables);
    return leading !== null && value.length === 0;
  });
};

const isColorJoin = (before: string, after: string, variables: Variables): boolean =>
  (isColor(lastWords(before, 1).join('')) ||
    [1, 2, 3].some((count) => isToken(lastWords(before, count).join(' '), variables))) &&
  outlineProperties(lastWords(before, 5).join(' '), variables).count > 0 &&
  outlineProperties(after.slice(0, 60), variables).leading !== null;

/** 테두리 수치 바로 뒤의 `굵게` 는 수치를 꾸미는 말이다. 사이에 다른 속성이 있으면 그 속성의 말이라 둔다. */
const dropBorderEmphasis = (text: string): string =>
  text.replace(
    /(테두리.*? [\d.]+[a-z]*로?) (?:두껍|굵|얇)게(?!\S| [\d.])/u,
    (match, border: string) => (outlineProperties(border, undefined).count === 1 ? border : match),
  );

/** 앞뒤 조각에도 걸리는 조건·부정이 남았는지. */
const isScoped = (phrases: readonly string[]): boolean =>
  phrases.some((phrase) => SCOPE_PATTERN.test(phrase));

const readPhrase = (text: string, variables: Variables): SinglePhraseResult =>
  evaluatePhrase(rewrite(text, variables), variables);

/** 모두 해석되는 말이 바꾸는 속성. 색만 있으면 빈 문자열, 모르는 말이면 null. */
const propertyOf = (text: string, variables: Variables): string | null => {
  const result = readPhrase(text, variables);
  if (result.ok) {
    return withoutTokenChoice(result.declarations[0]?.property ?? '');
  }
  const token = tokenPhraseOf(rewrite(text, variables), variables);
  return token !== null ? (token.property ?? '') : isColor(text) ? '' : null;
};

const isLayout = (text: string): boolean => {
  const layout = parseLayoutPhrase(text);
  return layout !== null && !('reason' in layout);
};

/** 속성 앞의 모르는 말은 대상·조건일 수 있다. 방향은 그 조각에만 걸린다. */
const hasLeadingQualifier = (text: string, variables: Variables): boolean => {
  const { leading, count } = outlineProperties(text, variables);
  return leading === null && count > 0 && !DIRECTION_PATTERN.test(text);
};

/**
 * 아는 말과 모르는 말이 섞인 구절인지. 모르는 말이 부정·조건·대상이면 다른 조각에도 걸린다
 * (`제목은 글자색 빨강으로 하고 배경 파랑`, `… 글자 흰색 둘 다 별로`).
 */
const isEntangled = (phrase: string, variables: Variables): boolean => {
  const evaluates = (words: readonly string[]): boolean =>
    readPhrase(words.join(' ').replace(/[은는이가을를도]$/u, ''), variables).ok;
  const words = phrase.split(/\s+/u);
  const skipsLead =
    outlineProperties(phrase, variables).leading === null && !DIRECTION_PATTERN.test(phrase);
  return words.some(
    (_word, index) =>
      index > 0 &&
      (evaluates(words.slice(0, index)) || (skipsLead && evaluates(words.slice(index)))),
  );
};

/** 한 요청 안의 서로 다른 대상이 둘 이상이면 대상 이름을 뗄 수 없다. */
const hasManyTargets = (parts: readonly Piece[], variables: Variables): boolean => {
  const names = new Set<string>();
  for (const { text } of parts) {
    const found =
      text.match(/버튼|카드|박스(?!\s*[그쉐])|영역|제목|본문|이미지|아이콘|링크|메뉴/gu) ?? [];
    for (const name of found) {
      names.add(name);
    }
    if (
      found.length === 0 &&
      !isColor(text.split(' ')[0] ?? '') &&
      hasLeadingQualifier(text, variables)
    ) {
      names.add('');
    }
  }
  return names.size > 1;
};

/** 같은 속성(`border` 는 세부 속성 포함)에 다른 값을 두 번 말해 앞 값이 버려지는지. */
const hasConflict = (declarations: readonly ParsedStyleDeclaration[]): boolean =>
  declarations.some((left, index) =>
    declarations
      .slice(index + 1)
      .some(
        (right) =>
          left.value !== right.value &&
          (left.property === right.property ||
            /^border(?: border-[wsc]|-[wsc]\w+ border$)/u.test(
              `${left.property} ${right.property}`,
            )),
      ),
  );

const missingTokenOf = ({ failures }: ChunkResult): StyleRequestFailure | undefined =>
  failures.find(({ reason }) => reason === 'token-not-found');

const isBetter = (next: ChunkResult, base: ChunkResult): boolean =>
  next.failures.length < base.failures.length ||
  (next.failures.length === base.failures.length &&
    (next.declarations.length > base.declarations.length ||
      // 같은 실패라도 못 찾은 변수를 알려 주는 쪽을 쓴다.
      (next.declarations.length === base.declarations.length &&
        missingTokenOf(next) !== undefined &&
        missingTokenOf(base) === undefined)));

/** 나눈 결과는 원래 글의 부분 문자열이고 순서도 같다. */
const locate = (source: Piece, parts: readonly string[]): Piece[] => {
  let cursor = 0;
  return parts.map((part) => {
    const at = Math.max(source.text.indexOf(part, cursor), cursor);
    cursor = at + part.length;
    return cutPiece(source, at, cursor);
  });
};

export type StyleRequestParseOptions = {
  /** 선택한 요소에서 모은 CSS 변수. 주지 않으면 변수 이름을 해석하지 않는다. */
  readonly cssVariables?: Variables;
};

export function parseStyleRequest(
  input: string,
  { cssVariables }: StyleRequestParseOptions = {},
): StyleRequestParseResult {
  const normalized = normalizeInput(input);
  if (hasDangerousSyntax(normalized.replace(/[\r\n]/g, ' '))) {
    return {
      declarations: [],
      failures: [{ input: input.trim(), reason: 'safety-rejected', deferredToAgent: false }],
    };
  }
  const chunks = locate({ at: 0, text: normalized }, splitTopLevel(normalized));
  return (
    parseScopedRequest(input, normalized, chunks, (text) => parsePlain(text, cssVariables)) ??
    parseChunks(input, normalized, chunks, cssVariables)
  );
}

/** 상태·조건이 없는 글. 안전 검증은 문장 전체에 이미 했다. */
const parsePlain = (text: string, variables: Variables): StyleRequestParseResult =>
  parseChunks(text, text, locate({ at: 0, text }, splitTopLevel(text)), variables);

function parseChunks(
  input: string,
  normalized: string,
  chunks: readonly Piece[],
  variables: Variables,
): StyleRequestParseResult {
  const outline = (text: string): PropertyOutline => outlineProperties(text, variables);
  const phraseCache = new Map<string, SinglePhraseResult>();
  const evaluateCached = (phrase: string): SinglePhraseResult => {
    const cached = phraseCache.get(phrase);
    if (cached !== undefined) {
      return cached;
    }
    // 긴 공백에서 정규식이 느려지지 않게 한 칸으로 줄여 해석한다.
    const result = evaluatePhrase(phrase.replace(/\s+/gu, ' '), variables);
    phraseCache.set(phrase, result);
    return result;
  };

  const failWhole = (source: Piece): ChunkResult => ({
    declarations: [],
    failures: [
      { input: originalOf(source, input), reason: 'unresolved-value', deferredToAgent: true },
    ],
    lastProperty: UNKNOWN_PROPERTY,
    unknown: [],
  });

  /** `isWide` 는 넓힌 해석인지. 이때 테두리 이야기에 이어진 `굵게` 는 글자가 아니라 테두리 두께다. */
  const runChunk = (
    chunk: Piece,
    previousProperty: string | null,
    isWide: boolean,
  ): ChunkResult => {
    const chunkDeclarations: ParsedStyleDeclaration[] = [];
    const chunkFailures: StyleRequestFailure[] = [];
    const unknown: string[] = [];
    let lastProperty = previousProperty;
    const whole = { phrases: [chunk.text], deferredTail: null };
    const hasGradient = chunk.text.includes('그라데이션');
    const split =
      parseCssNotation(chunk.text) === null &&
      // `배경 파란색 그라데이션` 을 배경색과 그라데이션으로 나누지 않는다.
      !(hasGradient && evaluateCached(chunk.text).ok) &&
      // `글자색 기본 글자색` 처럼 변수 이름에 속성 이름이 들어 있을 수 있다.
      tokenPhraseOf(chunk.text, variables) === null
        ? splitPropertyPhrases(chunk.text, evaluateCached)
        : whole;
    // 변수로는 그라데이션을 만들지 못하므로 `배경 메인 색` 만 칠하지 않는다.
    const { phrases, deferredTail } =
      hasGradient && split.phrases.some((phrase) => tokenPhraseOf(phrase, variables) !== null)
        ? whole
        : split;
    const originals = locate(
      chunk,
      deferredTail === null ? phrases : [...phrases, deferredTail.input],
    ).map((part) => originalOf(part, input));
    for (const [index, phrase] of phrases.entries()) {
      const source = originals[index] ?? phrase;
      const result = evaluateCached(phrase);
      if (!result.ok) {
        chunkFailures.push({ ...result.failure, input: source });
        unknown.push(phrase);
        lastProperty = UNKNOWN_PROPERTY;
        continue;
      }
      // `배경 파란색 크게` 의 `크게` 는 글자 크기라고 볼 근거가 없다(FR-12).
      if (
        lastProperty !== null &&
        !TEXT_PROPERTIES.has(lastProperty) &&
        qualitativeImplicitDeclaration(phrase)?.property === 'font-size'
      ) {
        chunkFailures.push({
          input: source,
          reason: 'relative-or-ambiguous',
          deferredToAgent: true,
        });
        continue;
      }
      const isBorder = /^border(?!-r)/u.test(lastProperty ?? '');
      // `볼드` 는 글자에만 쓰는 말이라 테두리 두께로 읽지 않는다.
      const values =
        isWide && isBorder && /^굵\S*$/u.test(phrase)
          ? [{ property: 'border-width', value: 'thick' }]
          : result.declarations;
      if (isModifierOfPrevious(phrase, chunkDeclarations.at(-1))) {
        continue;
      }
      // `글자가 작은데 크게` 의 앞말은 요청이 아니라 지금 상태다.
      if (/데$/u.test(phrases[index - 1] ?? '')) {
        const last = chunkDeclarations.at(-1);
        if (values.some((entry) => entry.property === last?.property)) {
          chunkDeclarations.pop();
        }
      }
      chunkDeclarations.push(...values.map((entry) => ({ ...entry, source })));
      const last = values.at(-1);
      const nextProperty = last === undefined ? lastProperty : withoutTokenChoice(last.property);
      lastProperty = isBorder && nextProperty === 'border-radius' ? lastProperty : nextProperty;
    }
    if (deferredTail !== null) {
      chunkFailures.push({
        ...deferredTail,
        input: originals.at(-1) ?? deferredTail.input,
        deferredToAgent: deferredTail.reason !== 'token-not-found',
      });
      unknown.push(deferredTail.input);
      lastProperty = UNKNOWN_PROPERTY;
    }
    return { declarations: chunkDeclarations, failures: chunkFailures, lastProperty, unknown };
  };

  /** 나눈 조각 하나를 해석한다. 실패가 남을 때만 평소 말투를 사전 표현으로 바꿔 비교한다. */
  const runPart = (part: Piece, previousProperty: string | null): ChunkResult => {
    const plain = dropBorderEmphasis(part.text);
    const base = runChunk(part, previousProperty, true);
    if (base.failures.length === 0 && plain === part.text) {
      return base;
    }
    const phrase = dropBorderEmphasis(rewrite(plain, variables));
    const text = TEXT_PROPERTIES.has(previousProperty ?? '')
      ? phrase.replace(/^색상?(?=[은을는\s])/u, '글자색')
      : phrase;
    const next = runChunk({ at: part.at, text }, previousProperty, true);
    // 화면에 되보일 수 있는 문구에는 바꿔 읽은 말이 아니라 입력한 말을 남긴다.
    const source = originalOf(part, input);
    return isBetter(next, base) || plain !== part.text
      ? {
          ...next,
          declarations: next.declarations.map((entry) => ({ ...entry, source })),
          failures: next.failures.map((failure) => ({ ...failure, input: source })),
        }
      : base;
  };

  const manyTargets = hasManyTargets(
    chunks.flatMap((chunk) => splitPiece(chunk, CONNECTIVE_PATTERN)),
    variables,
  );
  let isExtended = false;

  /** 기존 해석을 먼저 쓰고, 실패가 남을 때만 나누고 바꿔 읽은 해석을 비교한다(FR-1). */
  const resolveChunk = (raw: Piece, previousProperty: string | null): ChunkResult => {
    const base = runChunk(raw, previousProperty, isExtended);
    if (
      base.unknown.length === 0 ||
      parseCssNotation(raw.text) !== null ||
      hasStateModifier(raw.text)
    ) {
      return base;
    }
    const rejected = base.declarations.length === 0 ? base : failWhole(raw);
    if (manyTargets) {
      return isScoped(base.unknown) ? rejected : base;
    }
    // 속성 이름 바로 뒤의 `=`·`→` 는 값을 잇는 표시다. 그 밖에는 뜻을 몰라 그대로 둔다.
    const text = raw.text.replace(/[=→]/gu, (mark, at: number) =>
      endsWithProperty(raw.text.slice(0, at), variables) ? ' ' : mark,
    );
    const chunk = resolveNegation(
      { at: raw.at, text },
      outline,
      (phrase) => propertyOf(phrase, variables),
      isLayout,
    );
    if (chunk === null) {
      return rejected;
    }
    const pieces = splitPiece(chunk, SYMBOL_PATTERN);
    // 기호로 나누거나 앞말을 버렸으면 모두 해석했을 때만 쓴다. 남은 말이 전체에 걸릴 수 있다.
    const isStrict = pieces.length > 1 || chunk.text !== text;
    const declarations: ParsedStyleDeclaration[] = [];
    const failures: StyleRequestFailure[] = [];
    const unknown: string[] = [];
    let lastProperty = previousProperty;
    let isCut = false;
    for (const part of pieces
      .flatMap((piece) => splitPiece(piece, CONNECTIVE_PATTERN))
      .flatMap((piece) =>
        splitPiece(piece, COLOR_JOIN_PATTERN, (before, after) =>
          isColorJoin(before, after, variables),
        ),
      )) {
      const result = runPart(part, lastProperty);
      // 이어 주는 말 바로 앞에 남은 말은 앞 요청을 뒤집을 수 있다(`둥근 모서리 지금처럼 하고`).
      // 물려받은 속성 이름으로 읽은 결과는 앞말과 같은 속성이어야 한다(`글자 굵게 말고 보통으로`).
      // `굵게`·`크게` 처럼 혼자서도 속성이 정해지는 말은 스스로 속성을 말한 것으로 본다.
      const { leading } = outline(part.text);
      const said = qualitativeImplicitDeclaration(
        rewrite(part.text.slice(leading?.length ?? 0), variables),
      )?.property;
      if (
        isCut ||
        (chunk.inherited !== undefined &&
          (declarations.length === 0 || leading === null) &&
          result.declarations.some(
            ({ property }) => withoutTokenChoice(property) !== chunk.inherited && property !== said,
          ))
      ) {
        return rejected;
      }
      isCut =
        result.declarations.length > 0 &&
        result.failures.some(({ reason }) => reason === 'unresolved-value');
      declarations.push(...result.declarations);
      failures.push(...result.failures);
      unknown.push(...result.unknown);
      lastProperty = result.lastProperty;
    }
    const extended = { declarations, failures, lastProperty, unknown };
    if ((isStrict && failures.length > 0) || isScoped(unknown) || hasConflict(declarations)) {
      const missing = missingTokenOf(extended);
      return missing === undefined
        ? rejected
        : { ...failWhole(raw), failures: [{ ...missing, input: originalOf(raw, input) }] };
    }
    if (!isBetter(extended, base)) {
      return base;
    }
    if (unknown.some((phrase) => isEntangled(phrase, variables))) {
      return rejected;
    }
    isExtended = true;
    return extended;
  };

  const candidates: ParsedStyleDeclaration[] = [];
  const failures: StyleRequestFailure[] = [];
  let lastProperty: string | null = null;
  for (const chunk of chunks) {
    const result = resolveChunk(chunk, lastProperty);
    candidates.push(...result.declarations);
    failures.push(...result.failures);
    lastProperty = result.lastProperty;
  }
  if (isExtended && hasConflict(candidates)) {
    return failWhole({ at: 0, text: normalized });
  }

  const byProperty = new Map<string, ParsedStyleDeclaration>();
  for (const candidate of candidates) {
    // 가로·세로·개수는 처음 말한 자리를 지켜야 뒤의 간격·정렬이 그 배치를 기준으로 계산된다.
    if (candidate.property !== 'layout:display') {
      byProperty.delete(candidate.property);
    }
    // 같은 색을 다시 말했으면 앞의 변수 고르기는 묻지 않는다. 반대도 같다.
    const plain = withoutTokenChoice(candidate.property);
    byProperty.delete(plain === candidate.property ? `${TOKEN_CHOICE}${plain}` : plain);
    byProperty.set(candidate.property, candidate);
  }
  const resolved = [...byProperty.values()];
  const layoutIntents = resolved.flatMap(({ intent, source }) =>
    intent === undefined ? [] : [{ ...intent, source }],
  );
  const isPlain = ({ property }: ParsedStyleDeclaration): boolean => !property.includes(':');
  const choices = resolved.flatMap(({ choice, source }, index) =>
    choice === undefined
      ? []
      : [{ ...choice, source, at: resolved.slice(0, index).filter(isPlain).length }],
  );
  return {
    declarations: resolved
      .filter(isPlain)
      .map(({ property, value, source }) => ({ property, value, source })),
    failures,
    ...(layoutIntents.length === 0 ? {} : { layoutIntents }),
    ...(choices.length === 0 ? {} : { choices }),
  };
}
