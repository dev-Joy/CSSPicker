// 로컬 id 생성 단일 지점 — crypto.randomUUID 우선, 미지원 환경은 시간·난수 폴백.

const randomSuffix = (): string => Math.random().toString(16).slice(2, 10);

/**
 * crypto.randomUUID 우선 id 생성. 미지원 환경은 `${prefix}-${시간36진}-${suffix}` 폴백.
 * `fallbackSuffix` 를 생략하면 8자리 16진 난수를 쓴다.
 */
export const newId = (prefix: string, fallbackSuffix: () => string = randomSuffix): string => {
  const source = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  return `${prefix}-${Date.now().toString(36)}-${fallbackSuffix()}`;
};

/** 로컬 changeId 생성. 서버 재키잉 전 프리뷰 Map 키로 쓰인다(B-01). */
export const newChangeId = (): string => newId('draft');
