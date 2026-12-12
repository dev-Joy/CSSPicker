// ③ FR-6 · AC-6 — SidePanel 루트 미확정 안내 배지 회귀 테스트.
// 데몬은 Origin 의 리스닝 프로세스 cwd 로 프로젝트 루트를 확정하므로(project-root-resolver),
// 아무것도 리스닝하지 않는 루프백 포트를 Origin 으로 쓴 항목은 rootResolutionSource='unresolved'
// 가 된다. SW 의 POST /changes 본문 첫 항목 Origin 만 그 포트로 치환해 실제 데몬 응답을 받고,
// SidePanel 큐 행에 배지·안내문이 렌더되는지(확정 항목은 미노출) 브라우저 DOM 으로 검증한다.
import { allocatePort } from '../../fixtures/ports';
import { test, expect } from '../../fixtures/stack';
import {
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

const BADGE = '[data-badge="project-root-unresolved"]';
const WARNING = '[data-warning="project-root-unresolved"]';

test('루트 미확정 항목에 프로젝트 루트 안내 배지가 렌더된다 (FR-6 · AC-6)', async ({ stack }) => {
  const sidePanel = await openSidePanel(stack);
  const consoleErrors: string[] = [];
  sidePanel.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(`console: ${message.text()}`);
    }
  });
  sidePanel.on('pageerror', (error) => {
    consoleErrors.push(`pageerror: ${error.message}`);
  });

  const rows = sidePanel.locator('[aria-label="배치 큐"] [data-change-id]');

  // 한 배치로 보낸다: items[0] = 첫 픽(미확정 대상), items[1] = 두 번째 픽(확정 음성 대조).
  // 메모 단독 초안은 전송 불가(E-08)이므로 각 초안에 Raw CSS 를 넣어 전송 가능 상태로 만든다.
  await pickFromSidePanel(stack, sidePanel, stack.page.getByRole('button', { name: '구독하기' }));
  await expect(sidePanel.locator('[data-selection-summary]')).toContainText('UpgradeButton');
  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'letter-spacing: 0.02em;');
  await pickFromSidePanel(stack, sidePanel, stack.page.getByRole('button', { name: '토큰 버튼' }));
  await expect(sidePanel.locator('[data-selection-summary]')).toContainText('TokenButton');
  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'letter-spacing: 0.03em;');
  await expect(rows).toHaveCount(2);

  const deadOrigin = `http://127.0.0.1:${await allocatePort()}`;
  await stack.sw.evaluate((origin) => {
    type FetchLike = typeof fetch;
    const target = self as unknown as { fetch: FetchLike; __csspickerOrigFetch?: FetchLike };
    if (target.__csspickerOrigFetch !== undefined) {
      return;
    }
    const original = target.fetch;
    target.__csspickerOrigFetch = original;
    target.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
      if (
        method === 'POST' &&
        new URL(url).pathname.endsWith('/changes') &&
        typeof init?.body === 'string'
      ) {
        const body = JSON.parse(init.body) as { items?: Array<Record<string, unknown>> };
        const items = body.items ?? [];
        const first = items[0];
        if (first === undefined) {
          return original(input, init);
        }
        // 리스너 없는 포트 Origin 으로 바꿔 cwdQuery=null → 루트 미확정 경로를 만든다.
        items[0] = { ...first, origin, pageUrl: `${origin}/` };
        return original(input, { ...init, body: JSON.stringify({ ...body, items }) });
      }
      return original(input, init);
    }) as FetchLike;
  }, deadOrigin);

  try {
    await sendPending(sidePanel);
    await expect
      .poll(() => sidePanel.evaluate(() => document.body.textContent ?? ''), { timeout: 15_000 })
      .toContain('2건을 전송했습니다.');

    // 루트 미확정 항목: 배지 + 안내문(git init 문구)이 실제 DOM 에 렌더된다.
    await expect(rows.nth(0)).toContainText('UpgradeButton.tsx');
    await expect(rows.nth(0).locator(BADGE)).toHaveText('루트 미확정');
    const warning = rows.nth(0).locator(WARNING);
    await expect(warning).toHaveAttribute('role', 'status');
    await expect(warning).toContainText('git init');

    // 확정 항목(표식 있는 fixture 루트): 배지·안내문 미노출.
    await expect(rows.nth(1)).toContainText('TokenButton.tsx');
    await expect(rows.nth(1).locator(BADGE)).toHaveCount(0);
    await expect(rows.nth(1).locator(WARNING)).toHaveCount(0);
  } finally {
    // SW fetch 원복(fixture 오염 방지) — 실패해도 반드시 실행한다.
    await stack.sw.evaluate(() => {
      type FetchLike = typeof fetch;
      const target = self as unknown as { fetch: FetchLike; __csspickerOrigFetch?: FetchLike };
      if (target.__csspickerOrigFetch !== undefined) {
        target.fetch = target.__csspickerOrigFetch;
        delete target.__csspickerOrigFetch;
      }
    });
  }

  expect(consoleErrors).toEqual([]);
  expect(stack.consoleErrors).toEqual([]);
});
