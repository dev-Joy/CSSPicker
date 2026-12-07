import assert from 'node:assert/strict';
import { PairCodeResponseSchema, TOKEN_HEADER } from '@csspicker/shared';
import { startStack, type Stack } from '../../fixtures/stack';
import { openSidePanel } from '../../support/ui';
import { test, expect } from '../../fixtures/stack';

const PAIRING_KEY = 'csspicker.pairing';

const storedPairingMatches = async (
  sw: Stack['sw'],
  port: number,
  token: string,
): Promise<boolean> => {
  const stored = await sw.evaluate(async (key) => chrome.storage.session.get(key), PAIRING_KEY);
  const pairing = stored[PAIRING_KEY] as { port?: unknown; token?: unknown } | undefined;
  return pairing?.port === port && pairing?.token === token;
};

// ③ FR-03/FR-08 — 운영 페어링: 코드 발급 → `/pair?code=` 자동 수령 → 동일 포트 health 인증 → 저장.
// 코어 직접 주입(pairing:'inject')을 쓰지 않고 테스트가 운영 흐름을 직접 수행한다.
test('운영 /pair?code= 자동 페어링이 storage 저장·connected 상태를 만든다', async () => {
  const stack = await startStack({
    fixtureName: 'vite-react19-shadcn-tw4',
    pairing: 'none',
    label: 'pairing',
  });
  try {
    const issued = await fetch(`http://127.0.0.1:${stack.daemon.port}/pair/code`, {
      method: 'POST',
      headers: { [TOKEN_HEADER]: stack.daemon.token },
    });
    assert.equal(issued.status, 200);
    const code = PairCodeResponseSchema.parse(await issued.json()).code;

    const pairPage = await stack.context.newPage();
    const response = await pairPage.goto(
      `http://127.0.0.1:${stack.daemon.port}/pair?code=${encodeURIComponent(code)}`,
      { waitUntil: 'domcontentloaded' },
    );
    assert.equal(response?.status(), 200);

    await expect
      .poll(() => storedPairingMatches(stack.sw, stack.daemon.port, stack.daemon.token), {
        timeout: 15_000,
      })
      .toBe(true);

    const health = await fetch(`http://127.0.0.1:${stack.daemon.port}/health`, {
      headers: { [TOKEN_HEADER]: stack.daemon.token },
    });
    assert.equal(health.status, 200);
    const healthBody = (await health.json()) as { service?: unknown };
    expect(healthBody.service).toBe('csspicker-daemon');

    const sidePanel = await openSidePanel(stack);
    await expect(sidePanel.locator('[data-connection="connected"]')).toBeVisible();

    // 재사용 코드는 401 이며 저장된 페어링을 덮어쓰지 않는다.
    const reuse = await stack.context.newPage();
    const reused = await reuse.goto(
      `http://127.0.0.1:${stack.daemon.port}/pair?code=${encodeURIComponent(code)}`,
      { waitUntil: 'domcontentloaded' },
    );
    expect(reused?.status()).toBe(401);
    expect(await storedPairingMatches(stack.sw, stack.daemon.port, stack.daemon.token)).toBe(true);

    // 무효 코드도 401.
    const invalid = await fetch(
      `http://127.0.0.1:${stack.daemon.port}/pair?code=not-a-real-code`,
    );
    expect(invalid.status).toBe(401);
    expect(await storedPairingMatches(stack.sw, stack.daemon.port, stack.daemon.token)).toBe(true);
  } finally {
    await stack.stop();
  }
});
