// INT-20261225-011035 — 반영 완료 뒤 화면 값 확인. 예제 소스는 건드리지 않고 화면 갱신만 흉내 낸다.
import assert from 'node:assert/strict';
import type { AppliedResponse, McpListPendingResult } from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import { waitForInspectorReady } from '../../support/inspector';
import {
  domClickButton,
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  setTextValue,
} from '../../support/ui';

/** 마지막 측정(10초)까지 기다린다. */
const SETTLED = { timeout: 15_000 };

const buttonOf = (page: Page, name: string): Locator => page.getByRole('button', { name });
const summary = (page: Page): Locator => page.locator('[data-verify-summary]');
const queue = (page: Page): Locator => page.locator('[aria-label="변경 대기열"]');

/** 에이전트가 소스를 고쳐 화면이 바뀐 상태를 흉내 낸다. */
const restyle = (target: Locator, css: string): Promise<void> =>
  target.evaluate((element, text) => {
    (element as HTMLElement).style.cssText = text;
  }, css);

const draft = async (stack: Stack, target: Locator, css: string): Promise<void> => {
  await pickFromSidePanel(stack, stack.page, target);
  await openAdvancedOptions(stack.page);
  await setTextValue(stack.page, '#raw-css', css);
};

const send = async (page: Page, count: number): Promise<void> => {
  // 고를 때 페이지 요소로 간 포커스가 실제 사용처럼 패널로 옮겨 가야 잰다(FR-6). DOM click 은 옮기지 않는다.
  await queue(page).getByRole('button', { name: '초안 모두 전송' }).click();
  await expect(page.getByText(`${count}건을 전송했습니다.`)).toBeVisible();
  // 고른 요소 위에 마우스가 남아 있으면 재지 않는다(FR-6).
  await page.mouse.move(1, 1);
};

const markApplied = async (stack: Stack): Promise<void> => {
  const { changes, claimToken } = await stack.mcp.callTool<McpListPendingResult>(
    'list_pending_changes',
    { workspaceRoot: stack.workspaceRoot, claim: true },
  );
  assert.ok(claimToken !== undefined && changes.length > 0);
  await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: changes.map(({ id }) => id),
    claimToken,
  });
};

const attributesOf = (target: Locator): Promise<string[]> =>
  target.evaluate((element) =>
    Array.from(element.attributes, ({ name, value }) => `${name}=${value}`).toSorted(),
  );

test('맞은 건수와 다른 값을 보여 주고 다시 확인은 재전송하지 않는다 (AC-1·AC-2·AC-12·AC-13)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const [subscribe, token, compare] = ['구독하기', '토큰 버튼', '플랜 비교'].map((name) =>
    buttonOf(page, name),
  ) as [Locator, Locator, Locator];
  const posts: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/changes')) {
      posts.push(request.url());
    }
  });
  await draft(stack, subscribe, 'color: blue; border: 2px solid #3b82f6;');
  await draft(stack, token, 'padding: 16px;');
  await draft(stack, compare, 'font-size: 1.25em;');
  await send(page, 3);

  await restyle(subscribe, 'color: rgb(0, 0, 255); border: 2px solid rgb(59, 130, 246)');
  await restyle(token, 'padding: 12px');
  const parentSize = await compare.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element.parentElement ?? element).fontSize),
  );
  await restyle(compare, `font-size: ${parentSize * 1.25}px`);
  await markApplied(stack);

  await expect(queue(page).getByText('확인 중…').first()).toBeVisible();
  await expect(summary(page)).toHaveText('3건 중 2건 반영됨', SETTLED);
  await expect(queue(page)).toContainText('padding: 요청 16px / 현재 12px');

  await restyle(token, 'padding: 16px');
  const before = await attributesOf(token);
  await domClickButton(page, '다시 확인', '[aria-label="변경 대기열"]');
  await expect(summary(page)).toHaveText('3건 중 3건 반영됨');
  expect(await attributesOf(token)).toEqual(before);
  expect(posts).toHaveLength(1);
  expect(stack.consoleErrors).toEqual([]);
});

test('늦게 갱신되는 화면은 중간 실패 없이 반영됨으로 끝난다 (AC-6)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = buttonOf(page, '구독하기');
  await draft(stack, target, 'letter-spacing: 0.02em;');
  await send(page, 1);
  await markApplied(stack);
  await expect(queue(page).getByText('확인 중…')).toBeVisible();
  await page.waitForTimeout(2_000);
  expect(await queue(page).textContent()).not.toMatch(/현재|확인 불가/);
  await restyle(target, 'letter-spacing: 0.02em');
  await expect(summary(page)).toHaveText('1건 중 1건 반영됨', SETTLED);
});

test('다른 미리보기가 켜진 요소는 성공으로 보지 않는다 (AC-5)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = buttonOf(page, '구독하기');
  await draft(stack, target, 'letter-spacing: 0.02em;');
  await send(page, 1);
  await draft(stack, target, 'opacity: 0.9;');
  await page.mouse.move(1, 1);
  await restyle(target, 'letter-spacing: 0.02em');
  await markApplied(stack);
  await expect(summary(page)).toHaveText('1건 중 0건 반영됨 · 1건 확인 불가', SETTLED);
  await expect(queue(page)).toContainText('확인 불가 — 다른 미리보기가 켜져 있습니다');
});

test('% 너비는 블록 부모에서 맞고 flex 안에서 다르면 확인 불가다 (AC-4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = buttonOf(page, '구독하기');
  const parent = target.locator('xpath=..');
  await draft(stack, target, 'width: 50%;');
  await send(page, 1);
  await restyle(target, 'width: 50%; max-width: 60px');
  await markApplied(stack);
  await expect(summary(page)).toHaveText('1건 중 0건 반영됨 · 1건 확인 불가', SETTLED);

  await restyle(parent, 'display: block');
  await restyle(target, 'width: 50%');
  await domClickButton(page, '다시 확인', '[aria-label="변경 대기열"]');
  await expect(summary(page)).toHaveText('1건 중 1건 반영됨');
});

test('새로고침 뒤 요약만 보이고 저장소에 토큰·메모·문장이 없다 (AC-10)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await draft(stack, buttonOf(page, '구독하기'), 'letter-spacing: 0.02em;');
  await setTextValue(page, '#edit-style-request', 'e2e-private-sentence');
  await send(page, 1);
  const stored = await page.evaluate(() => sessionStorage.getItem('__csspicker_verify__') ?? '');
  expect(stored).toContain('letter-spacing');
  expect(stored).not.toContain('e2e-private-sentence');
  expect(stored.includes(stack.daemon.token)).toBe(false);

  await markApplied(stack);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForInspectorReady(page);
  await page.mouse.move(1, 1);
  await restyle(buttonOf(page, '구독하기'), 'letter-spacing: 0.02em');
  await expect(summary(page)).toHaveText('1건 중 1건 반영됨', SETTLED);
  await expect(page.locator('[data-change-id]')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('__csspicker_verify__'))).toBeNull();
});

test('연결이 끊긴 사이 반영된 항목도 확인한다 (AC-11)', async ({ stack }) => {
  const { page } = stack;
  let online = true;
  const close: (() => Promise<void>)[] = [];
  await page.routeWebSocket(/\/ws(?:\?|$)/, async (socket) => {
    if (!online) {
      await socket.close();
      return;
    }
    socket.connectToServer();
    close.push(() => socket.close());
  });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForInspectorReady(page);
  await openSidePanel(stack);
  const target = buttonOf(page, '구독하기');
  await draft(stack, target, 'letter-spacing: 0.02em;');
  await send(page, 1);

  online = false;
  await Promise.all(close.map((run) => run()));
  await restyle(target, 'letter-spacing: 0.02em');
  await markApplied(stack);
  await expect(summary(page)).toHaveCount(0);
  online = true;
  await expect(summary(page)).toHaveText('1건 중 1건 반영됨', { timeout: 60_000 });
});

test('폭 320px에서 결과가 넘치지 않는다 (AC-14)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await draft(stack, buttonOf(page, '구독하기'), `font-family: ${'VeryLongFontName'.repeat(4)};`);
  await send(page, 1);
  await markApplied(stack);
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(summary(page)).toHaveText('1건 중 0건 반영됨', SETTLED);
  const overflow = await queue(page).evaluate((section) =>
    [section, ...section.querySelectorAll('[data-verify], [data-verify] *, [data-verify-summary]')]
      .filter((element) => element.clientWidth > 0)
      .filter((element) => element.scrollWidth > element.clientWidth + 1)
      .map((element) => element.textContent?.slice(0, 40)),
  );
  expect(overflow).toEqual([]);
});

// INT-20261225-011039 — 테마나 글자색을 따르는 변수도 반영된 코드를 다르다고 알리지 않는다.
for (const [value, request, css] of [
  ['currentColor', '배경 브랜드 색으로', 'background-color: var(--brand)'],
  [
    'currentColor',
    '배경 브랜드 색으로, 글자 rgb(1, 2, 3)',
    'background-color: var(--brand); color: rgb(1, 2, 3)',
  ],
  ['currentColor', '글자 브랜드 색으로', 'color: var(--brand)'],
  ['light-dark(black, rgb(200, 0, 0))', '배경 브랜드 색으로', 'background-color: var(--brand)'],
  ['#c81e281a', '배경 브랜드 색으로', 'background-color: var(--brand)'],
] as const) {
  test(`변수로 요청한 색의 반영을 알아본다: ${value}, ${request}`, async ({ stack }) => {
    const page = await openSidePanel(stack);
    await page.addStyleTag({ content: `:root { color-scheme: dark; --brand: ${value}; }` });
    const target = buttonOf(page, '구독하기');
    await pickFromSidePanel(stack, page, target);
    await setTextValue(page, '#edit-style-request', request);
    await domClickButton(page, '미리보기 적용');
    await domClickButton(page, '확정');
    await send(page, 1);
    await restyle(target, css.replaceAll('var(--brand)', 'rgb(9, 99, 199)'));
    await markApplied(stack);
    await expect(summary(page)).toHaveText('1건 중 0건 반영됨', SETTLED);

    await restyle(target, css);
    await domClickButton(page, '다시 확인', '[aria-label="변경 대기열"]');
    await expect(summary(page)).toHaveText('1건 중 1건 반영됨');
  });
}
