// INT-20261225-011028 — 기존 해석이 실패한 문장을 다시 읽기 위한 문장 정리·나누기·부정.
// 뜻을 하나로 정할 수 없으면 바꾸지 않는다. 바꾼 결과는 기존 파서가 다시 검증한다.

const blank = (match: string): string => ' '.repeat(match.length);

const PAIRED_QUOTE_PATTERN = /(["'])[^"'`;{}<>]*\1|“[^“”"'`;{}<>]*”|‘[^‘’"'`;{}<>]*’/gu;
const ARROW_PATTERN = /(?:[-=]+>|[→➔➜➝➞➡⇒⟶▶])\uFE0F?/gu;
// 꾸미는 이모지·자모만 지운다. `❌`·`🚷`·`ㄴㄴ` 처럼 뜻을 뒤집을 수 있는 나머지는 모르는 말로 남아 실패한다.
const DECORATION_PATTERN =
  /[😀-😏🙏👍👌💪❤♥💕💖✨⭐🌟🎉🎨🌈🔥💯](?:[\u{1F3FB}-\u{1F3FF}]|\uFE0F)*|[ㅋㅎㄱㅇㅠㅜ]+/gu;

/**
 * 안전 검증 전에 공백, 맨 끝 세미콜론, 짝이 맞는 따옴표, 화살표, 이모지·자모, 번호 목록만 정리한다.
 * 길이를 바꾸지 않으므로 위치가 입력과 같다. 탭 같은 제어 문자는 안전 검증이 거부하도록 남긴다.
 */
export const normalizeInput = (input: string): string => {
  const text = input
    .replace(/[^\S\t\v\f\r\n]/gu, ' ')
    .replace(/;\s*$/u, blank)
    .replace(PAIRED_QUOTE_PATTERN, (match) => ` ${match.slice(1, -1)} `)
    .replace(ARROW_PATTERN, (match) => '→'.padEnd(match.length))
    .replace(DECORATION_PATTERN, blank);
  let count = 0;
  return /^\s*1[.)]\s/u.test(text)
    ? text.replace(/(?<!\S)(\d{1,2})[.)]\s/gu, (match, digits) =>
        Number(digits) === count + 1 ? ((count += 1), ','.padEnd(match.length)) : match,
      )
    : text;
};

/** 입력의 `at` 위치에서 시작하는 조각. */
export type Piece = {
  readonly at: number;
  readonly text: string;
  /** 속성 이름을 앞말에서 물려받았으면 앞말이 바꾸던 속성(`배경 빨강 말고 파랑` 의 배경색). */
  readonly inherited?: string;
};

export const cutPiece = ({ at, text }: Piece, from: number, to?: number): Piece => {
  const raw = text.slice(from, to);
  return { at: at + from + raw.length - raw.trimStart().length, text: raw.trim() };
};

/** 조각이 가리키는 입력 원문. 지운 따옴표도 함께 보인다. */
export const originalOf = ({ at, text }: Piece, input: string): string => {
  const end = at + text.length;
  const quoteAt = (index: number): number => (/["'“”‘’]/u.test(input[index] ?? '') ? 1 : 0);
  return input.slice(at - quoteAt(at - 1), end + quoteAt(end)).trim();
};

export const splitPiece = (
  piece: Piece,
  pattern: RegExp,
  accepts: (before: string, after: string) => boolean = () => true,
): Piece[] => {
  const parts: Piece[] = [];
  let cursor = 0;
  for (const match of piece.text.matchAll(pattern)) {
    const end = match.index + match[0].length;
    if (accepts(piece.text.slice(cursor, match.index), piece.text.slice(end))) {
      parts.push(cutPiece(piece, cursor, match.index));
      cursor = end;
    }
  }
  parts.push(cutPiece(piece, cursor));
  return parts.filter((part) => part.text.length > 0);
};

/** `+`·`&` 와 붙여 쓴 `/`. */
export const SYMBOL_PATTERN = /(?<=[\p{L}\d%])(?:\s*[+&]\s*|\/)(?=[가-힣])/gu;
/** `빨강으로 두고` 는 설정이지만 `배경은 두고`·`원래대로 두고` 는 바꾸지 말라는 뜻이다(`REPLACE_PATTERN`). */
export const CONNECTIVE_PATTERN =
  /(?<=[\p{L}\d%)])(?:(?:(?<!칸|칸으)으?로)?\s*(?:(?:변경|수정)?하고(?:\s*나서)?|바꾸고|해\s*주시?고|하는데|만들고|이고)|으?(?<!대)로\s*두고)\s+/gu;
/** `배경 초록색에 글자는 흰색` 의 `에`. 앞이 색이 아니면 장소라서 나누지 않는다. */
export const COLOR_JOIN_PATTERN = /에\s+/gu;

/** 앞뒤 조각에도 걸리는 조건·부정·유지(`놔두고`·`빼고`·`둔 채`). 남은 이모지(`❌`)도 부정일 수 있다. 해석하지 못한 구절에만 쓴다. */
export const SCOPE_PATTERN =
  /[때땐면](?=[는만에엔도은\s:]|$)|에서|에만|경우|상태|이[하상]|미만|초과|화면|모바일|태블릿|폰(?!트)|모드|지\s?[마말]|말고|취소(?!선)|그만|않|싫|아[니닌]|금지|필요\s?없|(?:(?<![로광하크작굵]|그리)고서?|[는인한]데|되|채로?|면서)(?!\S)|유지|대신|외에|없이|\p{Extended_Pictographic}|(?<!\S)(?:안(?!쪽)|못(?!생)|별로|보다|노노|ㄴㄴ)/u;

export type PropertyOutline = {
  /** 문장이 속성 이름으로 시작할 때의 그 이름. */
  readonly leading: string | null;
  /** 첫 속성 이름 뒤의 말. */
  readonly value: string;
  readonly count: number;
};

const REPLACE_PATTERN =
  /(?:((?:(?:그대로|[놔냅]|유지)\s?)+[두하]고|(?<!(?<!대)로\s*)두고|(?:건\S*|손대)지\s?말고)|말고)\s+/u;

/**
 * `A 말고 B`·`A 두고 B` 에서 B 만 남긴다. 유지하라는 A 에 값이 있으면(`빨간 배경은 두고`) 지금 값인지 몰라 null. B 에 속성이 없으면 A 의 속성을 쓴다. 뜻이 불확실하면 null.
 * 앞말을 버려도 되는 것은 A 를 모두 해석했을 때뿐이다(`빨강 잊지 말고`·`100px 넘지 말고` 는 버리면 안 된다).
 * `만`·`도` 는 A 도 적용하라는 뜻일 수 있고, A 의 값이 여럿이면 어느 값을 부정하는지 모른다(`1px 실선 빨강 말고 파랑`).
 * 배치 구절의 `가로`·`세로` 는 너비·높이가 아니므로 A 의 속성을 B 에 붙이지 않는다.
 */
export const resolveNegation = (
  chunk: Piece,
  outline: (text: string) => PropertyOutline,
  propertyOf: (text: string) => string | null,
  isLayout: (text: string) => boolean,
): Piece | null => {
  const match = REPLACE_PATTERN.exec(chunk.text);
  if (match === null) {
    return chunk;
  }
  const before = chunk.text
    .slice(0, match.index)
    .trim()
    .replace(/(?:하|바꾸)지$/u, '');
  const after = cutPiece(chunk, match.index + match[0].length);
  const { leading, value } = outline(before);
  const property = propertyOf(before);
  const next = outline(after.text);
  const isSpace = /^(?:(?:padding|margin)-|choice:(?:level:space|space-side))/u.test(
    property ?? '',
  );
  // 여백은 값(마지막 말)만 바꿔 말한 방향을 지킨다(`패딩 위쪽 5px 말고 10px`).
  const [first = ''] = after.text.split(/고\s/u);
  const spaceStem = isSpace && outline(first).count === 0 ? before.replace(/\S+\s*$/u, '') : '';
  if (
    before.includes('만') ||
    /(?<!투명)도(?:\s|$)/u.test(`${before} ${after.text}`) ||
    (spaceStem === '' &&
      !isLayout(before) &&
      /(?<!완전|완전히)\s/u.test(value.replace(/\(.*\)/u, ''))) ||
    ((leading === null || value.length > 0) && (match[1] !== undefined || property === null))
  ) {
    return null;
  }
  if (spaceStem !== '') {
    return /\d/u.test(spaceStem) || /^(?:위|아래|왼|오른|좌우|양옆|상|하단)/u.test(after.text)
      ? null
      : { at: chunk.at, text: spaceStem + after.text };
  }
  if (
    isSpace &&
    next.leading !== null &&
    /(?:top|right|bottom|left)$/u.test(property ?? '') &&
    /패딩|여백|마진|padding|margin/iu.test(after.text)
  ) {
    return null;
  }
  if (isLayout(before) && /^(?:가로|세로)/u.test(after.text) && !isLayout(after.text)) {
    return null;
  }
  if ((value.length > 0 || leading === null) && isLayout(after.text)) {
    return after;
  }
  if (next.leading !== null) {
    // `뾰족하게`·`반투명` 처럼 속성을 말하지 않은 말은 앞말과 다른 속성일 수 있다.
    return ` ${first}`.includes(` ${next.leading.slice(0, 2)}`) ? after : null;
  }
  if (isLayout(before)) {
    return null;
  }
  if (value.length > 0) {
    return { at: chunk.at, text: `${leading} ${after.text}`, inherited: property ?? '' };
  }
  return next.count > 0 && leading === null ? after : null;
};
