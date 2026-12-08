/** non-null object 판정(배열 포함). 배열 제외가 필요하면 layer-3d/dom-sanitizer.ts 의 로컬 가드를 쓴다. */
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
