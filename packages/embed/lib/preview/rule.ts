import {
  validateSafePreviewCss,
  validateSafePreviewDeclaration,
  type PreviewDeclaration,
  type PreviewPseudo,
  type PseudoState,
} from '@csspicker/shared';
import { FORCE_HOVER_ATTR } from '../constants';
import { parseRawDeclarations, validateRawCss } from '../diff/raw-css';

// FR-06·§6.3 — 프리뷰 규칙 직렬화. 선언 단위 `!important` 1회(이미 있으면 중복 부여 금지).
// 전송 데이터(changes[].after·rawCss)는 변경하지 않는다 — 규칙 문자열에만 반영한다.

export const PREVIEW_ATTR = 'data-cp-preview' as const;
export { FORCE_HOVER_ATTR };

/** 선택 요소의 부모에 붙이는 표식이자 규칙 키. */
export const parentPreviewKey = (changeId: string): string => `${changeId}::parent`;

/** INT-20261225-011034 — 확정 전 상태 미리보기의 표식 앞머리. */
export const STATE_PREVIEW_PREFIX = '__state__:';

/** 확정 전 상태 미리보기의 규칙 키. 누르는 동안의 값이 올렸을 때의 값을 이기도록 이 순서로 넣는다. */
export const PREVIEW_STATES = ['default', 'hover', 'focus', 'active'] as const;
export const statePreviewKey = (changeId: string, state: PseudoState): string =>
  `${STATE_PREVIEW_PREFIX}${changeId}:${state}`;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** CSS 속성 선택자 문자열 값으로 안전하게 escape 한다(따옴표·역슬래시). */
const escapeCssAttributeValue = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

export type PreviewRuleChange = {
  readonly property: string;
  readonly after: string;
};

export type PreviewRuleInput = {
  readonly changeId: string;
  readonly changes: readonly PreviewRuleChange[];
  readonly rawCss?: string;
  readonly pseudoState?: PseudoState;
};

const IMPORTANT_SUFFIX = /!\s*important\s*$/i;

/** 값 끝의 `!important` 를 정확히 1회만 남긴다. */
export const withImportant = (value: string): string => {
  const stripped = value.trim().replace(IMPORTANT_SUFFIX, '').trimEnd();
  return `${stripped} !important`;
};

const selectorFor = (changeId: string, pseudoState: PseudoState | undefined): string => {
  const base = `[${PREVIEW_ATTR}~="${changeId}"]`;
  switch (pseudoState) {
    case 'hover':
      return `${base}:hover, ${base}[${FORCE_HOVER_ATTR}="true"]`;
    case 'focus':
      return `${base}:focus`;
    case 'active':
      return `${base}:active`;
    default:
      return base;
  }
};

/**
 * `changes` 선언 + rawCss 파싱 선언만 직렬화한다.
 * at-rule·선언이 아닌 토큰은 parseRawDeclarations 단계에서 제외된다.
 */
export const buildPreviewRule = (input: PreviewRuleInput): string => {
  // 방어: 호출부가 검증을 건너뛰더라도 규칙 탈출 구문이 있으면 규칙 전체를 만들지 않는다.
  if (input.rawCss !== undefined && !validateRawCss(input.rawCss).ok) {
    return '';
  }
  const declarations: string[] = [];
  for (const change of input.changes) {
    if (change.after.trim().length === 0) {
      continue;
    }
    // F2 — 선언 원문에 규칙 탈출·미종결 주석/따옴표가 있으면 그 선언만 직렬화에서 제외한다.
    if (!validateRawCss(`${change.property}: ${change.after}`).ok) {
      continue;
    }
    declarations.push(`${change.property}: ${withImportant(change.after)};`);
  }
  if (input.rawCss !== undefined) {
    for (const declaration of parseRawDeclarations(input.rawCss)) {
      declarations.push(`${declaration.property}: ${withImportant(declaration.value)};`);
    }
  }
  if (declarations.length === 0) {
    return '';
  }
  return `${selectorFor(input.changeId, input.pseudoState)} { ${declarations.join(' ')} }`;
};

export type AgentPreviewRuleInput = {
  readonly key: string;
  readonly declarations: readonly PreviewDeclaration[];
  readonly rawCss?: string;
  readonly pseudo?: PreviewPseudo;
};

const agentSelectorFor = (key: string, pseudo: PreviewPseudo | undefined): string => {
  const base = `[${PREVIEW_ATTR}~="${escapeCssAttributeValue(key)}"]`;
  switch (pseudo) {
    case ':hover':
      return `${base}:hover, ${base}[${FORCE_HOVER_ATTR}="true"]`;
    case ':focus':
      return `${base}:focus`;
    case ':active':
      return `${base}:active`;
    case ':focus-visible':
      return `${base}:focus-visible`;
    default:
      return base;
  }
};

/**
 * FR-08 — 에이전트 프리뷰 규칙 직렬화.
 * `@csspicker/shared`의 `validateSafePreviewDeclaration`·`validateSafePreviewCss`로 이중 검증하며,
 * 안전하지 않은 선언·rawCss가 포함되면 빈 문자열을 반환해 적용을 차단한다.
 */
export const buildAgentPreviewRule = (input: AgentPreviewRuleInput): string => {
  if (input.rawCss !== undefined && !validateSafePreviewCss(input.rawCss).ok) {
    return '';
  }
  const declarations: string[] = [];
  for (const decl of input.declarations) {
    if (decl.value.trim().length === 0) {
      continue;
    }
    if (!validateSafePreviewDeclaration(decl.property, decl.value).ok) {
      return '';
    }
    declarations.push(`${decl.property}: ${withImportant(decl.value)};`);
  }
  if (input.rawCss !== undefined) {
    for (const parsed of parseRawDeclarations(input.rawCss)) {
      if (!validateSafePreviewDeclaration(parsed.property, parsed.value).ok) {
        return '';
      }
      declarations.push(`${parsed.property}: ${withImportant(parsed.value)};`);
    }
  }
  if (declarations.length === 0) {
    return '';
  }
  return `${agentSelectorFor(input.key, input.pseudo)} { ${declarations.join(' ')} }`;
};

/**
 * PREVIEW_REKEY — 규칙 문자열의 `[data-cp-preview~="<from>"]` 셀렉터를 `toId` 로 치환한다.
 * hover 병기(`[data-cp-force-hover="true"]`)는 같은 베이스 셀렉터를 공유하므로 함께 치환된다.
 */
export const rekeyPreviewRule = (cssRule: string, fromId: string, toId: string): string => {
  if (fromId === toId || cssRule.length === 0) {
    return cssRule;
  }
  const pattern = new RegExp(`\\[${PREVIEW_ATTR}~="${escapeRegExp(fromId)}"\\]`, 'g');
  const replacement = `[${PREVIEW_ATTR}~="${escapeCssAttributeValue(toId)}"]`;
  // 함수 치환으로 `$&`·`$1` 같은 replacement 패턴 해석을 막는다.
  return cssRule.replace(pattern, () => replacement);
};
