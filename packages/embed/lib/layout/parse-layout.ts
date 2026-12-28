import { validateStylePreviewDeclaration } from '@csspicker/shared';
import { stripPolite } from '../style-request/rewrite-phrase';
import type { UnsourcedChoice } from '../style-request/style-choice';
import type { LayoutIntent } from './layout-intent';
import { REORDER_HINT } from './resolve-self-layout';

// INT-20261225-011031 §6.5 — 배치를 말하는 구절을 의도로 바꾼다. 모르는 말이 남으면 null.

type Unsourced<T> = T extends unknown ? Omit<T, 'source'> : never;

export type LayoutPhrase =
  | { readonly intent: Unsourced<LayoutIntent> }
  | { readonly choice: UnsourcedChoice }
  | {
      readonly reason: 'invalid-value' | 'relative-or-ambiguous' | 'unsupported-property';
      readonly hint?: string;
    };

const MAX_LENGTH = 60;
const CANDIDATE =
  /간격|gap|나란히|줄에|배열|가로|세로|가운데|중앙|양쪽|붙어|flex|플렉스|줄|wrap|만|공간|자리|나머지|칸|앞|뒤|처음|마지막/i;
const ENDING =
  '(?:끝)?(?:으?로)?(?:정렬|배치)?(?:해|하게|맞춰|맞추기|보내|옮겨|놓아|놔|둬|벌려|띄워|바꿔)?(?:줄수있(?:나요|어요?|을까요)|줄래요?|주세요|줘요?)?\\??$';
const pattern = (source: string): RegExp => new RegExp(`^${source}${ENDING}`);

const COLUMNS = pattern('한줄에(?:(\\d+|[가-힣]{1,2})(?:개|칸)|(하나|둘|셋|넷))씩?');
const MATRIX = pattern('(\\d+)[*x×](\\d+)배열');
const ROW = pattern('(?:가로|옆으)로나란히');
const COLUMN = pattern('세로로(?:나란히|쌓(?:아|기|게)?)');
const FLEX = pattern('(?:flex|플렉스)');
const GAP = pattern(
  '(?:요소사이)?(가로|세로)?(?:간격|gap)[은는을를이]?(?:(-?[\\d.]+)([a-z%]*)|없애|없이|없게)',
);
const ALIGN = pattern('(가로|세로)로?(가운데|중앙|왼쪽|오른쪽|위쪽?|아래쪽?)');
const CENTER = /^(?:가운데|중앙)(?:으로|로|에)(?:보내|옮겨|놓아|놔|둬|맞춰)?(?:주세요|줘요?)?$/;
const DISTRIBUTE = pattern('양쪽(?:끝|(?=으로(?:벌려|띄워)))');
const CROWDED = /^너무붙어있(?:어요?|네요?|음|다)?$/;

// INT-20261225-011033 — 줄바꿈과 선택 요소 하나의 배치. 모르는 말이 남지 않게 말끝까지 정해 둔다.
const DONE =
  '(?:(?:해|하게|되게|돼|시켜)?(?:줄수있(?:나요|어요?|을까요)|줄래요?|주세요|줘요?|주고)?)?\\??$';
const exact = (source: string): RegExp => new RegExp(`^${source}${DONE}`);

const WRAP = exact(
  '(?:(?:요소가?)?(?:넘치면|안들어가면|(?:자리|공간)가?(?:없으면|모자라면|부족하면))(?:다음|아래|밑)줄로?(?:넘어가게?|넘겨|내려가게?|내려|보내|가게)?|(?:flex-?)?wrap)',
);
const NO_WRAP = exact('줄바꿈(?:이|을|은)?(?:안되게|안되도록|안하게|금지|막아|없이|없게|없애)');
/** 요소 하나만 가리키는 말. 없으면 무엇을 옮기라는 말인지 알 수 없다. */
const ONLY =
  '(?:(?:이|요|저|그)(?:것|거|요소|버튼|카드|박스|상자|영역|제목|본문|이미지|사진|아이콘|링크|메뉴|항목)만)';
const MOVE = '(?:보내|옮겨|밀어|붙여|놓아|놔|둬|두기|가게|이동|맞춰|올려|내려|배치)?';
const PLACE = exact(
  `${ONLY}(?:맨|제일|가장)?(왼쪽|좌측|오른쪽|우측|위쪽?|상단|아래쪽?|하단|가운데|중앙)(?:끝(?:쪽)?)?(?:으?로|에)?${MOVE}`,
);
const FILL = exact(
  `${ONLY}?(?:(?:남[는은]|나머지|빈)(?:공간|자리)|나머지)(?:를|을|은|는)?(?:전부|모두|다|꽉|가득)*(?:채워|채우기|채우게|차게|차지)`,
);
const SPAN = exact(
  `${ONLY}?(?:가로로?)?(-?[\\d.]+|[가-힣]{1,2})칸(?:을|만)?(?:차지|병합|합쳐|합치기|쓰게|으로(?:합쳐|병합|늘려|넓혀|줄여|되돌려|돌려))?`,
);
/** 부모를 몇 칸으로 나누라는 말일 수도 있다. */
const SPLIT = /^(?:가로로?)?(?:\d+|[가-힣]{1,2})칸으로(?!합쳐|병합|늘려|넓혀|줄여|되돌려|돌려)/;
const SPLIT_HINT = '"한 줄에 3개씩" 또는 "두 칸 차지하게"처럼 적어 주세요';
const REORDER = exact(
  `(?:${ONLY}|(?:이|요|저|그)(?:것|거|요소|버튼|카드)?(?:을|를)?)?(?:순서를?)?(?:맨|제일|가장)?(?:앞|뒤|처음|마지막)(?:쪽)?(?:으?로|에)${MOVE}`,
);
const PLACES = [
  ['left', /^[왼좌]/],
  ['right', /^[오우]/],
  ['top', /^[위상]/],
  ['bottom', /^[아하]/],
] as const;

const NUMERALS = '한|두|세|네|다섯|여섯|일곱|여덟|아홉|열'.split('|');
const NUMERAL_NAMES = '하나|둘|셋|넷'.split('|');

const countOf = (word: string): number =>
  /^\d/.test(word)
    ? Number(word)
    : Math.max(NUMERALS.indexOf(word), NUMERAL_NAMES.indexOf(word)) + 1;

const countedOf = (kind: 'columns' | 'span', count: number): LayoutPhrase =>
  count >= 1 && count <= 24 && (kind === 'columns' || Number.isInteger(count))
    ? { intent: { kind, count } }
    : { reason: 'invalid-value', hint: '1~24 사이로 적어 주세요' };

const columnsOf = (count: number): LayoutPhrase => countedOf('columns', count);

const axisOf = (word: string | undefined): 'horizontal' | 'vertical' =>
  word === '가로' ? 'horizontal' : 'vertical';

export const parseLayoutPhrase = (phrase: string): LayoutPhrase | null => {
  if (phrase.length > MAX_LENGTH || !CANDIDATE.test(phrase)) {
    return null;
  }
  const polite = stripPolite(phrase);
  // 공백을 지우면 `10 20` 이 1020 이 된다.
  if (/(?:간격|gap|줄에|배열).*[\d.]\s+[\d.]|[\d.]\s+[\d.].*(?:배열|칸)/i.test(polite)) {
    return { reason: 'relative-or-ambiguous' };
  }
  const text = polite.replace(/\s+/g, '').toLowerCase();
  if (ROW.test(text)) {
    return { intent: { kind: 'direction', value: 'row' } };
  }
  if (COLUMN.test(text)) {
    return { intent: { kind: 'direction', value: 'column' } };
  }
  if (FLEX.test(text)) {
    return { intent: { kind: 'direction', value: 'flex' } };
  }
  if (DISTRIBUTE.test(text)) {
    return { intent: { kind: 'distribute' } };
  }
  if (CENTER.test(text)) {
    return { intent: { kind: 'align', axis: 'choose', value: 'center' } };
  }
  if (CROWDED.test(text)) {
    return {
      reason: 'relative-or-ambiguous',
      hint: '배치의 요소 사이 간격에서 숫자를 정해 주세요',
    };
  }
  if (WRAP.test(text)) {
    return { intent: { kind: 'wrap', value: 'wrap' } };
  }
  if (NO_WRAP.test(text)) {
    return { choice: { kind: 'nowrap' } };
  }
  if (FILL.test(text)) {
    return { intent: { kind: 'fill' } };
  }
  if (REORDER.test(text)) {
    return { reason: 'unsupported-property', hint: REORDER_HINT };
  }
  const place = PLACE.exec(text)?.[1];
  if (place !== undefined) {
    const to = PLACES.find(([, word]) => word.test(place))?.[0] ?? 'center';
    return { intent: { kind: 'self-place', to } };
  }
  // 말끝을 떼면 `칸으로 해줘` 의 `으로` 도 사라지므로 원문을 본다.
  if (SPLIT.test(phrase.replace(/\s+/g, ''))) {
    return { reason: 'relative-or-ambiguous', hint: SPLIT_HINT };
  }
  const span = SPAN.exec(text)?.[1];
  if (span !== undefined && (/\d/.test(span) || countOf(span) > 0)) {
    return countedOf('span', countOf(span));
  }
  const columns = COLUMNS.exec(text);
  if (columns !== null) {
    const word = columns[1] ?? columns[2] ?? '';
    const count = countOf(word);
    return count === 0 && !/^\d/.test(word) ? null : columnsOf(count);
  }
  const matrix = MATRIX.exec(text);
  if (matrix !== null) {
    return Number(matrix[1]) === Number(matrix[2])
      ? columnsOf(Number(matrix[1]))
      : { reason: 'relative-or-ambiguous', hint: '"한 줄에 3개씩"처럼 적어 주세요' };
  }
  const gap = GAP.exec(text);
  if (gap !== null) {
    const amount = Number(gap[2] ?? 0);
    const value = amount === 0 ? '0' : `${amount}${gap[3] || 'px'}`;
    return amount >= 0 && validateStylePreviewDeclaration('row-gap', value).ok
      ? {
          intent: { kind: 'gap', axis: gap[1] === undefined ? 'both' : axisOf(gap[1]), value },
        }
      : { reason: 'invalid-value' };
  }
  const align = ALIGN.exec(text);
  if (align !== null) {
    const word = align[2] ?? '';
    const value = /^[가중]/.test(word) ? 'center' : /^[왼위]/.test(word) ? 'start' : 'end';
    const axis = axisOf(align[1]);
    return value !== 'center' && /^[왼오]/.test(word) !== (axis === 'horizontal')
      ? null
      : { intent: { kind: 'align', axis, value } };
  }
  return null;
};
