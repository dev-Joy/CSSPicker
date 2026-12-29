import assert from 'node:assert/strict';
import { isDomMovePendingChange, type McpListPendingResult } from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import { domClickButton, openSidePanel, pickFromSidePanel, sendPending } from '../../support/ui';

// INT-20261225-011040 — 앞 요청 이어받기. 포커스와 실행 취소를 확인하려고 실제 키보드를 쓴다.

const inputOf = (page: Page): Locator =>
  page.locator('[data-cp-embed-panel]').getByLabel('스타일 변경 요청');
const statusOf = (page: Page): Locator =>
  page.locator('[data-style-request-preview-status="true"]');
const choiceOf = (page: Page, name: string): Locator =>
  page.locator('[data-style-request-choice]').getByRole('button', { name, exact: true });
const styleOf = (target: Locator, property: string): Promise<string> =>
  target.evaluate((element, name) => element.style.getPropertyValue(name), property);

/** 사용자처럼 앞 문장을 모두 고르고 덮어쓴다. */
const write = async (page: Page, text: string): Promise<void> => {
  await inputOf(page).click();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type(text);
};
const run = async (page: Page, text: string): Promise<void> => {
  await write(page, text);
  await page.keyboard.press('Enter');
};

const setup = async (
  stack: Stack,
  target: (page: Page) => Locator,
): Promise<{ page: Page; target: Locator; generated: () => number }> => {
  const page = await openSidePanel(stack);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<button id="added" type="button" style="margin: 8px">이어받기 대상</button>',
    );
  });
  let generated = 0;
  page.on('request', (request) => {
    if (request.url().includes('/style-previews/generate')) {
      generated += 1;
    }
  });
  await pickFromSidePanel(stack, page, target(page));
  await page.mouse.move(1, 1);
  return { page, target: target(page), generated: () => generated };
};
const added = (page: Page): Locator => page.locator('#added');
const subscribe = (page: Page): Locator =>
  page.getByRole('button', { name: '구독하기', exact: true });

test('기다린 뒤 Enter를 눌러도 한 번만 커지고 Ctrl+Z로 문장이 섞이지 않는다 (AC-1·AC-13)', async ({
  stack,
}) => {
  const { page, target, generated } = await setup(stack, added);
  await run(page, '글자 크게');
  await expect.poll(() => styleOf(target, 'font-size')).toBe('1.25em');
  await write(page, '조금 더');
  await expect(statusOf(page)).toContainText('Enter를 누르면 직전 변경에 이어서 적용해요');
  await page.waitForTimeout(1_000);
  expect(await styleOf(target, 'font-size')).toBe('1.25em');
  await page.keyboard.press('Enter');
  await expect(inputOf(page)).toHaveValue('font-size: 1.375em');
  await expect(inputOf(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1_000);
  expect(await styleOf(target, 'font-size')).toBe('1.375em');

  await page.keyboard.press('ControlOrMeta+Z');
  await expect(inputOf(page)).toHaveValue('조금 더');
  expect(await styleOf(target, 'font-size')).toBe('1.375em');
  await page.keyboard.press('ControlOrMeta+Shift+Z');
  await expect(inputOf(page)).toHaveValue('font-size: 1.375em');

  // 버튼으로 실행하면 포커스는 버튼에 남는다.
  await write(page, '한 번 더');
  const apply = page.locator('[data-style-request-preview-action="apply"]');
  await apply.click();
  await expect(inputOf(page)).toHaveValue('font-size: 1.5em');
  await expect(apply).toBeFocused();
  expect(generated()).toBe(0);
  expect(stack.consoleErrors).toEqual([]);
});

test('둘 이상이면 고르고, 한 단계씩 되돌린다 (AC-5·AC-7)', async ({ stack }) => {
  const { page, target } = await setup(stack, added);
  await run(page, '글자 크게, 배경 파란색');
  await run(page, '조금 더');
  await expect(choiceOf(page, '배경색')).toBeVisible();
  expect(await styleOf(target, 'font-size')).toBe('1.25em');
  await choiceOf(page, '글자 크기').click();
  await expect(inputOf(page)).toHaveValue('font-size: 1.375em, 배경 파란색');
  await expect(inputOf(page)).toBeFocused();
  expect(await styleOf(target, 'font-size')).toBe('1.375em');
  await run(page, '아까 걸로');
  await expect(inputOf(page)).toHaveValue('글자 크게, 배경 파란색');
  expect(await styleOf(target, 'font-size')).toBe('1.25em');
  await run(page, '아까 걸로');
  await expect(inputOf(page)).toHaveValue('');
  expect(await styleOf(target, 'font-size')).toBe('');
  expect(await styleOf(target, 'background-color')).toBe('');
  expect(stack.consoleErrors).toEqual([]);
});

test('보인 값이 그대로 저장되고 전달된다 (AC-13)', async ({ stack }) => {
  const { page } = await setup(stack, subscribe);
  await run(page, '글자 크게, 마우스 올리면 배경 빨간색');
  await run(page, '글자 더 크게');
  await expect(inputOf(page)).toHaveValue('font-size: 1.375em, 마우스 올리면 배경 빨간색');
  await domClickButton(page, '확정');
  await sendPending(page);
  const list = async () => {
    const { changes } = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
      workspaceRoot: stack.workspaceRoot,
      claim: false,
    });
    return changes.map((item) => {
      assert.ok(!isDomMovePendingChange(item));
      return item;
    });
  };
  await expect.poll(async () => (await list()).length).toBe(2);
  const [own, hover] = await list();
  expect(own?.changes).toMatchObject([{ property: 'font-size', after: '1.375em' }]);
  expect(JSON.stringify(own?.userDesiredVisualResult)).toContain(
    'font-size: 1.375em, 마우스 올리면 배경 빨간색',
  );
  expect(hover?.changes).toMatchObject([{ property: 'background-color', after: 'red' }]);
});

test('위치 표시줄에서 층을 바꾸면 이어받지 않는다 (AC-10)', async ({ stack }) => {
  const { page, generated } = await setup(stack, subscribe);
  await run(page, '글자 크게');
  const layers = page
    .getByRole('navigation', { name: '컴포넌트 경로' })
    .getByRole('button', { disabled: false });
  expect(await layers.count()).toBeGreaterThan(1);
  await layers.first().click();
  await expect(layers.first()).toHaveAttribute('aria-current', 'true');
  await run(page, '조금 더');
  await expect(statusOf(page)).toContainText('먼저 바꿀 것을 적어 주세요');
  expect(await styleOf(subscribe(page), 'font-size')).toBe('');
  expect(generated()).toBe(0);
  expect(stack.consoleErrors).toEqual([]);
});
