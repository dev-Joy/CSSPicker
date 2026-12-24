// 회사 응답(unknown)을 예외 없이 훑기 위한 좁히기 도우미.
export type JsonRecord = Readonly<Record<string, unknown>>;

export const asRecord = (value: unknown): JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as JsonRecord) : {};

/** 배열이 아니면 빈 배열. 객체가 아닌 요소는 빈 객체로 바꾼다. */
export const asRecords = (value: unknown): readonly JsonRecord[] =>
  Array.isArray(value) ? value.map(asRecord) : [];

/** `type` 이 일치하는 블록의 `text` 를 이어 붙인다. 없으면 빈 문자열. */
export const joinText = (blocks: readonly JsonRecord[], type: string): string =>
  blocks
    .filter((block) => block.type === type && typeof block.text === 'string')
    .map((block) => block.text as string)
    .join('');
