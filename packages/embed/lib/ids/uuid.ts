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

type CryptoLike = {
  randomUUID?: () => string;
  getRandomValues?: (array: Uint8Array) => Uint8Array;
};

/**
 * FR-09.5 — 항상 RFC 4122 UUID v4 형식을 반환한다.
 * crypto.randomUUID → crypto.getRandomValues → Math.random 순으로 폴백한다(비보안 컨텍스트 대응).
 */
export const uuidV4 = (): string => {
  const source = (globalThis as { crypto?: CryptoLike }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof source?.getRandomValues === 'function') {
    source.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** 로컬 changeId 생성. 서버 재키잉 전 프리뷰 Map 키로 쓰인다(B-01). clientChangeId 로도 쓰여 UUID v4 를 보장한다. */
export const newChangeId = (): string => uuidV4();
