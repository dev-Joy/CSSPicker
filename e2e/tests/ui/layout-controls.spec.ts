import assert from 'node:assert/strict';
import { isDomMovePendingChange, type McpListPendingResult } from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  domClickButton,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261225-011031 — 배치 컨트롤과 배치 문장.

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const STATUS = '[data-style-request-preview-status="true"]';
const LAYOUT_FIRST = '먼저 가로 또는 세로를 고르세요';

const controls = (page: Page): Locator => page.getByRole('group', { name: '배치', exact: true });
const press = (page: Page, name: string): Promise<void> =>
  controls(page).getByRole('button', { name, exact: true }).click();
const choice = (page: Page, name: string): Locator =>
  page.locator('[data-style-request-choice]').getByRole('button', { name, exact: true });
const styleOf = (target: Locator): Promise<string | null> => target.getAttribute('style');
const computed = (target: Locator, property: string): Promise<string> =>
  target.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

/** Chromium 159 부터 `flex-end` 의 계산값이 `flow-end` 로 온다. */
const FLEX_END = /^fl(?:ex|ow)-end$/;

/**
 * 같은 크기의 상자 count 개가 든 부모. nested 면 첫 상자 안에 자식 2개가 있고, bare 면 부모가 body 다.
 * React 가 그린 요소 안에 넣으면 '이 요소만' 이 그 컴포넌트를 가리키므로 body 에 둔다.
 */
const addBoxes = async (
  stack: Stack,
  count: number,
  { nested = false, bare = false }: { nested?: boolean; bare?: boolean } = {},
): Promise<{ parent: Locator; first: Locator }> => {
  await stack.page.evaluate(
    ([size, isNested, isBare]) => {
      const inner = isNested ? '<i>가</i><i>나</i>' : '상자';
      const boxes = Array.from(
        { length: size },
        (_, index) =>
          `<div id="box-${index}" style="padding: 12px">${index === 0 ? inner : '상자'}</div>`,
      ).join('');
      const html = isBare ? boxes : `<section id="boxes">${boxes}</section>`;
      document.body.insertAdjacentHTML('afterbegin', html);
    },
    [count, nested, bare] as const,
  );
  return { parent: stack.page.locator('#boxes'), first: stack.page.locator('#box-0') };
};

const pick = async (stack: Stack, target: Locator): Promise<void> => {
  // 자식이 있는 상자는 안쪽 여백을 눌러 상자 자신을 고른다.
  await pickFromSidePanel(stack, stack.page, target);
  await stack.page.mouse.move(1, 1);
};

const listOne = async (stack: Stack) => {
  const { changes } = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  assert.equal(changes.length, 1);
  const item = changes[0];
  assert.ok(item !== undefined && !isDomMovePendingChange(item));
  return item;
};

test('문장으로 부모를 가로·세로로 바꾸고 대상과 개수를 알린다 (AC-1·4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 3);
  await pick(stack, first);

  await setTextValue(page, INPUT, '간격 10px');
  await expect(page.locator(STATUS)).toContainText(LAYOUT_FIRST);
  expect(await styleOf(parent)).toBeNull();

  await setTextValue(page, INPUT, '가로로 나란히 하고 간격 10px');
  await expect(page.locator(STATUS)).toContainText('부모가 바뀝니다 · 함께 있는 요소 3개');
  expect(await computed(parent, 'flex-direction')).toBe('row');
  expect(await computed(parent, 'column-gap')).toBe('10px');

  await setTextValue(page, INPUT, '세로로 쌓아줘');
  await expect.poll(() => computed(parent, 'flex-direction')).toBe('column');
  expect(stack.consoleErrors).toEqual([]);
});

test('가운데로 보내줘는 방향을 고른 뒤에만 적용한다 (AC-7)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 2);
  await parent.evaluate((element) => {
    (element as HTMLElement).style.display = 'flex';
  });
  const before = await styleOf(parent);
  await pick(stack, first);
  await setTextValue(page, INPUT, '가운데로 보내줘');
  await expect(choice(page, '둘 다')).toBeVisible();
  expect(await styleOf(parent)).toBe(before);
  await choice(page, '둘 다').click();
  await expect.poll(() => computed(parent, 'justify-content')).toBe('center');
  expect(await computed(parent, 'align-items')).toBe('center');
});

test('body 는 바꾸지 않고 이유를 알린다 (AC-10)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { first } = await addBoxes(stack, 2, { bare: true });
  const before = await styleOf(page.locator('body'));
  await pick(stack, first);
  await press(page, '가로');
  await expect(page.locator(STATUS)).toContainText('부모는 바꿀 수 없어요');
  expect(await styleOf(page.locator('body'))).toBe(before);
});

test('부모와 안쪽이 모두 가능하면 고르게 하고 안쪽은 선택 요소에 저장한다 (AC-11)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 2, { nested: true });
  await first.evaluate((element) => {
    // 가운데를 눌러도 상자 자신이 선택되게 한다.
    for (const child of element.children) {
      (child as HTMLElement).style.pointerEvents = 'none';
    }
  });
  const before = [await styleOf(parent), await styleOf(first)];
  await pick(stack, first);
  await press(page, '가로');
  await expect(choice(page, '이 요소 안쪽')).toBeVisible();
  expect([await styleOf(parent), await styleOf(first)]).toEqual(before);
  await choice(page, '이 요소 안쪽').click();
  await expect.poll(() => computed(first, 'display')).toBe('flex');
  expect(await styleOf(parent)).toBe(before[0]);
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const item = await listOne(stack);
  expect(item.changes.map(({ property }) => property)).toContain('display');
  expect(item.parentChange).toBeUndefined();
});

test('여러 번 누른 뒤 취소하면 인라인 스타일이 처음과 같다 (AC-12)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 3);
  const before = [await styleOf(parent), await styleOf(first)];
  await pick(stack, first);
  await press(page, '가로');
  await controls(page).getByLabel('요소 사이 간격', { exact: true }).fill('16');
  await press(page, '오른쪽 아래');
  await expect.poll(() => computed(parent, 'justify-content')).toMatch(FLEX_END);
  expect(await computed(parent, 'column-gap')).toBe('16px');
  await press(page, '세로');
  await expect.poll(() => computed(parent, 'flex-direction')).toBe('column');
  await domClickButton(page, '미리보기 취소');
  await expect.poll(async () => [await styleOf(parent), await styleOf(first)]).toEqual(before);

  await parent.evaluate((element) => element.remove());
  await press(page, '가로');
  await expect(page.locator(STATUS)).toContainText('대상 요소를 찾지 못해');
  expect(stack.consoleErrors).toEqual([]);
});

test('React 부모의 위치와 값을 전달하고 미리보기는 전송 뒤에도 유지된다 (AC-13·14)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = page.getByRole('button', { name: '구독하기', exact: true });
  const parent = target.locator('xpath=..');
  const before = await computed(parent, 'column-gap');
  await pick(stack, target);
  await press(page, '가로');
  await controls(page).getByLabel('요소 사이 간격', { exact: true }).fill('37');
  await domClickButton(page, '확정');
  await expect.poll(() => computed(parent, 'column-gap')).toBe('37px');
  const preview = page.getByLabel('미리보기', { exact: true }).first();
  await preview.click();
  await expect.poll(() => computed(parent, 'column-gap')).toBe(before);
  await preview.click();
  await expect.poll(() => computed(parent, 'column-gap')).toBe('37px');
  await expect(page.locator('[aria-label="변경 대기열"]')).toContainText('부모:');

  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  await expect.poll(() => computed(parent, 'column-gap')).toBe('37px');
  const item = await listOne(stack);
  expect(item.changes).toEqual([]);
  expect(item.parentChange?.changes).toContainEqual(
    expect.objectContaining({ property: 'gap', after: '37px' }),
  );
  expect(item.parentChange?.reactTarget.location.file).toMatch(/\.tsx$/);
  expect(item.parentChange?.verification).toBeDefined();

  await domClickButton(page, '되돌리기', '[aria-label="변경 대기열"]');
  await expect.poll(() => computed(parent, 'column-gap')).toBe(before);
});

test('키보드로 정렬판을 고르고 320px에서 넘치지 않는다 (AC-18)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const { parent, first } = await addBoxes(stack, 3);
  await pick(stack, first);
  await press(page, '가로');
  await controls(page).getByRole('button', { name: '오른쪽 아래', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => computed(parent, 'align-items')).toMatch(FLEX_END);

  await page.setViewportSize({ width: 320, height: 900 });
  const overflow = await controls(page).evaluate((root) =>
    [root, ...root.querySelectorAll('*')]
      .filter((el) => !el.matches('input') && el.clientWidth > 0)
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  );
  expect(overflow).toEqual([]);
});
