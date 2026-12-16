// FR-5·Q3 — 키워드 값 선언의 세그먼트 선택지(extension 내부 UI 상수).
// 스냅샷 기본값 맵(dom-clone-snapshot)과 용도가 달라 재사용하지 않는다.

export const KEYWORD_OPTIONS = {
  display: ['block', 'inline', 'inline-block', 'flex', 'grid', 'none'],
  'flex-direction': ['row', 'row-reverse', 'column', 'column-reverse'],
  'align-items': ['stretch', 'flex-start', 'center', 'flex-end', 'baseline'],
  'justify-content': [
    'flex-start',
    'center',
    'flex-end',
    'space-between',
    'space-around',
    'space-evenly',
  ],
  'text-align': ['left', 'center', 'right', 'justify'],
} as const satisfies Readonly<Record<string, readonly string[]>>;

export type KeywordProperty = keyof typeof KEYWORD_OPTIONS;

export const keywordOptionsOf = (property: string): readonly string[] | null =>
  Object.hasOwn(KEYWORD_OPTIONS, property) ? KEYWORD_OPTIONS[property as KeywordProperty] : null;
