import type { ServerResponse } from 'node:http';
import type { Readable } from 'node:stream';
import type { z } from 'zod';
import type {
  InvalidRequestError,
  TooManyRequestsError,
  TooManyRequestsReason,
} from '@csspicker/shared';

// spec §6.4.4 — 본문 zod 검증 실패 시 400 { error: 'invalid-request', issues }. CORS 헤더는 발행하지 않는다.
export const CHANGES_BODY_LIMIT_BYTES = 1024 * 1024;
export const SCREENSHOT_BODY_LIMIT_BYTES = 10 * 1024 * 1024;

export class HttpError extends Error {
  override name = 'HttpError';
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(`http ${status}`);
    this.status = status;
    this.body = body;
  }
}

const invalidRequest = (code: string, message: string): HttpError => {
  const body: InvalidRequestError = { error: 'invalid-request', issues: [{ code, message }] };
  return new HttpError(400, body);
};

/** 본문을 최대 maxBytes 까지 읽어 JSON 파싱한다. 초과·빈 본문·파싱 실패는 400 HttpError. */
export const readJson = (req: Readable, maxBytes: number): Promise<unknown> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;
    const fail = (error: unknown): void => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };
    const onData = (chunk: Buffer | string): void => {
      const buffer = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buffer.length;
      if (total > maxBytes) {
        req.off('data', onData);
        req.resume(); // 남은 본문은 버린다
        fail(invalidRequest('too_big', `request body exceeds ${maxBytes} bytes`));
        return;
      }
      chunks.push(buffer);
    };
    req.on('data', onData);
    req.once('error', fail);
    req.once('end', () => {
      if (settled) {
        return;
      }
      const text = Buffer.concat(chunks).toString('utf8');
      if (text.trim() === '') {
        fail(invalidRequest('invalid_json', 'request body is empty'));
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        fail(invalidRequest('invalid_json', 'request body is not valid JSON'));
        return;
      }
      settled = true;
      resolve(parsed);
    });
  });

export const BASE_RESPONSE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
});

export const sendJson = (
  res: ServerResponse,
  status: number,
  body: unknown,
  extraHeaders: Readonly<Record<string, string>> = {},
): void => {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    ...BASE_RESPONSE_HEADERS,
    ...extraHeaders,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  res.end(payload);
};

export const sendZodError = (res: ServerResponse, error: z.ZodError): void => {
  const body: InvalidRequestError = { error: 'invalid-request', issues: error.issues };
  sendJson(res, 400, body);
};

/** spec §6.4.4 · FR-05/FR-06 — 과부하·큐 초과 429 + `Retry-After` 헤더. */
export const sendTooManyRequests = (
  res: ServerResponse,
  reason: TooManyRequestsReason,
  retryAfterMs: number,
): void => {
  const body: TooManyRequestsError = { error: 'too-many-requests', reason, retryAfterMs };
  sendJson(res, 429, body, { 'Retry-After': String(Math.ceil(retryAfterMs / 1000)) });
};
