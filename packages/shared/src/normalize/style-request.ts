// C0(\t·\n 제외 — \r 포함 제거)·DEL·C1(U+0080–U+009F)·Soft Hyphen(U+00AD)·Zero-Width(U+200B–U+200F, U+FEFF)·
// BiDi(U+202A–U+202E, U+2066–U+2069, U+061C ALM)·Invisible/Format(U+180E, U+2060–U+2064, U+206A–U+206F)·Unicode Tag(U+E0000–U+E007F) 제거.
// 비가시 채움/블랭크(U+115F, U+3164, U+FFA0, U+2800)·결합 자소 결합자(CGJ U+034F)·Interlinear annotation
// anchor(U+FFF9)·Unicode variation selector(U+FE00–U+FE0F, U+E0100–U+E01EF)도 제거(D4 확장 — 2026-12-07).
const STYLE_REQUEST_DISALLOWED_CHARS_RE =
  // oxlint-disable-next-line no-control-regex, no-misleading-character-class -- 제어/비가시 문자 제거가 목적(D-06④)
  /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u034F\u061C\u115F\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\u206A-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;

export const sanitizeStyleRequest = (value: string): string =>
  value.replace(STYLE_REQUEST_DISALLOWED_CHARS_RE, '');

/** sanitize 후 trim. 결과가 비면 undefined(미입력 취급) — 전송 불변식·저장 정규화의 단일 기준. */
export const normalizeStyleRequest = (value: string | undefined): string | undefined => {
  if (value === undefined) return undefined;
  const normalized = sanitizeStyleRequest(value).trim();
  return normalized.length > 0 ? normalized : undefined;
};
