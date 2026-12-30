import {
  STYLE_PREVIEW_PROPERTIES,
  validateSafePreviewDeclaration,
  validateStylePreviewDeclaration,
  type LlmProviderId,
  type StylePreviewErrorCode,
} from '@csspicker/shared';
import type { InlineStyleLayoutResult, InlineStyleLlmResult } from '../messages/types';
import { INLINE_PREVIEW_PROPERTY_SET, isAllowedLocalValue } from './dictionary';
import type { RequestState } from './state-phrases';

// INT-20261229-215442 FR-05 — 순수 CSS 직입력(property: value) 최소 파서 및 미리보기 상태 타입.
// 자연어 구절은 로컬에서 추측하지 않고 aiText(Chrome AI / 데몬 LLM / 에이전트 원문 전달)로 넘긴다.

export const STYLE_REQUEST_FAILURE_REASONS = [
  'unsupported-property',
  'unresolved-value',
  'invalid-value',
  'safety-rejected',
] as const;

export type StyleRequestFailureReason = (typeof STYLE_REQUEST_FAILURE_REASONS)[number];

export type ParsedStyleDeclaration = {
  readonly property: string;
  readonly value: string;
  readonly source: string;
  readonly state?: RequestState;
  readonly tokenValue?: string;
};

export type StyleRequestFailure = {
  readonly input: string;
  readonly reason: StyleRequestFailureReason;
  readonly deferredToAgent: boolean;
  readonly hint?: string;
};

export type StyleRequestParseResult = {
  readonly declarations: readonly ParsedStyleDeclaration[];
  readonly failures: readonly StyleRequestFailure[];
  /** CSS 직입력으로 해석되지 않은 자연어 구절 모음(AI 전달용). 없으면 undefined. */
  readonly aiText?: string;
};

export const STYLE_REQUEST_PREVIEW_STATUSES = [
  'idle',
  'applied',
  'partial',
  'failed',
  'detached',
  'ambiguous',
  'deferred',
] as const;

export type StyleRequestPreviewStatus = (typeof STYLE_REQUEST_PREVIEW_STATUSES)[number];

export type StyleRequestAiSource = 'chrome-ai' | 'daemon-llm';

export type StyleRequestLlmFailureReason =
  | StylePreviewErrorCode
  | 'invalid-request'
  | 'rate-limited'
  | 'timeout'
  | 'pairing-required'
  | 'network'
  | 'unavailable'
  | 'error';

export type StyleRequestLlmState = {
  readonly source: StyleRequestAiSource;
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
  readonly notes?: readonly string[];
  readonly isUnsaved?: boolean;
};

const STYLE_PREVIEW_PROPERTY_SET: ReadonlySet<string> = new Set(STYLE_PREVIEW_PROPERTIES);

const DANGEROUS_CHAR_RE = /[;{}<>'"\\\u0000-\u001f\u007f]|\/\*/u;
const ANY_QUOTE_RE = /["'“”‘’]/u;
export const QUOTE_NO_AI_HINT = '따옴표가 있는 문장은 AI로 미리보지 않아요';
const DANGEROUS_KEYWORD_RES: readonly RegExp[] = [
  /\burl\s*\(/i,
  /\bexpression\s*\(/i,
  /@import\b/i,
  /@media\b/i,
  /(?:-webkit-)?image-set\s*\(/i,
  /-moz-binding\b/i,
  /\bbehavior\s*:/i,
  /!important\b/i,
];

const CSS_DECLARATION_RE = /^([a-zA-Z][a-zA-Z0-9-]*)\s*:\s*(.*)$/;
const STARTS_WITH_DECLARATION_RE = /^[a-zA-Z][a-zA-Z0-9-]*\s*:/;
const HANGUL_RE = /[가-힣]/u;

const hasDangerousSyntax = (segment: string): boolean =>
  DANGEROUS_CHAR_RE.test(segment) ||
  DANGEROUS_KEYWORD_RES.some((pattern) => pattern.test(segment));

/**
 * 괄호 깊이 0에서 `;`·개행으로 나누고, 콤마 뒤가 CSS 선언(`prop:`)이거나 한글을 포함하면 추가 분할한다.
 * `box-shadow` 멀티 레이어 콤마와 `rgb(...)`/`rgba(...)` 내부 콤마는 보존한다.
 */
const splitSegments = (input: string): string[] => {
  const segments: string[] = [];
  let current = '';
  let depth = 0;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index] ?? '';
    if (char === '(') {
      depth += 1;
      current += char;
      continue;
    }
    if (char === ')') {
      if (depth > 0) {
        depth -= 1;
      }
      current += char;
      continue;
    }
    if (depth === 0 && (char === ';' || char === '\n' || char === '\r')) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        segments.push(trimmed);
      }
      current = '';
      continue;
    }
    if (depth === 0 && char === ',') {
      const nextSlice = input.slice(index + 1).trimStart();
      const shouldSplit =
        STARTS_WITH_DECLARATION_RE.test(nextSlice) ||
        HANGUL_RE.test(nextSlice) ||
        HANGUL_RE.test(current);
      if (shouldSplit) {
        const trimmed = current.trim();
        if (trimmed.length > 0) {
          segments.push(trimmed);
        }
        current = '';
        continue;
      }
    }
    current += char;
  }

  const tail = current.trim();
  if (tail.length > 0) {
    segments.push(tail);
  }
  return segments;
};

const isAllowedProperty = (property: string): boolean =>
  INLINE_PREVIEW_PROPERTY_SET.has(property) || STYLE_PREVIEW_PROPERTY_SET.has(property);

const validateDirectDeclaration = (
  property: string,
  value: string,
): { readonly ok: true; readonly property: string; readonly value: string } | { readonly ok: false } => {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return { ok: false };
  }
  if (INLINE_PREVIEW_PROPERTY_SET.has(property)) {
    if (!isAllowedLocalValue(property, trimmed)) {
      return { ok: false };
    }
    if (STYLE_PREVIEW_PROPERTY_SET.has(property)) {
      return validateStylePreviewDeclaration(property, trimmed);
    }
    return validateSafePreviewDeclaration(property, trimmed).ok
      ? { ok: true, property, value: trimmed }
      : { ok: false };
  }
  return validateStylePreviewDeclaration(property, trimmed);
};

export const parseStyleRequest = (input: string): StyleRequestParseResult => {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { declarations: [], failures: [] };
  }

  const hasQuote = ANY_QUOTE_RE.test(trimmed);
  const declarationsByProperty = new Map<string, ParsedStyleDeclaration>();
  const failures: StyleRequestFailure[] = [];
  const aiSegments: string[] = [];

  for (const segment of splitSegments(trimmed)) {
    if (hasDangerousSyntax(segment)) {
      failures.push({
        input: segment,
        reason: 'safety-rejected',
        deferredToAgent: false,
      });
      continue;
    }

    const match = CSS_DECLARATION_RE.exec(segment);
    if (match === null) {
      aiSegments.push(segment);
      failures.push({
        input: segment,
        reason: 'unresolved-value',
        deferredToAgent: true,
        ...(hasQuote ? { hint: QUOTE_NO_AI_HINT } : {}),
      });
      continue;
    }

    const property = (match[1] ?? '').toLowerCase();
    const rawValue = (match[2] ?? '').trim();
    if (!isAllowedProperty(property)) {
      failures.push({
        input: segment,
        reason: 'unsupported-property',
        deferredToAgent: true,
      });
      continue;
    }

    const validated = validateDirectDeclaration(property, rawValue);
    if (!validated.ok) {
      failures.push({
        input: segment,
        reason: 'invalid-value',
        deferredToAgent: true,
      });
      continue;
    }

    declarationsByProperty.delete(validated.property);
    declarationsByProperty.set(validated.property, {
      property: validated.property,
      value: validated.value,
      source: segment,
    });
  }

  const declarations = Array.from(declarationsByProperty.values());
  const aiText = !hasQuote && aiSegments.length > 0 ? aiSegments.join(', ') : undefined;
  return {
    declarations,
    failures,
    ...(aiText === undefined ? {} : { aiText }),
  };
};
