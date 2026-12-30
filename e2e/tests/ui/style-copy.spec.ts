import assert from 'node:assert/strict';
import {
  isDomMovePendingChange,
  isTextChangePendingChange,
  type McpListPendingResult,
} from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  domClickButton,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
} from '../../support/ui';

// INT-20261225-011037 — 다른 요소 스타일 가져오기.

const START = '다른 요소 스타일 가져오기';
const CANCEL = '가져오기 취소';
const GUIDE = '기준이 될 요소를 고르세요. Esc로 취소';
const COPIED = ['color', 'background-color', 'padding-left', 'border-top-width', 'font-size'];
const KEPT = ['width', 'height', 'position', 'margin-left'];

const picker = (page: Page): Locator => page.locator('[data-style-reference]');
const group = (page: Page, name: string): Locator => picker(page).getByLabel(name, { exact: true });
const subscribe = (stack: Stack): Locator =>
  stack.page.getByRole('button', { name: '구독하기', exact: true });

const stylesOf = (target: Locator, properties: readonly string[]) =>
  target.evaluate((element, names) => {
    const style = getComputedStyle(element);
    return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]));
  }, properties);

/** React 밖의 기준 요소. hover·focus 색과 전환이 있다. */
const addReference = async (stack: Stack): Promise<Locator> => {
  await stack.page.addStyleTag({
    content: `
      :root { --copy-primary: rgb(10, 120, 60); }
      #copy-ref { color: rgb(250, 240, 10); background-color: var(--copy-primary);
        padding: 6px 30px; border: 3px solid rgb(1, 2, 3); font-size: 19px;
        width: 260px; height: 70px; margin: 11px; transition: background-color 300ms; }
      #copy-ref:hover { background-color: rgb(200, 0, 0); }
      #copy-ref:focus { color: rgb(0, 0, 200); }`,
  });
  await stack.page.evaluate(() => {
    const element = document.createElement('button');
    element.id = 'copy-ref';
    element.className = 'copy-ref-class';
    element.textContent = '기준 버튼';
    document.querySelector('main')?.prepend(element);
  });
  return stack.page.locator('#copy-ref');
};

const copyFrom = async (page: Page, reference: Locator): Promise<void> => {
  await domClickButton(page, START);
  await expect(picker(page)).toContainText(GUIDE);
  await reference.click();
  await page.mouse.move(1, 1);
  await expect(picker(page).getByRole('button', { name: CANCEL })).toBeVisible();
};

const claimOnly = async (stack: Stack) => {
  await sendPending(stack.page);
  await expect
    .poll(() => panelText(stack.page), { timeout: 15_000 })
    .toContain('1건을 전송했습니다.');
  const { changes } = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  const item = changes[0];
  assert.ok(
    item !== undefined && !isDomMovePendingChange(item) && !isTextChangePendingChange(item),
  );
  return item;
};

test('기본 상태의 값만 복사하고 묶음을 켜고 끄고 취소할 수 있다 (AC-1·3·6·13)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const reference = await addReference(stack);
  const target = subscribe(stack);
  await pickFromSidePanel(stack, page, target);
  await page.mouse.move(1, 1);
  const all = [...COPIED, 'position', 'margin-left'];
  await expect
    .poll(() => stylesOf(target, ['background-color']))
    .not.toEqual({ 'background-color': 'rgb(200, 0, 0)' });
  const before = await stylesOf(target, all);

  await copyFrom(page, reference);
  // hover 배경(빨강)과 focus 글자색(파랑)이 아니라 기본 색이어야 한다.
  const copied = {
    color: 'rgb(250, 240, 10)',
    'background-color': 'rgb(10, 120, 60)',
    'padding-left': '30px',
    'border-top-width': '3px',
    'font-size': '19px',
  };
  await expect.poll(() => stylesOf(target, COPIED)).toEqual(copied);

  for (let round = 0; round < 2; round += 1) {
    await group(page, '색').click();
    await expect
      .poll(() => stylesOf(target, COPIED))
      .toEqual({
        ...copied,
        color: before['color'],
        'background-color': before['background-color'],
      });
    await group(page, '색').click();
    await expect.poll(() => stylesOf(target, COPIED)).toEqual(copied);
  }

  await domClickButton(page, CANCEL);
  await expect.poll(() => stylesOf(target, all)).toEqual(before);
  expect(stack.consoleErrors).toEqual([]);
});

test('Escape와 일반 Pick 뒤에는 기준 고르기가 남지 않는다 (AC-5)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const reference = await addReference(stack);
  await pickFromSidePanel(stack, page, subscribe(stack));
  const rows = page.locator('[aria-label="변경 대기열"] [data-change-id]');
  // 편집 중인 행. 새로 고른 요소는 대기열 끝에 붙고 이전 초안은 남는다.
  const current = page.locator('[aria-label="변경 대기열"] [data-change-id][aria-current="true"]');
  const selected = await current.getAttribute('data-change-id');
  assert.ok(selected);

  await domClickButton(page, START);
  await expect(picker(page)).toContainText(GUIDE);
  await page.keyboard.press('Escape');
  await expect(picker(page)).not.toContainText(GUIDE);
  await expect(rows).toHaveCount(1);
  await expect(current).toHaveAttribute('data-change-id', selected);

  // 고른 뒤 읽기를 기다리는 동안에도 취소되고, 포커스가 있는 패널은 닫히지 않는다.
  await domClickButton(page, START);
  await reference.click();
  await picker(page).getByRole('button').first().focus();
  await page.keyboard.press('Escape');
  await expect(picker(page)).toBeVisible();
  await expect(picker(page)).not.toContainText(GUIDE);
  await page.mouse.move(1, 1);
  await page.waitForTimeout(600);
  await expect(picker(page).getByRole('button', { name: CANCEL })).toHaveCount(0);
  await expect(current).toHaveAttribute('data-change-id', selected);

  await domClickButton(page, START);
  await pickFromSidePanel(stack, page, reference);
  await expect(picker(page).getByRole('button', { name: START })).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(current).toHaveCount(1);
  await expect(current).not.toHaveAttribute('data-change-id', selected);
  await expect(rows.filter({ hasText: '변경 없음' })).toHaveCount(2);
  expect(stack.consoleErrors).toEqual([]);
});

test('토큰과 선택자를 데몬까지 전달하고 크기·위치는 보내지 않는다 (AC-1·9)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const reference = await addReference(stack);
  await pickFromSidePanel(stack, page, subscribe(stack));
  await copyFrom(page, reference);
  const item = await claimOnly(stack);
  expect(item.styleReference).toMatchObject({
    classTokens: ['copy-ref-class'],
    selector: '#copy-ref',
    previewed: false,
  });
  expect(item.styleReference?.tokens).toContainEqual({
    property: 'background-color',
    token: 'var(--copy-primary)',
  });
  const properties = item.changes.map(({ property }) => property);
  expect(properties).toContain('background-color');
  expect(properties.filter((name) => KEPT.includes(name) || name.startsWith('margin'))).toEqual([]);
});

test('React 기준 요소의 소스 위치를 전달한다 (AC-9)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pickFromSidePanel(stack, page, subscribe(stack));
  await copyFrom(page, page.getByRole('button', { name: '토큰 버튼', exact: true }));
  const item = await claimOnly(stack);
  expect(item.styleReference?.location?.file).toContain('TokenButton.tsx');
});

test('미리보기 중인 기준은 보이는 값을 복사하고 토큰을 보내지 않는다 (AC-8)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const reference = await addReference(stack);
  const first = subscribe(stack);
  const second = page.getByRole('button', { name: '토큰 버튼', exact: true });
  await pickFromSidePanel(stack, page, first);
  await copyFrom(page, reference);
  await expect
    .poll(() => stylesOf(first, ['background-color']))
    .toEqual({ 'background-color': 'rgb(10, 120, 60)' });

  await pickFromSidePanel(stack, page, second);
  await copyFrom(page, first);
  await expect(picker(page)).toContainText('아직 반영되지 않은 미리보기 값입니다');
  await expect
    .poll(() => stylesOf(second, ['background-color']))
    .toEqual({ 'background-color': 'rgb(10, 120, 60)' });
});

test('키보드로 시작·묶음 선택·취소가 되고 320px에서 넘치지 않는다 (AC-14)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const reference = await addReference(stack);
  await pickFromSidePanel(stack, page, subscribe(stack));
  await picker(page).getByRole('button', { name: START }).focus();
  await page.keyboard.press('Enter');
  await expect(picker(page)).toContainText(GUIDE);
  await reference.click();
  await page.mouse.move(1, 1);
  const cancel = picker(page).getByRole('button', { name: CANCEL });
  await expect(cancel).toBeVisible();

  const border = group(page, '테두리·모서리·그림자');
  await border.focus();
  await page.keyboard.press('Space');
  await expect(border).not.toBeChecked();

  await page.setViewportSize({ width: 320, height: 900 });
  const overflow = await picker(page).evaluate((root) =>
    [root, ...root.querySelectorAll('*')]
      .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  );
  expect(overflow).toEqual([]);

  await cancel.focus();
  await page.keyboard.press('Enter');
  await expect(picker(page).getByRole('button', { name: START })).toBeVisible();
  expect(stack.consoleErrors).toEqual([]);
});
