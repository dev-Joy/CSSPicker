// INT-20261225-003525 — JSON 응답 SSOT. Node `ServerResponse` 대신 구조적 타입만 요구한다.
export const BASE_RESPONSE_HEADERS: Readonly<Record<string, string>> =
  /* @__PURE__ */ Object.freeze({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });

export type JsonResponseTarget = {
  readonly headersSent: boolean;
  writeHead(status: number, headers: Record<string, string | number>): unknown;
  end(body: string): unknown;
  destroy(): unknown;
};

/** 호출부가 덮어쓸 수 없는 헤더(소문자). */
const PROTECTED_HEADERS: readonly string[] = [
  'content-type',
  'content-length',
  'x-content-type-options',
];

/** 헤더가 이미 전송됐으면 응답이 매달리지 않도록 연결을 끊는다. */
export const sendJson = (
  res: JsonResponseTarget,
  status: number,
  body: unknown,
  extraHeaders: Readonly<Record<string, string>> = {},
): void => {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const payload = JSON.stringify(body);
  const safeExtraHeaders = Object.fromEntries(
    Object.entries(extraHeaders).filter(
      ([name]) => !PROTECTED_HEADERS.includes(name.toLowerCase()),
    ),
  );
  res.writeHead(status, {
    ...BASE_RESPONSE_HEADERS,
    ...safeExtraHeaders,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': new TextEncoder().encode(payload).byteLength,
  });
  res.end(payload);
};
