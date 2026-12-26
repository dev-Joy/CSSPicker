// INT-20261225-003525 — 비밀 마스킹 SSOT. embed 번들에도 포함되므로 Node 전용 API를 쓰지 않는다.
export const REDACTED = '[REDACTED]';

const TOKEN_SHAPE_RE = /\b[0-9a-f]{64}\b/gi;

/** 등록된 비밀값을 치환한다. 빈 값은 무시하고, 부분 문자열 선치환을 막기 위해 긴 값부터 처리한다. */
export const redactSecrets = (text: string, secrets: readonly string[]): string => {
  const ordered = secrets
    .filter((secret) => secret.length > 0)
    .toSorted((a, b) => b.length - a.length);
  let result = text;
  for (const secret of ordered) {
    result = result.split(secret).join(REDACTED);
  }
  return result;
};

/** 페어링 토큰 형태(64자 hex)를 치환한다. */
export const redactTokenShapes = (text: string): string => text.replace(TOKEN_SHAPE_RE, REDACTED);
