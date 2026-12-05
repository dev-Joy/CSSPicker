import assert from 'node:assert/strict';
import { request } from 'node:http';
import { TOKEN_HEADER } from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';

const requestWithHost = (
  port: number,
  path: string,
  host: string,
  token: string,
): Promise<{ status: number; body: string }> =>
  new Promise((resolve, reject) => {
    const req = request(
      { hostname: '127.0.0.1', port, path, method: 'GET', headers: { Host: host, [TOKEN_HEADER]: token } },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          body += chunk;
        });
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, body });
        });
      },
    );
    req.once('error', reject);
    req.end();
  });

// ③ FR-08 보안 거부 — Origin/Host/토큰/1회용 코드 규칙(운영 경로와 동일 미들웨어).
test('invalid Origin/Host/token/pair-code 요청이 401·403 으로 거부된다', async ({ stack }) => {
  const base = `http://127.0.0.1:${stack.daemon.port}`;
  const extensionOrigin = `chrome-extension://${stack.extensionId}`;

  const validNoOrigin = await fetch(`${base}/health`, {
    headers: { [TOKEN_HEADER]: stack.daemon.token },
  });
  assert.equal(validNoOrigin.status, 200);
  expect(((await validNoOrigin.json()) as { service?: unknown }).service).toBe('csspicker-daemon');

  const validExtensionOrigin = await fetch(`${base}/health`, {
    headers: { Origin: extensionOrigin, [TOKEN_HEADER]: stack.daemon.token },
  });
  assert.equal(validExtensionOrigin.status, 200);

  const invalidOriginHealth = await fetch(`${base}/health`, {
    headers: { Origin: 'https://evil.example', [TOKEN_HEADER]: stack.daemon.token },
  });
  assert.equal(invalidOriginHealth.status, 403);

  const invalidOriginChanges = await fetch(`${base}/changes`, {
    method: 'POST',
    headers: {
      Origin: 'https://evil.example',
      'content-type': 'application/json',
      [TOKEN_HEADER]: stack.daemon.token,
    },
    body: JSON.stringify({ items: [] }),
  });
  assert.equal(invalidOriginChanges.status, 403);

  const badToken = await fetch(`${base}/health`, {
    headers: { [TOKEN_HEADER]: '0'.repeat(64) },
  });
  assert.equal(badToken.status, 401);
  expect(await badToken.json()).toEqual({ error: 'unauthorized', repairRequired: true });

  const wrongHost = await requestWithHost(
    stack.daemon.port,
    '/health',
    'evil.example',
    stack.daemon.token,
  );
  assert.equal(wrongHost.status, 403);

  const extensionPairCode = await fetch(`${base}/pair/code`, {
    method: 'POST',
    headers: { Origin: extensionOrigin, [TOKEN_HEADER]: stack.daemon.token },
  });
  assert.equal(extensionPairCode.status, 403);

  const invalidCode = await fetch(`${base}/pair?code=not-a-real-code`);
  assert.equal(invalidCode.status, 401);
});
