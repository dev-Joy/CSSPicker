import { validateStylePreviewDeclaration } from '@csspicker/shared';
import { stripPolite } from '../style-request/rewrite-phrase';
import type { LayoutIntent } from './layout-intent';

// INT-20261225-011031 §6.5 — 배치를 말하는 구절을 의도로 바꾼다. 모르는 말이 남으면 null.

type Unsourced<T> = T extends unknown ? Omit<T, 'source'> : never;

export type LayoutPhrase =
  | { readonly intent: Unsourced<LayoutIntent> }
  | { readonly reason: 'invalid-value' | 'relative-or-ambiguous'; readonly hint?: string };

const MAX_LENGTH = 60;
const CANDIDATE = /간격|gap|나란히|줄에|배열|가로|세로|가운데|중앙|양쪽|붙어|flex|플렉스/i;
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

const NUMERALS = '한|두|세|네|다섯|여섯|일곱|여덟|아홉|열'.split('|');
const NUMERAL_NAMES = '하나|둘|셋|넷'.split('|');

const countOf = (word: string): number =>
  /^\d/.test(word)
    ? Number(word)
    : Math.max(NUMERALS.indexOf(word), NUMERAL_NAMES.indexOf(word)) + 1;

const columnsOf = (count: number): LayoutPhrase =>
  count >= 1 && count <= 24
    ? { intent: { kind: 'columns', count } }
    : { reason: 'invalid-value', hint: '1~24 사이로 적어 주세요' };

const axisOf = (word: string | undefined): 'horizontal' | 'vertical' =>
  word === '가로' ? 'horizontal' : 'vertical';

export const parseLayoutPhrase = (phrase: string): LayoutPhrase | null => {
  if (phrase.length > MAX_LENGTH || !CANDIDATE.test(phrase)) {
    return null;
  }
  const polite = stripPolite(phrase);
  // 공백을 지우면 `10 20` 이 1020 이 된다.
  if (/(?:간격|gap|줄에|배열).*[\d.]\s+[\d.]|[\d.]\s+[\d.].*배열/i.test(polite)) {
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
