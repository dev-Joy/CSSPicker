import { MAX_STRUCTURED_REQUESTS, STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';
import { isSelfIntent } from '../layout/layout-intent';
import { conditionMarkersOf, readPositionRequest, viewportLabelOf } from './condition-phrases';
import type { RequestViewport } from './condition-phrases';
import {
  CONNECTIVE_PATTERN,
  cutPiece,
  SCOPE_PATTERN,
  splitPiece,
  type Piece,
} from './normalize-request';
import type {
  ParsedStyleDeclaration,
  StyleRequestFailure,
  StyleRequestParseResult,
} from './parse-style-request';
import { stripPolite } from './rewrite-phrase';
import {
  isKeepOnHover,
  stateMarkersOf,
  transitionAt,
  transitionValueOf,
  type RequestState,
  type ScopeMarker,
} from './state-phrases';
import {
  styleChoiceKey,
  type ChoiceOption,
  type ParsedStructuredRequest,
  type StyleRequestChoice,
} from './style-choice';

// INT-20261225-011034 — 상태·화면 크기·위치를 말한 문장을 표시별로 나눠 해석한다.
// 표시를 뗀 말은 기존 해석이 그대로 읽으므로 부정·유지 규칙은 그 표시 안에서만 걸린다.

const UNMARKED_HINT = "'마우스 올리면' 또는 '평소에는'을 붙여 주세요";
const UNMARKED_CONDITION_HINT = "'모바일에서는' 또는 '평소에는'을 붙여 주세요";
const MIXED_HINT = '화면 크기와 상태를 함께 쓴 요청은 저장하지 않아요. 나눠서 적어 주세요';
const TRANSITION_ALONE_HINT =
  '어떤 변화에 쓸지 함께 적어 주세요. 예: 마우스 올리면 배경 파란색, 부드럽게 바뀌게';
export const STATE_LAYOUT_HINT = '상태별 부모 배치는 지원하지 않습니다';
const SELF_PLACE_HINT = '화면 크기별로는 선택한 요소 하나의 자리를 바꿀 수 없어요';
const TOO_MANY_HINT = `화면 크기·위치 요청은 한 번에 ${MAX_STRUCTURED_REQUESTS}개까지예요. 나눠서 적어 주세요`;
const vagueHintOf = (viewport: RequestViewport): string =>
  `${viewportLabelOf(viewport)} 조건은 읽었어요. 원하는 크기를 적어 주세요. 예: 모바일에서는 글자 14px`;

const tokenPlaceHintOf = (viewport: RequestViewport): string =>
  `${viewportLabelOf(viewport)} 조건은 읽었어요. 배경·글자·테두리 중 어디인지 함께 적어 주세요. 예: 모바일에서는 배경 메인 색으로`;
const MAX_NAMED_TOKENS = 3;
/** 버튼 이름이 `배경색 --primary` 이므로 그대로 고쳐 적을 수 있게 알린다. */
const tokenChoiceHintOf = (options: readonly ChoiceOption[]): string => {
  const names = options.map(({ label }) => label.replace(/^\S+ /u, ''));
  const rest = names.length - MAX_NAMED_TOKENS;
  const listed = `${names.slice(0, MAX_NAMED_TOKENS).join(', ')}${rest > 0 ? ` 외 ${rest}개` : ''}`;
  const example = options[0]?.label.replace(/ (.+)$/u, ' var($1)') ?? '';
  return `맞는 변수가 여러 개예요(${listed}). 하나를 골라 "${example}"처럼 적어 주세요`;
};

type Scope =
  | { readonly kind: 'default'; readonly isMarked: boolean }
  | { readonly kind: 'state'; readonly state: RequestState }
  | { readonly kind: 'condition'; readonly viewport: RequestViewport }
  | { readonly kind: 'position'; readonly name: 'pin' | 'overlap' }
  | { readonly kind: 'keep' }
  | { readonly kind: 'transition' };

type Read = { readonly clause: Clause; readonly result: StyleRequestParseResult };

type Clause = {
  readonly scope: Scope;
  /** 표시를 포함한 자리. */
  readonly whole: Piece;
  /** 표시를 뗀 말. */
  readonly body: Piece;
};

const UNMARKED: Scope = { kind: 'default', isMarked: false };

/** 선택한 요소를 가리키는 말. 표시 바로 앞에 이것만 있으면 뗀다. */
const SELF_TARGET = /^(?:[이요]\s?)?(?:버튼|요소|[이여]거|이것|여기)(?:에|을|를|위에)?$/u;
/** 다른 대상이나 뒤의 기기를 꾸미는 말. 어디에 걸리는지 알 수 없다. */
const OTHER_TARGET =
  /(?:버튼|카드|박스|영역|링크|이미지|아이콘|메뉴|제목|본문|입력란|칸)(?:에|을|를|위에)?$/u;
const DEVICE_ONLY =
  /^(?:모바일|(?:휴대|핸드|스마트)?폰|태블릿|PC)(?:이나|나|이랑|랑|과|와|하고)?$/iu;
/** `평소에는 그대로 두고`. 기본 상태는 어차피 바꾸지 않는다. */
const UNCHANGED = /^(?:지금|원래)?\s*(?:그대로|처럼)?\s*(?:두고|놔두고|유지하고|그대로)$/u;

const endsWithModifier = (text: string): boolean => {
  const code = text.charCodeAt(text.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && [4, 8].includes(code % 28);
};

const chunkClauses = (chunk: Piece): Clause[] => {
  if (isKeepOnHover(chunk.text)) {
    return [{ scope: { kind: 'keep' }, whole: chunk, body: chunk }];
  }
  const position = readPositionRequest(chunk.text);
  if (position !== null) {
    return [{ scope: { kind: 'position', name: position }, whole: chunk, body: chunk }];
  }
  const states: ScopeMarker<Scope>[] = stateMarkersOf(chunk.text).map(({ scope, ...rest }) => ({
    ...rest,
    scope:
      scope === 'default' ? { kind: 'default', isMarked: true } : { kind: 'state', state: scope },
  }));
  const conditions: ScopeMarker<Scope>[] = conditionMarkersOf(chunk.text).map(
    ({ scope, ...rest }) => ({ ...rest, scope: { kind: 'condition', viewport: scope } }),
  );
  const markers = [...states, ...conditions].toSorted((left, right) => left.at - right.at);
  const cut = transitionAt(chunk.text);
  const isTransition = cut >= 0;
  const end = isTransition ? cut : chunk.text.length;
  const clauses = [{ at: 0, end: 0, scope: UNMARKED }, ...markers].map(
    ({ at, end: from, scope }, index): Clause => ({
      scope,
      whole: cutPiece(chunk, at, Math.max(markers[index]?.at ?? end, at)),
      body: cutPiece(chunk, from, Math.max(markers[index]?.at ?? end, from)),
    }),
  );
  const tail = cutPiece(chunk, end);
  return [
    ...clauses.filter(({ whole }) => whole.text.length > 0),
    ...(isTransition ? [{ scope: { kind: 'transition' } as const, whole: tail, body: tail }] : []),
  ];
};

/** 나란히 이어 말한 위치 요청은 앞뒤 말과 따로 읽는다(`배경 파란색으로 하고 위에 고정해줘`). */
const splitStandalone = (chunk: Piece): Piece[] => {
  const pieces = splitPiece(chunk, CONNECTIVE_PATTERN);
  return pieces.some(({ text }) => isKeepOnHover(text) || readPositionRequest(text) !== null)
    ? pieces
    : [chunk];
};

/** 기존 해석이 모르는 말끝과, 조건 뒤에서만 방향으로 읽는 말. */
const bodyTextOf = ({ scope, body }: Clause): string =>
  scope.kind === 'default'
    ? body.text
    : body.text
        .replace(/숨기고$/u, '숨겨')
        .replace(/보이고$/u, '보이게')
        .replace(
          /(?<!\S)(가로|세로)로(?=(?:\s*(?:배치|정렬|바꿔|보이게|하고|해|줘|주세요).*)?$)/u,
          '$1로 나란히',
        )
        .replace(/나란히\s*(?:배치|정렬|바꿔|보이게)/u, '나란히');

const COLOR_NAMES: Readonly<Record<string, string>> = {
  color: '글자색',
  'background-color': '배경색',
  'border-color': '테두리색',
};

const failed = (
  { text }: Piece,
  reason: StyleRequestFailure['reason'],
  hint?: string,
): StyleRequestFailure => ({
  input: text,
  reason,
  deferredToAgent: true,
  isScoped: true,
  ...(hint === undefined ? {} : { hint }),
});

const isPlainResult = ({ failures, layoutIntents, choices }: StyleRequestParseResult): boolean =>
  failures.length === 0 && layoutIntents === undefined && choices === undefined;

/** 상태·조건·위치를 말하지 않은 문장이면 null. */
export const parseScopedRequest = (
  input: string,
  normalized: string,
  commaChunks: readonly Piece[],
  parseText: (text: string) => StyleRequestParseResult,
): StyleRequestParseResult | null => {
  const isScopedText = (text: string): boolean =>
    chunkClauses({ at: 0, text }).some(({ scope }) => scope !== UNMARKED);
  const standalone = commaChunks.flatMap(splitStandalone);
  if (!standalone.some(({ text }) => isScopedText(text))) {
    return null;
  }

  const parsed = new Map<string, StyleRequestParseResult>();
  const parsePlain = (text: string): StyleRequestParseResult => {
    const result = parsed.get(text) ?? parseText(text);
    parsed.set(text, result);
    return result;
  };

  // 마침표 뒤는 새 문장이다. `마우스 올리면, 배경 파란색` 의 표시는 다음 말에 걸린다.
  const chunks: Piece[] = [];
  let open: Piece | null = null;
  for (const piece of standalone.flatMap((chunk) => splitPiece(chunk, /(?<=[.!?~])\s+/gu))) {
    const merged: Piece =
      open === null
        ? piece
        : {
            at: open.at,
            text: normalized.slice(open.at, piece.at + piece.text.length).replace(/[,\r\n]/gu, ' '),
          };
    const last = chunkClauses(merged).at(-1);
    open =
      last !== undefined && last.scope !== UNMARKED && last.body.text === '' && open === null
        ? merged
        : null;
    if (open === null) {
      chunks.push(merged);
    }
  }
  if (open !== null) {
    chunks.push(open);
  }

  const failures: StyleRequestFailure[] = [];
  const reject = (hint: string): StyleRequestParseResult => ({
    declarations: [],
    failures: [failed({ at: 0, text: input.trim() }, 'condition-unclear', hint)],
    aiText: '',
  });
  const perChunk = chunks.map((chunk) => ({ chunk, clauses: chunkClauses(chunk) }));
  const kinds = new Set(perChunk.flatMap(({ clauses }) => clauses.map(({ scope }) => scope.kind)));
  if (kinds.has('condition') && kinds.has('state')) {
    return reject(MIXED_HINT);
  }
  // `모바일, 태블릿에서는` 의 앞 기기를 빠뜨리지 않는다.
  if (kinds.has('condition') && chunks.some(({ text }) => DEVICE_ONLY.test(text))) {
    return reject('기기마다 나눠 적어 주세요. 예: 모바일에서는 글자 14px, 태블릿에서는 글자 16px');
  }

  const entries: {
    readonly key: string;
    readonly value: ParsedStyleDeclaration | StyleRequestChoice;
  }[] = [];
  const layoutIntents: NonNullable<StyleRequestParseResult['layoutIntents']>[number][] = [];
  const structured: ParsedStructuredRequest[] = [];
  const aiParts: string[] = [];
  let saysDefault = false;
  let transition: Piece | null = null;
  /** 표시 없는 다음 말이 어디에 걸리는지. */
  let after: 'state' | 'condition' | null = null;
  let previous: Read | null = null;
  let group: Piece[] = [];

  const add = (
    { declarations, choices = [] }: StyleRequestParseResult,
    marker: string,
    state?: RequestState,
  ): void => {
    const place = state === undefined ? {} : { state };
    const labelled = (source: string): string => (marker === '' ? source : `${marker} ${source}`);
    const put = (key: string, value: ParsedStyleDeclaration | StyleRequestChoice): void => {
      entries.push({ key: `${state ?? ''}:${key}`, value });
    };
    for (const [index, entry] of [...declarations, null].entries()) {
      for (const choice of choices.filter(({ at = 0 }) => at === index)) {
        put(styleChoiceKey(choice), { ...choice, ...place, source: labelled(choice.source) });
      }
      if (entry !== null) {
        put(entry.property, { ...entry, ...place, source: labelled(entry.source) });
      }
    }
  };
  const flush = (): void => {
    const [first] = group;
    const last = group.at(-1);
    group = [];
    if (first === undefined || last === undefined) {
      return;
    }
    const text = normalized.slice(first.at, last.at + last.text.length);
    const result = parsePlain(text);
    add(result, '');
    layoutIntents.push(...(result.layoutIntents ?? []));
    failures.push(...result.failures);
    aiParts.push(text);
  };

  const without = ({ at, text }: Piece): string => {
    const before = input.slice(0, at).replace(/[\s,]+$/u, '');
    const rest = input.slice(at + text.length).replace(/^[\s,.]+/u, '');
    return before === '' || rest === '' ? before + rest : `${before}, ${rest}`;
  };
  const replaced = ({ at, text }: Piece, next: string): string =>
    input.slice(0, at) + next + input.slice(at + text.length);
  const addOptions = (
    whole: Piece,
    label: string,
    options: readonly ChoiceOption[],
    state?: RequestState,
  ): void => {
    const choice: StyleRequestChoice = {
      kind: 'options',
      source: whole.text,
      label,
      options,
      dismissText: without(whole),
      ...(state === undefined ? {} : { state }),
    };
    entries.push({ key: styleChoiceKey(choice), value: choice });
  };
  const requestOption = (
    label: string,
    kind: ParsedStructuredRequest['kind'],
    text: string,
  ): ChoiceOption => ({
    label,
    effect: {
      type: 'request',
      request: { kind, declarations: [], text: text.slice(0, STYLE_REQUEST_MAX_LENGTH) },
    },
  });

  for (const { chunk, clauses } of perChunk) {
    const [lead, next]: readonly (Clause | undefined)[] = clauses;
    if (clauses.length > 1 && !kinds.has('state') && clauses.at(-1)?.scope.kind === 'transition') {
      flush();
      failures.push(failed(chunk, 'transition-alone', TRANSITION_ALONE_HINT));
      previous = null;
      continue;
    }
    const hasLead: boolean = lead?.scope === UNMARKED && next !== undefined;
    const leadText = lead?.body.text ?? '';
    const isSelfLead: boolean = hasLead && SELF_TARGET.test(leadText);
    const active = isSelfLead ? clauses.slice(1) : clauses;
    const isBadLead =
      hasLead &&
      !isSelfLead &&
      next?.scope.kind !== 'transition' &&
      (endsWithModifier(leadText) ||
        OTHER_TARGET.test(leadText) ||
        parsePlain(leadText).failures.length > 0);
    const results: Read[] = active.map((clause) => ({
      clause,
      result: parsePlain(bodyTextOf(clause)),
    }));
    const isPoisoned =
      active.length > 1 &&
      results.some(({ clause, result }) =>
        clause.scope.kind === 'transition'
          ? false
          : result.failures.some(({ input: text }) => SCOPE_PATTERN.test(text)) &&
            !UNCHANGED.test(clause.body.text),
      );
    if (isBadLead || isPoisoned) {
      flush();
      const isCondition = clauses.some(({ scope }) => scope.kind === 'condition');
      failures.push(failed(chunk, isCondition ? 'condition-unclear' : 'state-unclear'));
      after = isCondition ? 'condition' : 'state';
      previous = null;
      continue;
    }

    for (const { clause, result } of results) {
      const { scope, whole, body } = clause;
      const before: Read | null = previous;
      previous = null;
      if (scope === UNMARKED) {
        if (after === null) {
          group.push(body);
          previous = { clause, result };
        } else {
          failures.push(
            after === 'state'
              ? failed(whole, 'state-unclear', UNMARKED_HINT)
              : failed(whole, 'condition-unclear', UNMARKED_CONDITION_HINT),
          );
        }
        continue;
      }
      flush();
      const marker = whole.text.slice(0, Math.max(body.at - whole.at, 0)).trim();
      const located = result.failures.map((failure) => ({
        ...failure,
        input: marker === '' ? failure.input : `${marker} ${failure.input}`,
        ...(scope.kind === 'default' ? {} : { isScoped: true as const }),
      }));

      if (scope.kind === 'default') {
        after = null;
        saysDefault = true;
        if (UNCHANGED.test(body.text)) {
          continue;
        }
        add(result, marker);
        layoutIntents.push(...(result.layoutIntents ?? []));
        failures.push(...located);
        aiParts.push(body.text);
        previous = { clause, result };
        continue;
      }
      if (scope.kind === 'keep') {
        structured.push({
          kind: 'keep-on-hover',
          declarations: [],
          text: whole.text.slice(0, STYLE_REQUEST_MAX_LENGTH),
        });
        continue;
      }
      if (scope.kind === 'transition') {
        transition = whole;
        continue;
      }
      if (scope.kind === 'position') {
        if (after !== null) {
          failures.push(
            failed(
              whole,
              'state-unclear',
              after === 'state' ? UNMARKED_HINT : UNMARKED_CONDITION_HINT,
            ),
          );
        } else if (scope.name === 'pin') {
          addOptions(whole, '어떻게 고정할까요?', [
            requestOption('화면 위에 고정', 'pin-viewport', whole.text),
            requestOption('스크롤 영역 안에서 고정', 'pin-scroll', whole.text),
          ]);
        } else {
          addOptions(whole, '어떻게 할까요?', [
            requestOption('이 요소를 위로 올리기', 'raise-above', whole.text),
            requestOption('부모 영역에서 잘리는지 확인하기', 'check-clipping', whole.text),
          ]);
        }
        continue;
      }
      if (scope.kind === 'condition') {
        after = 'condition';
        const isMissingToken = result.failures.some(({ reason }) => reason === 'token-not-found');
        if (isMissingToken && result.declarations.length === 0) {
          failures.push(...located);
          continue;
        }
        // 정도를 고르는 말은 값이 정해지지 않았으므로 기본값이 있을 때만 쓴다.
        if (
          result.declarations.length + (result.layoutIntents?.length ?? 0) === 0 ||
          (result.choices ?? []).some(({ kind }) => kind !== 'level')
        ) {
          const hint =
            (result.choices ?? []).flatMap((choice) =>
              choice.kind !== 'options' || choice.options[0]?.effect.type !== 'declare'
                ? []
                : choice.property === undefined
                  ? tokenPlaceHintOf(scope.viewport)
                  : tokenChoiceHintOf(choice.options),
            )[0] ?? vagueHintOf(scope.viewport);
          failures.push(failed(whole, 'condition-unclear', hint));
          continue;
        }
        if (result.layoutIntents?.some(isSelfIntent)) {
          failures.push(failed(whole, 'condition-unclear', SELF_PLACE_HINT));
          continue;
        }
        failures.push(...located);
        structured.push({
          kind: 'responsive',
          viewport: scope.viewport,
          declarations: result.declarations.map(({ property, value }) => ({ property, value })),
          text: whole.text.slice(0, STYLE_REQUEST_MAX_LENGTH),
          ...(result.layoutIntents === undefined ? {} : { intents: result.layoutIntents }),
        });
        continue;
      }

      const { state } = scope;
      after = 'state';
      if (/^(?:더\s*)?(?:진|짙)[하게은]+$/u.test(stripPolite(body.text))) {
        const fill = (name: string): ChoiceOption => ({
          label: `${name} 정하기`,
          effect: { type: 'replace-text', text: replaced(whole, `${marker} ${name} `) },
        });
        addOptions(
          whole,
          '무엇을 진하게 할까요?',
          [
            {
              label: '글자 굵게',
              effect: {
                type: 'declare',
                declarations: [{ property: 'font-weight', value: 'bold' }],
              },
            },
            fill('배경색'),
            fill('글자색'),
          ],
          state,
        );
        continue;
      }
      if (
        result.layoutIntents !== undefined ||
        result.choices?.some(({ kind }) => kind === 'nowrap')
      ) {
        failures.push(failed(whole, 'state-unclear', STATE_LAYOUT_HINT));
        continue;
      }
      // `배경 파란색, 마우스 올리면 빨간색` 은 바로 앞에서 바꾼 색 하나를 이어받는다.
      const [base] = before?.result.declarations ?? [];
      const inherited = COLOR_NAMES[base?.property ?? ''];
      if (
        result.declarations.length === 0 &&
        inherited !== undefined &&
        before !== null &&
        before.clause.scope.kind === 'default' &&
        before.result.declarations.length === 1 &&
        isPlainResult(before.result)
      ) {
        const colored = parsePlain(`${inherited} ${body.text}`);
        const { declarations: [color] = [], choices: [choice] = [] } = colored;
        if (
          colored.failures.length === 0 &&
          colored.layoutIntents === undefined &&
          (choice === undefined || choice.kind === 'options') &&
          colored.declarations.length + (colored.choices?.length ?? 0) === 1
        ) {
          add(
            {
              ...colored,
              declarations: color === undefined ? [] : [{ ...color, source: body.text }],
              choices: choice === undefined ? [] : [{ ...choice, source: body.text }],
            },
            marker,
            state,
          );
          continue;
        }
      }
      if (body.text === '') {
        failures.push(failed(whole, 'state-unclear'));
        continue;
      }
      add(result, marker, state);
      failures.push(...located);
    }
  }
  flush();

  const byKey = new Map<string, ParsedStyleDeclaration | StyleRequestChoice>();
  for (const { key, value } of entries) {
    byKey.delete(key);
    byKey.set(key, value);
  }
  const declarations: ParsedStyleDeclaration[] = [];
  const choices: StyleRequestChoice[] = [];
  for (const value of byKey.values()) {
    if ('kind' in value) {
      choices.push({ ...value, at: declarations.length });
    } else {
      declarations.push(value);
    }
  }
  if (transition !== null) {
    const changed = declarations.filter(({ state }) => state !== undefined);
    // 고르기를 기다리는 상태 변경은 고른 뒤에 채운다.
    if (changed.length > 0 || choices.some(({ state }) => state !== undefined)) {
      declarations.push({
        property: 'transition',
        value: transitionValueOf(changed.map(({ property }) => property)),
        source: transition.text,
      });
    } else {
      failures.push(failed(transition, 'transition-alone', TRANSITION_ALONE_HINT));
    }
  }
  if (structured.length > MAX_STRUCTURED_REQUESTS) {
    return reject(TOO_MANY_HINT);
  }
  return {
    declarations,
    failures,
    aiText: aiParts.join(', '),
    ...(saysDefault || transition !== null ? { saysDefault: true } : {}),
    ...(layoutIntents.length === 0 ? {} : { layoutIntents }),
    ...(choices.length === 0 ? {} : { choices }),
    ...(structured.length === 0 ? {} : { structured }),
  };
};
