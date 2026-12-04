import type { PseudoState } from '@csspicker/shared';
import { parseRawDeclarations } from '../diff/raw-css';

// FR-06·§6.3 — 프리뷰 규칙 직렬화. 선언 단위 `!important` 1회(이미 있으면 중복 부여 금지).
// 전송 데이터(changes[].after·rawCss)는 변경하지 않는다 — 규칙 문자열에만 반영한다.

export const PREVIEW_ATTR = 'data-cp-preview' as const;
export const FORCE_HOVER_ATTR = 'data-cp-force-hover' as const;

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
  const declarations: string[] = [];
  for (const change of input.changes) {
    if (change.after.trim().length === 0) {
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
