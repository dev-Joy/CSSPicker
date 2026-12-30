import { MAX_TEXT_CHANGE_AFTER_LENGTH } from '@csspicker/shared';

// INT-20261225-011038 FR-1·FR-4·FR-5·FR-6·FR-7·FR-10·FR-11·FR-12·FR-28·FR-31
// 따옴표로 묶인 글자 변경 구절만 순수 규칙으로 분리한다(사전·스타일 판정·이어받기 없음 — NFR-7).

export type TextRequestErrorReason =
  | 'missing-verb'
  | 'multiple-text-phrases'
  | 'condition-not-allowed'
  | 'remaining-quote'
  | 'empty-after'
  | 'after-too-long'
  | 'invalid-control-char';

export type ParsedTextRequest =
  | {
      readonly kind: 'none';
      readonly styleText: string;
      readonly hasKeepPhrase?: boolean;
    }
  | {
      readonly kind: 'change';
      readonly expectedBefore?: string;
      readonly expectedBeforeQuoted?: boolean;
      readonly after: string;
      readonly hasNewline: boolean;
      readonly phrase: string;
      readonly styleText: string;
    }
  | {
      readonly kind: 'error';
      readonly reason: TextRequestErrorReason;
      readonly message: string;
      readonly phrase: string;
      readonly styleText: string;
    };

export const TEXT_REQUEST_MESSAGES = {
  missingVerb: '글자를 바꾸려면 "시작하기"로 바꿔줘처럼 적어 주세요',
  multiplePhrases: '글자는 한 번에 하나만 바꿀 수 있어요',
  conditionNotAllowed: '글자에는 조건을 붙일 수 없어요. 조건을 빼고, 다른 요청은 쉼표로 나눠 적어 주세요',
  remainingQuote: '글자 구절을 뺀 뒤에도 따옴표가 남아 있어 적용하지 않았어요',
  emptyAfter: "요소를 숨기려면 '숨겨줘'라고 적어 주세요",
  afterTooLong: `바꿀 글자는 ${MAX_TEXT_CHANGE_AFTER_LENGTH}자 이하로 적어 주세요`,
  invalidControlChar: '바꿀 글자에 사용할 수 없는 제어 문자가 들어 있습니다',
} as const;

const ANY_QUOTE_RE = /["'“”‘’]/u;
// oxlint-disable-next-line no-control-regex -- spec §6.1.20 허용 제어문자(\t, \n) 외 C0/DEL 차단
const FORBIDDEN_TEXT_CONTROL_RE = /[\u0000-\u0008\u000b-\u001f\u007f]/u;

const QUOTE_PAIRS: Readonly<Record<string, string>> = {
  '"': '"',
  "'": "'",
  '“': '”',
  '‘': '’',
};

const CLOSING_ONLY_QUOTES = new Set(['”', '’']);

type QuoteSpan = {
  readonly index: number;
  readonly raw: string;
  readonly content: string;
  readonly start: number;
  readonly end: number;
};

type MaskedInput = {
  readonly masked: string;
  readonly quotes: readonly QuoteSpan[];
  readonly origStartAt: readonly number[];
  readonly origEndAt: readonly number[];
};

const PLACEHOLDER_START = '\uE000Q';
const PLACEHOLDER_END = '\uE001';
const Q_SRC = `${PLACEHOLDER_START}(\\d+)${PLACEHOLDER_END}`;
const Q_EXACT_RE = new RegExp(`^${Q_SRC}$`);
const Q_ANY_RE = new RegExp(Q_SRC);

const maskQuotedSpans = (input: string): MaskedInput | null => {
  const quotes: QuoteSpan[] = [];
  const origStartAt: number[] = [];
  const origEndAt: number[] = [];
  let masked = '';
  let index = 0;

  while (index < input.length) {
    const ch = input[index] ?? '';
    if (CLOSING_ONLY_QUOTES.has(ch)) {
      return null;
    }
    const closer = QUOTE_PAIRS[ch];
    if (closer !== undefined) {
      const closeIdx = input.indexOf(closer, index + 1);
      if (closeIdx < 0) {
        return null;
      }
      const spanIndex = quotes.length;
      const end = closeIdx + 1;
      quotes.push({
        index: spanIndex,
        raw: input.slice(index, end),
        content: input.slice(index + 1, closeIdx),
        start: index,
        end,
      });
      const token = `${PLACEHOLDER_START}${spanIndex}${PLACEHOLDER_END}`;
      masked += token;
      for (let k = 0; k < token.length; k += 1) {
        origStartAt.push(index);
        origEndAt.push(end);
      }
      index = end;
      continue;
    }
    masked += ch;
    origStartAt.push(index);
    origEndAt.push(index + 1);
    index += 1;
  }

  return { masked, quotes, origStartAt, origEndAt };
};

type Clause = {
  readonly text: string;
  readonly origStart: number;
  readonly origEnd: number;
};

const CONNECTIVE_SPLIT_RE = /(?:바꾸고|변경하고|고치고|수정하고|두고)(?=[ \t]+[^\s,;\n\r])/u;

const splitClauses = (input: string, maskedInput: MaskedInput): readonly Clause[] => {
  const { masked, origStartAt, origEndAt } = maskedInput;
  const rawRanges: Array<{ readonly start: number; readonly end: number }> = [];
  let start = 0;

  for (let i = 0; i < masked.length; i += 1) {
    const ch = masked[i] ?? '';
    if (ch === ',' || ch === ';' || ch === '\n' || ch === '\r') {
      rawRanges.push({ start, end: i });
      if (ch === '\r' && masked[i + 1] === '\n') {
        i += 1;
      }
      start = i + 1;
      continue;
    }
    const rest = masked.slice(i);
    const conn = CONNECTIVE_SPLIT_RE.exec(rest);
    if (conn !== null && conn.index === 0) {
      const end = i + conn[0].length;
      rawRanges.push({ start, end });
      let next = end;
      while (next < masked.length && (masked[next] === ' ' || masked[next] === '\t')) {
        next += 1;
      }
      start = next;
      i = next - 1;
    }
  }
  rawRanges.push({ start, end: masked.length });

  const clauses: Clause[] = [];
  for (const range of rawRanges) {
    let s = range.start;
    let e = range.end;
    while (s < e && /\s/u.test(masked[s] ?? '')) {
      s += 1;
    }
    while (e > s && /\s/u.test(masked[e - 1] ?? '')) {
      e -= 1;
    }
    if (s >= e) {
      continue;
    }
    const origStart = origStartAt[s] ?? 0;
    const origEnd = origEndAt[e - 1] ?? input.length;
    clauses.push({
      text: masked.slice(s, e),
      origStart,
      origEnd,
    });
  }

  return clauses;
};

const rebuildRemainingText = (
  input: string,
  clauses: readonly Clause[],
  removed: ReadonlySet<number>,
): string => {
  const kept: number[] = [];
  for (let i = 0; i < clauses.length; i += 1) {
    if (!removed.has(i)) {
      kept.push(i);
    }
  }
  if (kept.length === 0) {
    return '';
  }

  const first = clauses[kept[0] as number] as Clause;
  let out = input.slice(first.origStart, first.origEnd);
  for (let k = 1; k < kept.length; k += 1) {
    const prevIdx = kept[k - 1] as number;
    const currIdx = kept[k] as number;
    const prevClause = clauses[prevIdx] as Clause;
    const currClause = clauses[currIdx] as Clause;
    if (currIdx === prevIdx + 1) {
      out += input.slice(prevClause.origEnd, currClause.origEnd);
    } else {
      const sepBefore = input.slice(
        prevClause.origEnd,
        (clauses[prevIdx + 1] as Clause).origStart,
      );
      const sepAfter = input.slice(
        (clauses[currIdx - 1] as Clause).origEnd,
        currClause.origStart,
      );
      const sep = /[,;\n\r]/.test(sepAfter)
        ? sepAfter
        : /[,;\n\r]/.test(sepBefore)
          ? sepBefore
          : sepAfter;
      out += sep + input.slice(currClause.origStart, currClause.origEnd);
    }
  }
  return out.trim();
};

const VERB_SRC =
  '(?:바꿔(?:\\s*(?:줘|주세요|주시겠어요|줄래|라|요))?|바꾸(?:고|기|세요|자|어(?:\\s*(?:줘|주세요|요))?)|변경(?:\\s*(?:해(?:\\s*(?:줘|주세요|주시겠어요|줄래|요))?|하고|하기|하세요|하자))?|수정(?:\\s*(?:해(?:\\s*(?:줘|주세요|주시겠어요|줄래|요))?|하고|하기|하세요|하자))?|고쳐(?:\\s*(?:줘|주세요|주시겠어요|줄래|라|요))?|고치(?:고|기|세요|자)|해(?:\\s*(?:줘|주세요|주시겠어요|줄래|요)))';

const RO_SRC = '(?:으)?로';
const END_SRC = '\\s*[.?!]?$';

const KEEP_PHRASE_RE = new RegExp(
  `^${Q_SRC}\\s*(?:은|는)?\\s*그대로\\s*(?:두고|둬|두어|유지하고|유지해(?:\\s*(?:줘|주세요|요))?|남기고|남겨(?:\\s*(?:줘|주세요|요))?)${END_SRC}`,
  'u',
);

const NEGATION_RE =
  /(?:바꾸지\s*(?:마|말)|변경하지\s*(?:마|말)|고치지\s*(?:마|말)|수정하지\s*(?:마|말))/u;

const NON_TEXT_TARGET_RE =
  /^(?:배경(?:색)?|색(?:상)?|글자색|텍스트색|폰트색|글꼴|폰트|테두리|보더|여백|안쪽\s*여백|바깥\s*여백|패딩|마진|간격|크기|글자\s*크기|폰트\s*크기|너비|높이|모서리|둥글기|그림자|투명도|정렬|배치|color|background(?:-color)?|border|padding|margin|font(?:-size|-family|-weight)?|width|height|gap)$/iu;

const TEXT_NOUN_EXACT_RE = /^(?:글자|문구|텍스트|text)$/iu;
const TRAILING_TEXT_NOUN_RE = /\s+(?:글자|문구|텍스트|text)$/iu;

// FR-31: 조건어 목록 (따옴표 밖에서만 검사한다)
const CONDITION_RE =
  /(?:모바일|태블릿|PC|데스크톱|\d+\s*px\s*(?:이상|이하)|마우스\s*올리|호버|\bhover\b|누르(?:면|는)|포커스|\bfocus\b)/iu;

const CONDITION_TOKEN_GLOBAL_RE =
  /(?:모바일|태블릿|PC|데스크톱|\d+\s*px\s*(?:이상|이하)|마우스\s*올리(?:면|는|ㄹ\s*때|었을\s*때|고)?|호버|\bhover\b|누르(?:면|는(?:\s*중)?)|포커스|\bfocus\b|화면|상태)(?:에서(?:는|만)?|일\s*때|일때|시|에(?:는|만)?|은|는|만|도|로|으로|이면|면)?/giu;

const isConditionOnlyClause = (clauseText: string): boolean => {
  if (!CONDITION_RE.test(clauseText)) {
    return false;
  }
  const stripped = clauseText.replace(CONDITION_TOKEN_GLOBAL_RE, '').replace(/[\s.?!~·-]/gu, '');
  return stripped.length === 0;
};

// FR-1 4가지 모양
const SHAPE_TEXT_NOUN_RE = new RegExp(
  `^(?:글자|문구|텍스트|text)\\s*(?:를|을|는|은|도)?\\s+${Q_SRC}\\s*${RO_SRC}(?:\\s*${VERB_SRC})?${END_SRC}`,
  'iu',
);
const SHAPE_B_ONLY_RE = new RegExp(`^${Q_SRC}\\s*${RO_SRC}\\s*${VERB_SRC}${END_SRC}`, 'u');
const SHAPE_ARROW_RE = new RegExp(
  `^(?:(?:글자|문구|텍스트|text)(?:를|을|는|은)?\\s+)?(.+?)\\s*(?:→|->|=>)\\s*${Q_SRC}(?:\\s*${VERB_SRC})?${END_SRC}`,
  'iu',
);
const SHAPE_A_TO_B_RE = new RegExp(
  `^(.+?)(?:을|를)\\s+${Q_SRC}\\s*${RO_SRC}\\s*${VERB_SRC}${END_SRC}`,
  'u',
);
const MISSING_VERB_RE = new RegExp(`^${Q_SRC}\\s*${RO_SRC}${END_SRC}`, 'u');

// 같은 마디 안 잉여 말 / 조건 포함 글자 구절 탐지(FR-31)
const EMBEDDED_TEXT_PHRASE_RES: readonly RegExp[] = [
  new RegExp(
    `(?:글자|문구|텍스트|text)\\s*(?:를|을|는|은|도)?\\s+${Q_SRC}\\s*${RO_SRC}(?:\\s*${VERB_SRC})?`,
    'iu',
  ),
  new RegExp(`${Q_SRC}\\s*${RO_SRC}\\s*${VERB_SRC}`, 'u'),
  new RegExp(`${Q_SRC}\\s*(?:→|->|=>)\\s*${Q_SRC}`, 'u'),
  new RegExp(
    `[^\\s,;\\n\\r"'\\u201C\\u201D\\u2018\\u2019]+\\s*(?:→|->|=>)\\s*${Q_SRC}`,
    'u',
  ),
];

const EMBEDDED_LEADING_TARGET_RE = new RegExp(
  `^(.+?)(?:(?:을|를)\\s+|\\s*(?:→|->|=>)\\s*)(?=${Q_SRC})`,
  'u',
);

type ClauseMatch =
  | { readonly kind: 'keep' }
  | {
      readonly kind: 'change';
      readonly expectedBefore?: string;
      readonly expectedBeforeQuoted?: boolean;
      readonly afterIndex: number;
    }
  | { readonly kind: 'missing-verb' }
  | { readonly kind: 'condition-not-allowed' }
  | { readonly kind: 'other' };

const classifyClause = (clauseText: string, quotes: readonly QuoteSpan[]): ClauseMatch => {
  if (KEEP_PHRASE_RE.test(clauseText)) {
    return { kind: 'keep' };
  }
  if (NEGATION_RE.test(clauseText)) {
    return { kind: 'other' };
  }

  // 모양 3: (글자|문구|텍스트|text)[조사] B(으)로 [동사]
  const nounMatch = SHAPE_TEXT_NOUN_RE.exec(clauseText);
  if (nounMatch !== null) {
    return { kind: 'change', afterIndex: Number(nounMatch[1]) };
  }

  // 모양 4: B(으)로 <동사>
  const bOnlyMatch = SHAPE_B_ONLY_RE.exec(clauseText);
  if (bOnlyMatch !== null) {
    return { kind: 'change', afterIndex: Number(bOnlyMatch[1]) };
  }

  // 모양 1: A → B
  const arrowMatch = SHAPE_ARROW_RE.exec(clauseText);
  if (arrowMatch !== null) {
    const rawA = (arrowMatch[1] ?? '').trim();
    const afterIndex = Number(arrowMatch[2]);
    const quotedA = Q_EXACT_RE.exec(rawA);
    if (quotedA !== null) {
      const span = quotes[Number(quotedA[1])];
      if (span !== undefined) {
        return {
          kind: 'change',
          expectedBefore: span.content,
          expectedBeforeQuoted: true,
          afterIndex,
        };
      }
    }
    if (NON_TEXT_TARGET_RE.test(rawA)) {
      return { kind: 'other' };
    }
    if (
      Q_ANY_RE.test(rawA) ||
      CONDITION_RE.test(rawA) ||
      TRAILING_TEXT_NOUN_RE.test(rawA)
    ) {
      return { kind: 'condition-not-allowed' };
    }
    return {
      kind: 'change',
      expectedBefore: rawA,
      expectedBeforeQuoted: false,
      afterIndex,
    };
  }

  // 모양 2: A을/를 B(으)로 <동사>
  const aToBMatch = SHAPE_A_TO_B_RE.exec(clauseText);
  if (aToBMatch !== null) {
    const rawA = (aToBMatch[1] ?? '').trim();
    const afterIndex = Number(aToBMatch[2]);
    const quotedA = Q_EXACT_RE.exec(rawA);
    if (quotedA !== null) {
      const span = quotes[Number(quotedA[1])];
      if (span !== undefined) {
        return {
          kind: 'change',
          expectedBefore: span.content,
          expectedBeforeQuoted: true,
          afterIndex,
        };
      }
    }
    if (NON_TEXT_TARGET_RE.test(rawA)) {
      return { kind: 'other' };
    }
    if (TEXT_NOUN_EXACT_RE.test(rawA)) {
      return { kind: 'change', afterIndex };
    }
    if (
      Q_ANY_RE.test(rawA) ||
      CONDITION_RE.test(rawA) ||
      TRAILING_TEXT_NOUN_RE.test(rawA)
    ) {
      return { kind: 'condition-not-allowed' };
    }
    return {
      kind: 'change',
      expectedBefore: rawA,
      expectedBeforeQuoted: false,
      afterIndex,
    };
  }

  // B(으)로 단독
  if (MISSING_VERB_RE.test(clauseText)) {
    return { kind: 'missing-verb' };
  }

  // 같은 마디에 글자 구절과 잉여 말/조건이 함께 남은 경우 (FR-31)
  if (EMBEDDED_TEXT_PHRASE_RES.some((re) => re.test(clauseText))) {
    // 비글자 대상(`배경(색)을 "파란색"으로 ...`, `배경 → "파란색" ...`)은 글자 구절로 오인하지 않는다.
    const leadingTarget = EMBEDDED_LEADING_TARGET_RE.exec(clauseText);
    if (leadingTarget !== null && NON_TEXT_TARGET_RE.test((leadingTarget[1] ?? '').trim())) {
      return { kind: 'other' };
    }
    return { kind: 'condition-not-allowed' };
  }

  return { kind: 'other' };
};

export const parseTextRequest = (input: string): ParsedTextRequest => {
  if (!ANY_QUOTE_RE.test(input)) {
    return { kind: 'none', styleText: input };
  }

  const maskedInput = maskQuotedSpans(input);
  if (maskedInput === null) {
    return { kind: 'none', styleText: input };
  }

  const clauses = splitClauses(input, maskedInput);
  const keepIndexes = new Set<number>();
  const changeMatches: Array<{
    readonly index: number;
    readonly clause: Clause;
    readonly match: Extract<ClauseMatch, { readonly kind: 'change' }>;
  }> = [];
  const missingVerbIndexes: number[] = [];
  const conditionErrorIndexes: number[] = [];

  for (let i = 0; i < clauses.length; i += 1) {
    const clause = clauses[i] as Clause;
    const classified = classifyClause(clause.text, maskedInput.quotes);
    if (classified.kind === 'keep') {
      keepIndexes.add(i);
    } else if (classified.kind === 'change') {
      changeMatches.push({ index: i, clause, match: classified });
    } else if (classified.kind === 'missing-verb') {
      missingVerbIndexes.push(i);
    } else if (classified.kind === 'condition-not-allowed') {
      conditionErrorIndexes.push(i);
    }
  }

  const phraseOf = (clause: Clause): string => input.slice(clause.origStart, clause.origEnd).trim();

  if (conditionErrorIndexes.length > 0) {
    const first = clauses[conditionErrorIndexes[0] as number] as Clause;
    return {
      kind: 'error',
      reason: 'condition-not-allowed',
      message: TEXT_REQUEST_MESSAGES.conditionNotAllowed,
      phrase: phraseOf(first),
      styleText: '',
    };
  }

  if (changeMatches.length >= 2) {
    return {
      kind: 'error',
      reason: 'multiple-text-phrases',
      message: TEXT_REQUEST_MESSAGES.multiplePhrases,
      phrase: input.trim(),
      styleText: '',
    };
  }

  if (changeMatches.length === 0) {
    if (missingVerbIndexes.length > 0) {
      const first = clauses[missingVerbIndexes[0] as number] as Clause;
      return {
        kind: 'error',
        reason: 'missing-verb',
        message: TEXT_REQUEST_MESSAGES.missingVerb,
        phrase: phraseOf(first),
        styleText: '',
      };
    }
    if (keepIndexes.size > 0) {
      return {
        kind: 'none',
        styleText: rebuildRemainingText(input, clauses, keepIndexes),
        hasKeepPhrase: true,
      };
    }
    return { kind: 'none', styleText: input };
  }

  const chosen = changeMatches[0] as (typeof changeMatches)[number];
  const chosenPhrase = phraseOf(chosen.clause);

  // FR-31: 다른 마디에 조건만 있거나, 글자 구절 앞 마디에 조건이 있으면 거부한다.
  for (let i = 0; i < clauses.length; i += 1) {
    if (i === chosen.index || keepIndexes.has(i)) {
      continue;
    }
    const other = clauses[i] as Clause;
    if (isConditionOnlyClause(other.text) || (i < chosen.index && CONDITION_RE.test(other.text))) {
      return {
        kind: 'error',
        reason: 'condition-not-allowed',
        message: TEXT_REQUEST_MESSAGES.conditionNotAllowed,
        phrase: chosenPhrase,
        styleText: '',
      };
    }
  }

  const removed = new Set<number>(keepIndexes);
  removed.add(chosen.index);
  const styleText = rebuildRemainingText(input, clauses, removed);

  // FR-6: 글자 구절 제거 뒤에도 따옴표가 남으면 문장 전체 적용 0건
  if (ANY_QUOTE_RE.test(styleText)) {
    return {
      kind: 'error',
      reason: 'remaining-quote',
      message: TEXT_REQUEST_MESSAGES.remainingQuote,
      phrase: chosenPhrase,
      styleText: '',
    };
  }

  const afterSpan = maskedInput.quotes[chosen.match.afterIndex];
  const after = (afterSpan?.content ?? '').normalize('NFC');

  if (FORBIDDEN_TEXT_CONTROL_RE.test(after)) {
    return {
      kind: 'error',
      reason: 'invalid-control-char',
      message: TEXT_REQUEST_MESSAGES.invalidControlChar,
      phrase: chosenPhrase,
      styleText: '',
    };
  }

  if (after.trim().length === 0) {
    return {
      kind: 'error',
      reason: 'empty-after',
      message: TEXT_REQUEST_MESSAGES.emptyAfter,
      phrase: chosenPhrase,
      styleText: '',
    };
  }

  if (after.length > MAX_TEXT_CHANGE_AFTER_LENGTH) {
    return {
      kind: 'error',
      reason: 'after-too-long',
      message: TEXT_REQUEST_MESSAGES.afterTooLong,
      phrase: chosenPhrase,
      styleText: '',
    };
  }

  const expectedBefore = chosen.match.expectedBefore?.normalize('NFC');
  return {
    kind: 'change',
    ...(expectedBefore === undefined
      ? {}
      : {
          expectedBefore,
          expectedBeforeQuoted: chosen.match.expectedBeforeQuoted === true,
        }),
    after,
    hasNewline: after.includes('\n'),
    phrase: chosenPhrase,
    styleText,
  };
};

/** 입력란에 미확정 글자 구절(오류 구절 포함)이 있으면 해당 구절, 없으면 null(FR-25). */
export const textPhraseOf = (input: string): string | null => {
  const parsed = parseTextRequest(input);
  return parsed.kind === 'none' ? null : parsed.phrase;
};

const normalizeSpaces = (value: string): string =>
  value.normalize('NFC').trim().replace(/\s+/gu, ' ');

/**
 * FR-7: 현재 글자와 기대 이전 글자 비교(대소문자 구분).
 * 따옴표로 묶은 A는 앞뒤·연속 공백 차이를 무시하고, 따옴표 없는 A는 앞뒤 공백만 정리해 정확 일치한다.
 */
export const matchesCurrentText = (
  expected: string,
  current: string,
  quoted: boolean,
): boolean =>
  quoted
    ? normalizeSpaces(expected) === normalizeSpaces(current)
    : expected.normalize('NFC').trim() === current.normalize('NFC').trim();
