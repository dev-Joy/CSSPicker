// 로컬 id 생성 단일 지점 — crypto.randomUUID 우선, 미지원 환경은 시간·난수 폴백.

/** 로컬 changeId 생성. 서버 재키잉 전 프리뷰 Map 키로 쓰인다(B-01). */
export const newChangeId = (): string => {
  const source = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  return `draft-${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 10)}`;
};
