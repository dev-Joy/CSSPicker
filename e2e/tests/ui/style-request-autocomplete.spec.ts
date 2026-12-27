import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import { openSidePanel, pickFromSidePanel } from '../../support/ui';

// INT-20261225-011041 — 스타일 요청 입력란 자동완성. 포커스·커서·기본 동작을 확인하려고 실제 키보드와 마우스를 쓴다.

const panelOf = (page: Page): Locator => page.locator('[data-cp-embed-panel]');
const inputOf = (page: Page): Locator => panelOf(page).getByLabel('스타일 변경 요청');
const optionsOf = (page: Page): Locator => panelOf(page).getByRole('option');
const colorOf = (target: Locator, property: string): Promise<string> =>
  target.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

const setup = async (
  stack: Stack,
): Promise<{ page: Page; target: Locator; generated: () => number }> => {
  const page = await openSidePanel(stack);
  let generated = 0;
  page.on('request', (request) => {
    if (request.url().includes('/style-previews/generate')) {
      generated += 1;
    }
  });
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<button id="added" type="button" style="margin: 8px">추천 대상</button>',
    );
  });
  const target = page.locator('#added');
  await pickFromSidePanel(stack, page, target);
  await page.mouse.move(1, 1);
  await inputOf(page).click();
  return { page, target, generated: () => generated };
};

test('방향키와 Enter로 마지막 구절에 추천을 넣는다 (AC-3·AC-6)', async ({ stack }) => {
  const { page, target, generated } = await setup(stack);
  await page.keyboard.type('글자색 흰색, 배');
  await expect(optionsOf(page)).toHaveText(['배경색 초록색', '배경색 흰색', '배경색 회색']);
  await page.keyboard.press('ArrowDown');
  await expect(optionsOf(page).first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(inputOf(page)).toHaveValue('글자색 흰색, 배경색 초록색');
  await expect(optionsOf(page)).toHaveCount(0);
  await expect.poll(() => colorOf(target, 'background-color')).toBe('rgb(0, 128, 0)');
  expect(await colorOf(target, 'color')).toBe('rgb(255, 255, 255)');
  // 커서가 끝에 남아 이어서 칠 수 있다.
  await page.keyboard.type(', 숨');
  await expect(inputOf(page)).toHaveValue('글자색 흰색, 배경색 초록색, 숨');
  await expect(optionsOf(page)).toHaveText(['숨기기']);
  expect(generated()).toBe(0);
  expect(stack.consoleErrors).toEqual([]);
});

test('추천을 클릭하면 적용하고 입력란에 포커스를 둔다 (AC-2)', async ({ stack }) => {
  const { page, target, generated } = await setup(stack);
  await page.keyboard.type('글자');
  await optionsOf(page).filter({ hasText: '글자색 파란색' }).click();
  await expect(inputOf(page)).toHaveValue('글자색 파란색');
  await expect(inputOf(page)).toBeFocused();
  await expect.poll(() => colorOf(target, 'color')).toBe('rgb(0, 0, 255)');
  expect(generated()).toBe(0);
  expect(stack.consoleErrors).toEqual([]);
});

test('Escape는 목록만 닫고, 커서를 옮겨도 닫는다 (AC-4·AC-8)', async ({ stack }) => {
  const { page } = await setup(stack);
  await page.keyboard.type('글자');
  await expect(optionsOf(page)).toHaveCount(5);
  await page.keyboard.press('Escape');
  await expect(optionsOf(page)).toHaveCount(0);
  await expect(panelOf(page)).toBeVisible();
  await expect(inputOf(page)).toHaveValue('글자');

  await page.keyboard.type(' ');
  await expect(optionsOf(page)).toHaveCount(5);
  await page.keyboard.press('ArrowLeft');
  await expect(optionsOf(page)).toHaveCount(0);
  await expect(panelOf(page)).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panelOf(page)).toHaveCount(0);
});

test('한글 조합 중에도 추천하고 조합을 끊지 않는다 (AC-5)', async ({ stack }) => {
  const { page } = await setup(stack);
  const session = await page.context().newCDPSession(page);
  const compose = (text: string, caret = text.length): Promise<unknown> =>
    session.send('Input.imeSetComposition', { text, selectionStart: caret, selectionEnd: caret });
  for (const text of ['ㄱ', '그', '글']) {
    await compose(text);
    await expect(inputOf(page)).toHaveValue(text);
    await expect(optionsOf(page)).toHaveCount(5);
  }
  await session.send('Input.insertText', { text: '글' });
  // 입력기에 따라 커서가 조합 중인 글자 앞에 있다고 알린다.
  await compose('자', 0);
  await compose('잣', 0);
  await expect(inputOf(page)).toHaveValue('글잣');
  await expect(optionsOf(page).first()).toHaveText('글자색 파란색');
  await session.send('Input.insertText', { text: '자색' });
  await expect(inputOf(page)).toHaveValue('글자색');
  await expect(optionsOf(page).first()).toHaveText('글자색 파란색');
  expect(stack.consoleErrors).toEqual([]);
});

test('320px에서 넘치지 않고 목록이 열린 채 적용 버튼을 누를 수 있다 (AC-13)', async ({ stack }) => {
  const { page, target } = await setup(stack);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.keyboard.type('글자색 흰색, 배');
  await expect(optionsOf(page)).toHaveCount(3);
  const apply = panelOf(page).getByRole('button', { name: '미리보기 적용' });
  await apply.scrollIntoViewIfNeeded();

  const list = await panelOf(page).getByRole('listbox').boundingBox();
  const panel = await panelOf(page).boundingBox();
  const button = await apply.boundingBox();
  if (list === null || panel === null || button === null) {
    throw new Error('목록·패널·버튼이 화면에 없습니다');
  }
  expect(list.x).toBeGreaterThanOrEqual(panel.x);
  expect(list.x + list.width).toBeLessThanOrEqual(panel.x + panel.width);
  expect(list.y + list.height).toBeLessThanOrEqual(button.y);
  const sizes = await optionsOf(page).evaluateAll((elements) =>
    elements.map((el) => [el.getBoundingClientRect().height >= 28, el.scrollWidth <= el.clientWidth]),
  );
  expect(sizes).toEqual(sizes.map(() => [true, true]));

  await apply.click();
  await expect(optionsOf(page)).toHaveCount(0);
  await expect(inputOf(page)).toHaveValue('글자색 흰색, 배');
  await expect.poll(() => colorOf(target, 'color')).toBe('rgb(255, 255, 255)');
  expect(stack.consoleErrors).toEqual([]);
});

test('추천을 넣은 뒤 Ctrl+Z 한 번으로 이전 문장으로 돌아가고 다시 실행된다', async ({ stack }) => {
  const { page, target } = await setup(stack);
  const input = inputOf(page);
  for (const accept of ['키보드', '클릭']) {
    // `백` 은 추천과 앞 글자가 달라 바꿔 넣고, `배` 는 뒤에 이어 넣는다.
    for (const phrase of ['배', '백']) {
      await page.keyboard.type(`글자색 흰색, ${phrase}`);
      await expect(optionsOf(page)).toHaveCount(3);
      if (accept === '클릭') {
        await optionsOf(page).first().click();
      } else {
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
      }
      await expect(input).toHaveValue('글자색 흰색, 배경색 초록색');
      await page.keyboard.press('Control+Z');
      await expect(input).toHaveValue(`글자색 흰색, ${phrase}`);
      await page.keyboard.press('Control+Shift+Z');
      await expect(input).toHaveValue('글자색 흰색, 배경색 초록색');
      await expect.poll(() => colorOf(target, 'background-color')).toBe('rgb(0, 128, 0)');

      // 전부 지우고 이어서 써도 지운 문장이 섞이지 않는다.
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Delete');
      await expect(input).toHaveValue('');
    }
  }
  await page.keyboard.insertText('글자색 회색, 배');
  await optionsOf(page).first().click();
  await expect(input).toHaveValue('글자색 회색, 배경색 초록색');
  await page.keyboard.press('Control+Z');
  await expect(input).toHaveValue('글자색 회색, 배');
  await page.keyboard.press('Control+Z');
  await expect(input).toHaveValue('');
  expect(stack.consoleErrors).toEqual([]);
});

test('위치 표시줄로 요소를 바꿔도 배치와 입력란은 하나씩이다', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pickFromSidePanel(stack, page, page.getByRole('button', { name: '토큰 버튼', exact: true }));
  await page.mouse.move(1, 1);
  const layout = panelOf(page).getByRole('group', { name: '배치', exact: true });
  await expect(layout).toHaveCount(1);
  const summary = panelOf(page).locator('[data-selection-summary]');
  const bar = panelOf(page).locator('nav').first();
  let previous = await summary.innerText();
  for (let round = 0; round < 4; round += 1) {
    const enabled = bar.locator('button:enabled');
    const button = round % 2 === 0 ? enabled.first() : enabled.last();
    await button.click();
    await expect(summary).not.toHaveText(previous, { useInnerText: true });
    previous = await summary.innerText();
    await expect(layout).toHaveCount(1);
    await expect(inputOf(page)).toHaveCount(1);
  }
  expect(stack.consoleErrors).toEqual([]);
});
