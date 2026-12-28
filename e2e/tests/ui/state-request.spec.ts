import assert from 'node:assert/strict';
import { isDomMovePendingChange, type McpListPendingResult } from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  domClickButton,
  openAdvancedOptions,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261225-011034 — 상태·화면 크기·위치 요청.

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const STATUS = '[data-style-request-preview-status="true"]';
const BLUE = 'rgb(0, 0, 255)';
const RED = 'rgb(255, 0, 0)';

const choices = (page: Page): Locator => page.locator('[data-style-request-choice]');
const choice = (page: Page, name: string): Locator =>
  choices(page).getByRole('button', { name, exact: true });
const confirmButton = (page: Page): Locator =>
  page.locator('[data-style-request-preview-action="confirm"]');
const background = (target: Locator): Promise<string> =>
  target.evaluate((element) => getComputedStyle(element).backgroundColor);
const subscribeButton = (page: Page): Locator =>
  page.getByRole('button', { name: '구독하기', exact: true });

/** 배율과 상관없이 요소를 실제로 지나가는 점. 패널이 가리지 않는지도 함께 본다. */
const moveOnto = async (page: Page, target: Locator): Promise<void> => {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  assert.ok(box !== null);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  expect(await target.evaluate((element) => element.matches(':hover'))).toBe(true);
};
const moveAway = (page: Page): Promise<void> => page.mouse.move(1, 1);

const pick = async (stack: Stack, target: Locator): Promise<void> => {
  await pickFromSidePanel(stack, stack.page, target);
  await moveAway(stack.page);
};

const listAll = async (stack: Stack) => {
  const { changes } = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  return changes.map((item) => {
    assert.ok(!isDomMovePendingChange(item));
    return item;
  });
};

const snapshot = (page: Page): Promise<string> =>
  page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((element) => element.closest('[id^="__csspicker"], [data-cp-embed-root]') === null)
      .map((element) => {
        const { display, flexDirection, fontSize, color, position } = getComputedStyle(element);
        return [element.localName, display, flexDirection, fontSize, color, position].join(' ');
      })
      .join('\n'),
  );

test('실제 마우스를 올렸을 때만 파란색에서 빨간색으로 바뀌고 취소하면 되돌아온다 (AC-5)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  const before = await background(target);
  await moveOnto(page, target);
  const hovered = await background(target);
  await moveAway(page);
  await pick(stack, target);

  await setTextValue(page, INPUT, '배경 파란색, 마우스 올리면 빨간색');
  await expect(page.locator(STATUS)).toContainText('요소에 마우스를 올려 확인하세요');
  await expect.poll(() => background(target)).toBe(BLUE);
  await moveOnto(page, target);
  await expect.poll(() => background(target)).toBe(RED);
  await moveAway(page);
  await expect.poll(() => background(target)).toBe(BLUE);

  await domClickButton(page, '미리보기 취소');
  await expect.poll(() => background(target)).toBe(before);
  await moveOnto(page, target);
  await expect.poll(() => background(target)).toBe(hovered);
  expect(await page.locator('[data-cp-preview*="__state__"]').count()).toBe(0);
  expect(stack.consoleErrors).toEqual([]);
});

test('누르는 동안의 값이 올렸을 때의 값을 이긴다 (FR-5)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  await setTextValue(page, INPUT, '누르면 배경 검정, 마우스 올리면 배경 빨간색');
  await expect(page.locator(STATUS)).toContainText('누르는 동안에만 바뀝니다');
  await moveOnto(page, target);
  await expect.poll(() => background(target)).toBe(RED);
  await page.mouse.down();
  await expect.poll(() => background(target)).toBe('rgb(0, 0, 0)');
  await moveAway(page);
  await page.mouse.up();
});

test('확정하면 기본과 hover 항목으로 나뉘고 확정 뒤에도 그대로 보인다 (AC-6·AC-7)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  await setTextValue(page, INPUT, '배경 파란색, 마우스 올리면 빨간색, 부드럽게 바뀌게');
  await expect(page.locator(STATUS)).toContainText('0.2초');
  await expect.poll(() => background(target)).toBe(BLUE);
  await domClickButton(page, '확정');
  await expect.poll(() => background(target)).toBe(BLUE);
  await moveOnto(page, target);
  await expect.poll(() => background(target)).toBe(RED);
  await moveAway(page);

  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('2건을 전송했습니다.');
  const items = await listAll(stack);
  expect(
    items.map(({ styleContext, changes }) => [
      styleContext.pseudoState ?? 'default',
      changes.map(({ property }) => property).toSorted(),
    ]),
  ).toEqual([
    ['default', ['background-color', 'transition']],
    ['hover', ['background-color']],
  ]);
  expect(items[1]?.userDesiredVisualResult).toBeUndefined();
  expect(JSON.stringify(items)).not.toContain('derivedFrom');
});

test('hover만 확정한 뒤 적은 표시 없는 값은 기본 상태에 저장한다 (AC-20)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  const before = await background(target);
  await setTextValue(page, INPUT, '마우스 올리면 배경 초록색');
  await expect(confirmButton(page)).toBeEnabled();
  await domClickButton(page, '확정');
  expect(await background(target)).toBe(before);

  await setTextValue(page, INPUT, '배경 빨간색, 마우스 올리면 파란색');
  await expect.poll(() => background(target)).toBe(RED);
  await domClickButton(page, '확정');
  await expect.poll(() => background(target)).toBe(RED);
  await moveOnto(page, target);
  await expect.poll(() => background(target)).toBe(BLUE);
  await moveAway(page);

  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('2건을 전송했습니다.');
  const items = await listAll(stack);
  expect(
    items.map(({ styleContext, changes }) => [
      styleContext.pseudoState ?? 'default',
      changes.map(({ after }) => after),
    ]),
  ).toEqual([
    ['default', ['red']],
    ['hover', ['blue']],
  ]);
});

test('누르는 동안의 값을 먼저 확정해도 나중에 확정한 hover 를 이긴다', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  for (const request of ['누르면 배경 파란색', '마우스 올리면 배경 빨간색']) {
    await setTextValue(page, INPUT, request);
    await expect(confirmButton(page)).toBeEnabled();
    await domClickButton(page, '확정');
    await expect(confirmButton(page)).toBeDisabled();
  }
  await moveOnto(page, target);
  await expect.poll(() => background(target)).toBe(RED);
  await page.mouse.down();
  await expect.poll(() => background(target)).toBe(BLUE);
  await moveAway(page);
  await page.mouse.up();
});

test('버튼에 원래 있던 전환을 남기고 새 속성만 더한다 (AC-21)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await page.addStyleTag({
    content:
      ':is(#none, button) { transition-property: transform, background-color; transition-duration: 0.3s; }',
  });
  const target = subscribeButton(page);
  const transition = (): Promise<string[]> =>
    target.evaluate((element) => {
      const { transitionProperty, transitionDuration } = getComputedStyle(element);
      return [transitionProperty, transitionDuration];
    });
  await pick(stack, target);
  await setTextValue(page, INPUT, '마우스 올리면 배경 빨간색, 부드럽게 바뀌게');
  const merged = ['transform, background-color', '0.3s, 0.2s'];
  await expect.poll(transition).toEqual(merged);
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('2건을 전송했습니다.');
  await expect.poll(transition).toEqual(merged);

  await pick(stack, target);
  await setTextValue(page, INPUT, '마우스 올리면 글자 흰색, 부드럽게 바뀌게');
  const next = ['transform, background-color, color', '0.3s, 0.2s, 0.2s'];
  await expect.poll(transition).toEqual(next);
  await domClickButton(page, '확정');
  await expect.poll(transition).toEqual(next);
  await sendPending(page);
  await expect.poll(async () => (await listAll(stack)).length).toBe(4);
  const sent = (await listAll(stack)).flatMap(({ changes }) =>
    changes.filter(({ property }) => property === 'transition').map(({ after }) => after),
  );
  expect(sent).toEqual([
    'transform 0.3s, background-color 0.2s',
    'transform 0.3s, background-color 0.2s, color 0.2s',
  ]);
});

test('모바일에서는 세로로는 화면을 바꾸지 않고 부모 요청으로 전달한다 (AC-9·AC-16)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  const before = await snapshot(page);
  await setTextValue(page, INPUT, '모바일에서는 세로로');
  await expect(page.locator(STATUS)).toContainText('지금 화면에서는 바뀌지 않습니다');
  expect(await snapshot(page)).toBe(before);
  await domClickButton(page, '확정');
  await expect.poll(() => panelText(page)).toContain('화면 크기·위치 요청 1건');
  expect(await snapshot(page)).toBe(before);
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const [item, ...rest] = await listAll(stack);
  expect(rest).toEqual([]);
  expect(item).toMatchObject({
    changes: [],
    structuredRequests: [
      {
        kind: 'responsive',
        target: 'parent',
        viewport: { device: 'mobile' },
        declarations: [
          { property: 'display', value: 'flex' },
          { property: 'flex-direction', value: 'column' },
        ],
      },
    ],
  });
  expect(JSON.stringify(item?.userDesiredVisualResult)).toContain('모바일에서는 세로로');
  expect(item?.parentChange).toBeUndefined();
  const parent = item?.structuredParent;
  assert.ok(parent !== undefined && item !== undefined);
  expect(parent.reactTarget.location).not.toEqual(item.reactTarget.location);
  expect(parent.affectedCount).toBeGreaterThan(0);
});

test('조건부 배치를 계산해도 한 변만 바뀐 부모의 테두리가 남는다', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  const borders = (): Promise<string[]> =>
    target.evaluate((element) => {
      const style = getComputedStyle(element.parentElement as HTMLElement);
      return ['top', 'right', 'bottom', 'left'].map((side) =>
        style.getPropertyValue(`border-${side}-width`),
      );
    });
  await target.evaluate((element) => {
    const { style } = element.parentElement as HTMLElement;
    style.setProperty('--line', 'green');
    style.border = '3px solid var(--line)';
    style.borderTopColor = 'red';
  });
  await pick(stack, target);
  const before = await borders();
  expect(before).toEqual(['3px', '3px', '3px', '3px']);
  await setTextValue(page, INPUT, '모바일에서는 세로로, 모바일에서는 가로 가운데 맞춰줘');
  await expect(page.locator(STATUS)).toContainText('지금 화면에서는 바뀌지 않습니다');
  expect(await borders()).toEqual(before);
  await domClickButton(page, '확정');
  await expect.poll(() => panelText(page)).toContain('화면 크기·위치 요청 2건');
  expect(await borders()).toEqual(before);
});

test('단축 속성으로 적은 직접 CSS 의 방향에 맞춰 조건부 배치를 계산한다', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await target.evaluate((element) => {
    // 가운데를 눌러도 버튼 자신이 선택되게 한다.
    const part = '<i style="pointer-events: none">';
    element.innerHTML = `${part}구독</i>${part}하기</i>`;
    element.setAttribute('aria-label', '구독하기');
    (element as HTMLElement).style.display = 'block';
  });
  await pick(stack, target);
  await setTextValue(page, INPUT, '세로로 나란히');
  await choice(page, '이 요소 안쪽').click();
  await domClickButton(page, '확정');
  await expect(confirmButton(page)).toBeDisabled();
  await openAdvancedOptions(page);
  await setTextValue(page, '#raw-css', 'flex-flow: row;');
  await expect
    .poll(() => target.evaluate((element) => getComputedStyle(element).flexDirection))
    .toBe('row');

  await setTextValue(page, INPUT, '모바일에서는 가로 가운데 맞춰줘');
  await expect(page.locator(STATUS)).toContainText('지금 화면에서는 바뀌지 않습니다');
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const [item] = await listAll(stack);
  expect(item?.changes.map(({ property }) => property)).toContain('flex-direction');
  expect(item?.structuredRequests).toMatchObject([
    { declarations: [{ property: 'justify-content', value: 'center' }] },
  ]);
});

test('고정은 고른 것만 저장하고 닫으면 그 구절만 뺀다 (AC-12)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await pick(stack, target);
  await setTextValue(page, INPUT, '위에 고정해줘');
  await expect(choice(page, '화면 위에 고정')).toBeVisible();
  await expect(confirmButton(page)).toBeDisabled();
  await choice(page, '닫기').click();
  await expect(page.locator(INPUT)).toHaveValue('');
  await expect(page.locator(INPUT)).toBeFocused();
  await expect(choices(page)).toHaveCount(0);

  await setTextValue(page, INPUT, '위에 고정해줘');
  await choice(page, '스크롤 영역 안에서 고정').focus();
  await page.keyboard.press('Enter');
  await expect(choice(page, '스크롤 영역 안에서 고정')).toBeFocused();
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const [item] = await listAll(stack);
  expect(item?.structuredRequests).toMatchObject([{ kind: 'pin-scroll', text: '위에 고정해줘' }]);
});

test('선택지와 안내가 320px에서 넘치지 않는다 (NFR-4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await pick(stack, subscribeButton(page));
  await setTextValue(page, INPUT, '글자 흰색, 위에 고정해줘, 다른 거에 가려져');
  await expect(choices(page)).toHaveCount(2);
  await page.setViewportSize({ width: 320, height: 900 });
  const overflow = await page
    .locator(STATUS)
    .evaluate((root) =>
      [root, ...root.querySelectorAll('*')]
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.textContent),
    );
  expect(overflow).toEqual([]);
});
