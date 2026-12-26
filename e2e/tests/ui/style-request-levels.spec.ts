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

// INT-20261225-011032 — 자주 쓰는 스타일과 정도 고르기.

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const STATUS = '[data-style-request-preview-status="true"]';
const NOT_OVERFLOWING = '지금은 내용이 넘치지 않아 차이가 안 보일 수 있습니다';

const choices = (page: Page): Locator => page.locator('[data-style-request-choice]');
const choose = (page: Page, name: RegExp | string): Promise<void> =>
  choices(page).getByRole('button', { name }).click();
const styleOf = (target: Locator): Promise<string | null> => target.getAttribute('style');
const computed = (target: Locator, property: string): Promise<string> =>
  target.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);
const subscribeButton = (page: Page): Locator =>
  page.getByRole('button', { name: '구독하기', exact: true });

const pick = async (stack: Stack, target: Locator): Promise<void> => {
  await pickFromSidePanel(stack, stack.page, target);
  await stack.page.mouse.move(1, 1);
};

/** React 가 그린 요소 안에 넣으면 '이 요소만' 이 그 컴포넌트를 가리키므로 body 에 둔다. */
const addToBody = async (stack: Stack, html: string): Promise<Locator> => {
  await stack.page.evaluate((markup) => {
    document.body.insertAdjacentHTML('afterbegin', markup);
  }, html);
  return stack.page.locator('#added');
};

test('그림자는 고른 뒤에만 바뀌고 입력을 지우면 원래대로 돌아온다 (AC-7·AC-9)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  const before = [await styleOf(target), await computed(target, 'box-shadow')];

  await setTextValue(page, INPUT, '그림자 넣어줘');
  await expect(choices(page).getByRole('button')).toHaveCount(3);
  expect([await styleOf(target), await computed(target, 'box-shadow')]).toEqual(before);

  await choose(page, /^약하게/);
  await expect.poll(() => computed(target, 'box-shadow')).toContain('0.08');
  await choose(page, /^강하게/);
  await expect.poll(() => computed(target, 'box-shadow')).toContain('0.22');
  await expect(choices(page).getByRole('button', { pressed: true })).toHaveText(/^강하게/);

  await setTextValue(page, INPUT, '');
  await expect(choices(page)).toHaveCount(0);
  await expect.poll(() => styleOf(target)).toBe(before[0]);
  expect(stack.consoleErrors).toEqual([]);
});

test('여백은 안쪽·바깥쪽을 고른 뒤 정도를 고르고 취소하면 되돌아온다 (AC-5·AC-7)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  const before = await styleOf(target);
  await setTextValue(page, INPUT, '여백 넓게');
  await expect(choices(page).getByRole('button')).toHaveCount(2);
  await choose(page, '바깥쪽 여백');
  expect(await styleOf(target)).toBe(before);
  await choose(page, /^강하게/);
  await expect.poll(() => computed(target, 'margin-left')).toBe('24px');
  await domClickButton(page, '미리보기 취소');
  await expect.poll(() => styleOf(target)).toBe(before);
});

test('한쪽 여백과 그라데이션을 확정·전송해도 말한 순서가 남는다 (AC-4·AC-12)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  await setTextValue(
    page,
    INPUT,
    '패딩 21px, 패딩 위쪽 7px, 위에서 아래로 파란색에서 흰색 그라데이션',
  );
  const paddings = () =>
    Promise.all(
      ['top', 'right', 'bottom', 'left'].map((side) => computed(target, `padding-${side}`)),
    );
  const expected = ['7px', '21px', '21px', '21px'];
  await expect.poll(paddings).toEqual(expected);
  await domClickButton(page, '확정');
  await expect.poll(paddings).toEqual(expected);
  expect(await computed(target, 'background-image')).toContain('linear-gradient(');

  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  await expect.poll(paddings).toEqual(expected);
  const { changes } = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  const item = changes[0];
  assert.ok(item !== undefined && !isDomMovePendingChange(item));
  expect(item.changes.map(({ property, after }) => [property, after])).toEqual([
    ['padding', '21px'],
    ['padding-top', '7px'],
    ['background-image', 'linear-gradient(to bottom, blue, white)'],
  ]);
});

test('그라데이션은 방향과 색을 모두 고른 뒤 적용한다 (AC-12)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  const before = await styleOf(target);
  await setTextValue(page, INPUT, '그라데이션 배경');
  await choose(page, '좌우');
  await expect(choices(page)).toContainText('첫째 색(미선택)');
  await choices(page).getByLabel('첫째 색').fill('#ff0000');
  expect(await styleOf(target)).toBe(before);
  await choices(page).getByLabel('둘째 색').fill('#0000ff');
  await expect
    .poll(() => computed(target, 'background-image'))
    .toBe('linear-gradient(to right, rgb(255, 0, 0), rgb(0, 0, 255))');
  await choose(page, '첫째 색 검정');
  await expect
    .poll(() => computed(target, 'background-image'))
    .toBe('linear-gradient(to right, rgb(0, 0, 0), rgb(0, 0, 255))');
});

test('말줄임은 넘칠 때만 안내 없이 적용한다 (AC-10)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = await addToBody(
    stack,
    '<p id="added" style="width: 300px; height: 30px; margin: 0">짧은 글</p>',
  );
  await pick(stack, target);
  await setTextValue(page, INPUT, '길면 ... 처리해줘');
  await expect(page.locator(STATUS)).toContainText(NOT_OVERFLOWING);
  expect(await computed(target, 'text-overflow')).toBe('ellipsis');
  expect(await computed(target, 'white-space')).toBe('nowrap');

  await target.evaluate((element) => {
    element.textContent = '아주 긴 글 '.repeat(40);
  });
  await domClickButton(page, '미리보기 적용');
  await expect(page.locator(STATUS)).not.toContainText(NOT_OVERFLOWING);
  expect(await computed(target, 'overflow-x')).toBe('hidden');
});

test('이미지 맞춤은 이미지에서만 고르게 한다 (AC-11)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const button = subscribeButton(page);
  await pick(stack, button);
  const before = await styleOf(button);
  await setTextValue(page, INPUT, '사진 안 찌그러지게');
  await expect(page.locator(STATUS)).toContainText('사진이나 영상에만 쓸 수 있어요');
  await expect(choices(page)).toHaveCount(0);
  expect(await styleOf(button)).toBe(before);

  const image = await addToBody(
    stack,
    '<img id="added" alt="" style="display: block; width: 120px; height: 60px" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2240%22 height=%2240%22/%3E">',
  );
  await pick(stack, image);
  await setTextValue(page, INPUT, '사진 안 찌그러지게');
  await choose(page, '전체 보이기(빈 곳 생김)');
  await expect.poll(() => computed(image, 'object-fit')).toBe('contain');
});

test('키보드로 고르고 320px에서 넘치지 않는다 (NFR-4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  await setTextValue(page, INPUT, '그림자 넣어줘, 여백 넓게, 그라데이션 배경');
  const strong = choices(page).getByRole('button', { name: /^강하게/ });
  await strong.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => computed(target, 'box-shadow')).toContain('0.22');
  await expect(strong).toBeFocused();

  await page.setViewportSize({ width: 320, height: 900 });
  const overflow = await choices(page).evaluateAll((groups) =>
    groups
      .flatMap((root) => [root, ...root.querySelectorAll('*')])
      .filter((el) => !el.matches('input') && el.clientWidth > 0)
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  );
  expect(overflow).toEqual([]);
});
