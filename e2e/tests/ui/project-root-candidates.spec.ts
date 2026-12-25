// INT-20261217-182318 — 루트 미확정 항목의 후보 표시·1클릭 고정·기존 항목 자동 재검증 E2E.
// 리스너 없는 루프백 포트를 Origin 으로 써 unresolved 항목을 만들고, 서로 다른 워크스페이스 루트의
// sourcePathHints 2개로 후보를 모호하게 만들어(자동 확정 금지, FR-02) 후보 목록을 표시한 뒤
// '이 폴더로 고정' 클릭 시 재등록 없이 change:revalidated 로 배지·안내문·정의 위치가 갱신되는지
// 브라우저 DOM 으로 검증한다. 후보 조회·고정 요청 Origin 도 같은 빈 포트로 치환한다.
import { join } from 'node:path';
import { allocatePort } from '../../fixtures/ports';
import { test, expect } from '../../fixtures/stack';
import { escapeCssAttrValue } from '../../support/selector';
import {
  domClickSelector,
  openAdvancedOptions,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

const BADGE = '[data-badge="project-root-unresolved"]';
const WARNING = '[data-warning="project-root-unresolved"]';
const CONTROLS = '[data-root-controls="project-root"]';
const CANDIDATE = '[data-project-root-candidate]';

test('루트 후보를 1클릭으로 고정하면 기존 미확정 항목이 자동 재검증된다 (FR-03·FR-04·FR-06)', async ({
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

  // 메모 단독 초안은 전송 불가(E-08)이므로 Raw CSS 를 넣어 전송 가능 상태로 만든다.
  await pickFromSidePanel(stack, sidePanel, stack.page.getByRole('button', { name: '구독하기' }));
  await expect(sidePanel.locator('[data-selection-summary]')).toContainText('UpgradeButton');
  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'letter-spacing: 0.02em;');
  await expect(rows).toHaveCount(1);
  await expect(rows.nth(0)).not.toContainText('정의 위치:');

  const deadOrigin = `http://127.0.0.1:${await allocatePort()}`;
  const hintPath = join(stack.workspaceRoot, 'src/components/UpgradeButton.tsx');
  // 두 번째 후보(다른 워크스페이스 루트)를 함께 넘겨 후보가 2개가 되게 한다(단일 후보는 자동 확정됨).
  const secondHintPath = join(stack.workspaceRoot, '..', 'vite-react18-mui-v5', 'src', 'App.tsx');
  await stack.page.evaluate(
    ({ origin, hint, secondHint }) => {
      type FetchLike = typeof fetch;
      const target = self as unknown as {
        fetch: FetchLike;
        __csspickerRootOrigFetch?: FetchLike;
        __csspickerRootPostChanges?: number;
      };
      if (target.__csspickerRootOrigFetch !== undefined) {
        return;
      }
      const original = target.fetch;
      target.__csspickerRootOrigFetch = original;
      target.__csspickerRootPostChanges = 0;
      target.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
        const rawUrl =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        const url = new URL(rawUrl, self.location.href);
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        if (
          method === 'POST' &&
          url.pathname.endsWith('/changes') &&
          typeof init?.body === 'string'
        ) {
          target.__csspickerRootPostChanges = (target.__csspickerRootPostChanges ?? 0) + 1;
          const body = JSON.parse(init.body) as { items?: Array<Record<string, unknown>> };
          const items = body.items ?? [];
          const first = items[0];
          if (first === undefined) {
            return original(input, init);
          }
          // 리스너 없는 포트 Origin + 서로 다른 루트의 소스 힌트 2개로 모호 후보(unresolved) 경로를 만든다.
          items[0] = {
            ...first,
            origin,
            pageUrl: `${origin}/`,
            sourcePathHints: [hint, secondHint],
          };
          return original(input, { ...init, body: JSON.stringify({ ...body, items }) });
        }
        if (method === 'GET' && url.pathname.endsWith('/project-roots/candidates')) {
          url.searchParams.set('origin', origin);
          return original(url.toString(), init);
        }
        if (
          method === 'POST' &&
          url.pathname.endsWith('/project-roots/bind') &&
          typeof init?.body === 'string'
        ) {
          const body = JSON.parse(init.body) as Record<string, unknown>;
          return original(input, { ...init, body: JSON.stringify({ ...body, origin }) });
        }
        return original(input, init);
      }) as FetchLike;
    },
    { origin: deadOrigin, hint: hintPath, secondHint: secondHintPath },
  );

  try {
    await sendPending(sidePanel);
    await expect
      .poll(() => panelText(sidePanel), { timeout: 15_000 })
      .toContain('1건을 전송했습니다.');

    const row = rows.nth(0);
    await expect(row).toContainText('UpgradeButton.tsx');
    await expect(row.locator(BADGE)).toHaveText('프로젝트 폴더 미확정');
    const warning = row.locator(WARNING);
    await expect(warning).toHaveAttribute('role', 'status');
    await expect(warning).toContainText('git init');

    // 자동 후보 조회로 안내문 아래 모호 후보 목록과 '이 폴더로 고정' 버튼이 표시된다.
    const controls = row.locator(CONTROLS);
    await expect(controls).toBeVisible();
    const candidates = row.locator(CANDIDATE);
    await expect(candidates).toHaveCount(2);
    const candidate = row.locator(
      `${CANDIDATE}[data-project-root-candidate="${escapeCssAttrValue(stack.workspaceRoot)}"]`,
    );
    await expect(candidate).toHaveCount(1);
    await expect(candidate).toContainText(hintPath);
    await expect(candidate).toContainText('이 폴더로 고정');

    const eventsBeforeBind = stack.ws.events.length;
    await domClickSelector(
      sidePanel,
      `${CONTROLS} ${CANDIDATE}[data-project-root-candidate="${escapeCssAttrValue(stack.workspaceRoot)}"] [data-action="bind-root-candidate"]`,
    );

    // 기존 항목이 재등록 없이 자동 재검증되어 배지·안내문·루트 컨트롤이 사라지고 정의 위치가 갱신된다.
    await expect(row.locator(BADGE)).toHaveCount(0);
    await expect(row.locator(WARNING)).toHaveCount(0);
    await expect(row.locator(CONTROLS)).toHaveCount(0);
    await expect(row).toContainText('정의 위치:');
    await expect(row).toContainText('UpgradeButton.tsx');
    await expect(rows).toHaveCount(1);

    const eventsAfterBind = stack.ws.events.slice(eventsBeforeBind);
    expect(eventsAfterBind.some((event) => event.type === 'change:pending')).toBe(false);
    const postChangesCount = await stack.page.evaluate(() => {
      const target = self as unknown as { __csspickerRootPostChanges?: number };
      return target.__csspickerRootPostChanges ?? 0;
    });
    expect(postChangesCount).toBe(1);

    // FR-04·E-07: 확정 후 QueueItemRow 컨트롤은 사라지지만 InspectorPanel 바인딩 섹션에
    // 고정 경로가 표시되고 '고정 해제'로 해제하면 unresolved/재선택 UI 가 복귀한다.
    const bindings = sidePanel.locator('[data-project-root-bindings]');
    await expect(bindings).toBeVisible();
    await expect(bindings).toContainText('http://127.0.0.1:');
    await expect(bindings).toContainText(stack.workspaceRoot);
    await expect(
      bindings.locator(`[data-project-root-binding="${escapeCssAttrValue(stack.workspaceRoot)}"]`),
    ).toHaveCount(1);

    await domClickSelector(
      sidePanel,
      '[data-project-root-bindings] [data-action="release-project-root"]',
    );
    await expect(
      bindings.locator(`[data-project-root-binding="${escapeCssAttrValue(stack.workspaceRoot)}"]`),
    ).toHaveCount(0);
    await expect(row.locator(BADGE)).toHaveText('프로젝트 폴더 미확정');
    await expect(row.locator(WARNING)).toBeVisible();
    await expect(row.locator(CONTROLS)).toBeVisible();
    await expect(row.locator(CANDIDATE)).toHaveCount(2);
  } finally {
    // page fetch 원복(fixture 오염 방지) — 실패해도 반드시 실행한다.
    await stack.page.evaluate(() => {
      type FetchLike = typeof fetch;
      const target = self as unknown as {
        fetch: FetchLike;
        __csspickerRootOrigFetch?: FetchLike;
        __csspickerRootPostChanges?: number;
      };
      if (target.__csspickerRootOrigFetch !== undefined) {
        target.fetch = target.__csspickerRootOrigFetch;
        delete target.__csspickerRootOrigFetch;
      }
    });
  }

  expect(consoleErrors).toEqual([]);
  expect(stack.consoleErrors).toEqual([]);
});
