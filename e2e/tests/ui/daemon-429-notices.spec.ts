// ③ FR-05 · FR-06 · FR-10 / AC-05 · AC-06 · AC-10 — embed 패널 429 안내 회귀 테스트.
// queue-full(실데몬 큐 1000건 포화)과 concurrency-limit(page fetch 429 치환) 두 분기가
// 과부하/큐 초과 안내를 렌더하고 로컬 draft 를 유지하며 console error 0건임을 보존 검증한다.
import { randomUUID } from 'node:crypto';
import { TOKEN_HEADER, type PendingChangeDraftInput } from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import {
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

const QUEUE_FILL_TOTAL = 1_000;
const BATCH_SIZE = 100;

const bulkDraft = (index: number): PendingChangeDraftInput => ({
  clientChangeId: randomUUID(),
  origin: 'http://localhost:4000',
  pageUrl: 'http://localhost:4000/',
  tabId: 1,
  reactTarget: {
    fiberKey: '__reactFiber$',
    location: { file: 'src/components/Button.tsx', line: 1, column: 1, source: 'debugSource' },
    componentChain: [{ name: 'Button', isUserCode: true }],
    slotSelector: 'button',
    scope: 'instance',
  },
  styleContext: {
    detectedSystem: 'plain-css',
    cssLayers: [],
    hasUnlayeredConflict: false,
    recommendedEdit: 'plain-css-file',
  },
  changes: [],
  rawCss: `.bulk-${index} { color: red; }`,
});

test('사이드패널 429 과부하/큐 초과 안내가 렌더되고 draft 가 유지된다 (console error 0)', async ({
  stack,
}) => {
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

  const rows = sidePanel.locator('[aria-label="변경 대기열"] [data-change-id]');
  const daemonUrl = `http://127.0.0.1:${stack.daemon.port}`;
  const headers = { 'content-type': 'application/json', [TOKEN_HEADER]: stack.daemon.token };

  // 편집 초안 1건을 만들고 전송 가능 상태(Raw CSS)로 만든다.
  await pickFromSidePanel(
    stack,
    sidePanel,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  await expect(rows).toHaveCount(1);
  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'letter-spacing: 0.02em;');

  const queuedIds: string[] = [];
  try {
    // ① queue-full: 실제 데몬 활성 큐를 상한(1000)까지 채운다(FR-05).
    for (let batch = 0; batch < QUEUE_FILL_TOTAL / BATCH_SIZE; batch += 1) {
      const items = Array.from({ length: BATCH_SIZE }, (_, offset) =>
        bulkDraft(batch * BATCH_SIZE + offset),
      );
      const response = await fetch(`${daemonUrl}/changes`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ items }),
      });
      expect(response.status, `queue fill batch ${batch + 1}`).toBe(200);
      const body = (await response.json()) as { changes: ReadonlyArray<{ id: string }> };
      queuedIds.push(...body.changes.map((change) => change.id));
    }
    expect(queuedIds).toHaveLength(QUEUE_FILL_TOTAL);

    await sendPending(sidePanel);
    await expect(sidePanel.locator('[data-cp-embed-panel]')).toContainText(
      '대기열이 가득 찼습니다(1000건). 기존 변경을 처리한 뒤 다시 시도하세요.',
    );
    // 429 이후에도 로컬 draft 를 유지한다(자동 재시도·폐기 없음 — FR-10).
    await expect(rows).toHaveCount(1);

    // ② concurrency-limit: 패널 page fetch 만 429 로 치환해 같은 UI 분기를 결정적으로 검증한다(FR-06).
    await stack.page.evaluate(() => {
      const target = self as unknown as { fetch: typeof fetch; __csspickerOrigFetch?: typeof fetch };
      const original = target.fetch;
      target.__csspickerOrigFetch = original;
      target.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        if (method === 'POST' && new URL(url).pathname.endsWith('/changes')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: 'too-many-requests',
                reason: 'concurrency-limit',
                retryAfterMs: 1_000,
              }),
              { status: 429, headers: { 'content-type': 'application/json' } },
            ),
          );
        }
        return original(input, init);
      }) as typeof fetch;
    });

    await sendPending(sidePanel);
    await expect(sidePanel.locator('[data-cp-embed-panel]')).toContainText(
      '데몬이 바쁩니다. 잠시 후 다시 시도하세요.',
    );
    await expect(rows).toHaveCount(1);
  } finally {
    // page fetch 원복(fixture 오염 방지) — 실패해도 반드시 실행한다.
    await stack.page.evaluate(() => {
      const target = self as unknown as { fetch: typeof fetch; __csspickerOrigFetch?: typeof fetch };
      if (target.__csspickerOrigFetch !== undefined) {
        target.fetch = target.__csspickerOrigFetch;
        delete target.__csspickerOrigFetch;
      }
    });

    // 큐 정리: 적재분을 applied 로 종결해 활성 큐를 비운다(fixture 상태 오염 방지).
    if (queuedIds.length > 0) {
      const cleanup = await fetch(`${daemonUrl}/changes/applied`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ids: queuedIds }),
      });
      expect(cleanup.status, 'queue cleanup').toBe(200);
    }
  }

  // 의도적으로 유발한 429 fetch 가 Chromium 에 기록하는 네트워크 resource 로그만 허용한다.
  const unexpectedConsoleErrors = (entries: readonly string[]): readonly string[] =>
    entries.filter(
      (entry) =>
        !(
          entry.startsWith('console: Failed to load resource:') &&
          entry.includes('status of 429')
        ),
    );
  expect(unexpectedConsoleErrors(consoleErrors)).toEqual([]);
  expect(unexpectedConsoleErrors(stack.consoleErrors)).toEqual([]);
});
