import assert from 'node:assert/strict';
import { isDomMovePendingChange, type McpListPendingResult } from '@csspicker/shared';
import type { Locator, Page } from '@playwright/test';
import { expect, test, type Stack } from '../../fixtures/stack';
import {
  domClickButton,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261225-011039 — 프로젝트의 색 변수 이름으로 요청하기.

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const STATUS = '[data-style-request-preview-status="true"]';

const subscribeButton = (page: Page): Locator =>
  page.getByRole('button', { name: '구독하기', exact: true });
const choice = (page: Page, name: string): Locator =>
  page.locator('[data-style-request-choice]').getByRole('button', { name, exact: true });
const background = (target: Locator): Promise<string> =>
  target.evaluate((element) => getComputedStyle(element).backgroundColor);

/** 예제에는 없는 변수를 페이지 스타일시트로 더한다. */
const addVariables = async (page: Page, css: string): Promise<void> => {
  await page.addStyleTag({ content: css });
};
const pick = async (stack: Stack, target: Locator): Promise<void> => {
  await pickFromSidePanel(stack, stack.page, target);
  await stack.page.mouse.move(1, 1);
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

test('변수 이름으로 말한 색을 미리보고 이름과 화면의 색을 전달한다 (AC-2·AC-11)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  await addVariables(page, ':root { --brand: rgb(10, 120, 60); }');
  const target = subscribeButton(page);
  // 색이 천천히 바뀌는 버튼에서도 전환 중간색이 아니라 변수의 색을 전달해야 한다.
  await target.evaluate((element) => {
    element.style.transition = 'background-color 2s';
  });
  await pick(stack, target);
  await setTextValue(page, INPUT, '배경 브랜드색으로 될까요?');
  await expect.poll(() => background(target), { timeout: 10_000 }).toBe('rgb(10, 120, 60)');
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const [item] = await listAll(stack);
  expect(item?.changes).toEqual([
    expect.objectContaining({
      property: 'background-color',
      after: 'var(--brand)',
      afterTokenValue: 'rgb(10, 120, 60)',
    }),
  ]);
  expect(stack.consoleErrors).toEqual([]);
});

test('조상에서 다시 정의한 HSL 숫자 변수는 그 요소의 색을 쓴다 (AC-9)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await addVariables(page, ':root { --brand: 0 100% 50%; } main { --brand: 120 100% 25%; }');
  const target = subscribeButton(page);
  expect(await target.evaluate((element) => element.closest('main') !== null)).toBe(true);
  await pick(stack, target);
  await setTextValue(page, INPUT, '배경 브랜드 색으로');
  await expect.poll(() => background(target)).toBe('rgb(0, 128, 0)');
  await domClickButton(page, '확정');
  await expect.poll(() => background(target)).toBe('rgb(0, 128, 0)');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const [item] = await listAll(stack);
  expect(item?.changes[0]).toMatchObject({
    after: 'hsl(var(--brand))',
    afterTokenValue: 'rgb(0, 128, 0)',
  });
});

test('맞는 변수가 둘이면 고르게 하고 닫으면 적용하지 않는다 (AC-5)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await addVariables(page, ':root { --brand: rgb(10, 120, 60); --color-brand: rgb(20, 30, 200); }');
  const target = subscribeButton(page);
  const before = await background(target);
  await pick(stack, target);
  await setTextValue(page, INPUT, '배경 브랜드 색으로');
  await expect(choice(page, '배경색 --brand')).toBeVisible();
  expect(await background(target)).toBe(before);
  await choice(page, '닫기').click();
  await expect(choice(page, '배경색 --brand')).toHaveCount(0);
  expect(await background(target)).toBe(before);
  await domClickButton(page, '미리보기 적용');
  await choice(page, '배경색 --color-brand').click();
  await page.mouse.move(1, 1);
  await expect.poll(() => background(target)).toBe('rgb(20, 30, 200)');
  expect(stack.consoleErrors).toEqual([]);
});

test('색이 아닌 변수와 없는 변수는 적용하지 않고 알린다 (AC-6·AC-10)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await addVariables(
    page,
    ':root { --size-token: 8px; --fade-token: linear-gradient(red, blue); }',
  );
  const target = subscribeButton(page);
  const before = await background(target);
  await pick(stack, target);
  for (const name of ['size-token', 'fade-token']) {
    await setTextValue(page, INPUT, `배경 ${name}으로`);
    await expect(page.locator(STATUS)).toContainText(`배경 ${name}으로`);
    await expect(page.locator(STATUS)).toContainText('색이 아닌 변수예요');
    expect(await background(target)).toBe(before);
    expect(await target.evaluate((element) => getComputedStyle(element).backgroundImage)).toBe(
      'none',
    );
  }
  await setTextValue(page, INPUT, '배경 브랜드 색으로');
  await expect(page.locator(STATUS)).toContainText('브랜드 색에 맞는 변수를 찾지 못했어요');
  expect(await background(target)).toBe(before);
  expect(stack.consoleErrors).toEqual([]);
});

test('화면 크기 요청에는 변수 이름만 전달한다', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await addVariables(page, ':root { --brand: 120 100% 25%; }');
  const target = subscribeButton(page);
  const before = await background(target);
  await pick(stack, target);
  await setTextValue(page, INPUT, '모바일에서는 배경 브랜드 색으로');
  await expect(page.locator(STATUS)).toContainText('모바일');
  await domClickButton(page, '확정');
  expect(await background(target)).toBe(before);
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const [item] = await listAll(stack);
  expect(item?.structuredRequests?.[0]?.declarations).toEqual([
    { property: 'background-color', value: 'hsl(var(--brand))' },
  ]);
});

const RED = 'rgb(200, 0, 0)';

for (const [name, css] of [
  [
    '조상에서 다시 정의',
    `:root { --brand: rgb(10, 120, 60); --color-brand: ${RED}; } main { --brand: ${RED}; }`,
  ],
  [
    '꺼진 테마',
    `:root { --brand: ${RED}; --color-brand: ${RED}; } :root.other-theme { --brand: black; }
     @media (width < 1px) { :root { --brand: black; } }`,
  ],
  [
    '어두운 화면의 두 색',
    `:root { color-scheme: dark; --brand: light-dark(black, ${RED}); --color-brand: ${RED}; }`,
  ],
] as const) {
  test(`고르기 견본은 요소에서 계산한 색이고 화면은 그대로다: ${name} (AC-5)`, async ({
    stack,
  }) => {
    const page = await openSidePanel(stack);
    await addVariables(page, css);
    const target = subscribeButton(page);
    await pick(stack, target);
    const before = await target.evaluate((element) => element.outerHTML);
    await setTextValue(page, INPUT, '배경 브랜드 색으로');
    for (const option of ['배경색 --brand', '배경색 --color-brand']) {
      await expect(choice(page, option).locator('span')).toHaveCSS('background-color', RED);
    }
    expect(await target.evaluate((element) => element.outerHTML)).toBe(before);
    await choice(page, '배경색 --brand').click();
    await page.mouse.move(1, 1);
    await expect.poll(() => background(target)).toBe(RED);
    expect(stack.consoleErrors).toEqual([]);
  });
}

for (const [value, request, color] of [
  ['light-dark(black, rgb(200, 0, 0))', '배경 브랜드 색으로', RED],
  ['CanvasText', '배경 브랜드 색으로', 'rgb(255, 255, 255)'],
  ['currentColor', '배경 브랜드 색으로, 글자 rgb(1, 2, 3)', 'rgb(1, 2, 3)'],
  ['222  47%  11%', '배경 브랜드 색으로', 'rgb(15, 23, 41)'],
  ['222, 47%, 11%', '배경 브랜드 색으로', 'rgb(15, 23, 41)'],
  ['222 47% 11% / 0.5', '배경 브랜드 색으로', 'rgba(15, 23, 41, 0.5)'],
  ['rgb(200 30 40 / 10%)', '배경 브랜드 색으로', 'rgba(200, 30, 40, 0.1)'],
  ['#c81e281a', '배경 브랜드 색으로', 'rgba(200, 30, 40, 0.1)'],
] as const) {
  test(`전달하는 색은 전환이 끝난 뒤 화면의 색이다: ${value} (AC-9)`, async ({ stack }) => {
    const page = await openSidePanel(stack);
    await addVariables(page, `:root { color-scheme: dark; --brand: ${value}; }`);
    const target = subscribeButton(page);
    await target.evaluate((element) => {
      element.style.transition = 'all 1s';
    });
    await pick(stack, target);
    await setTextValue(page, INPUT, request);
    await expect.poll(() => background(target), { timeout: 10_000 }).toBe(color);
    await domClickButton(page, '확정');
    await sendPending(page);
    await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
    const [item] = await listAll(stack);
    expect(item?.changes.find(({ property }) => property === 'background-color')).toMatchObject({
      afterTokenValue: color,
    });
    expect(stack.consoleErrors).toEqual([]);
  });
}

test('상태에 쓴 변수는 그 상태에서 보일 색을 전달한다 (AC-9)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await addVariables(page, ':root { --brand: currentColor; }');
  const target = subscribeButton(page);
  await pick(stack, target);
  await setTextValue(
    page,
    INPUT,
    '마우스 올리면 배경 브랜드 색으로, 마우스 올리면 글자 rgb(1, 2, 3)',
  );
  await expect(page.locator(STATUS)).toContainText('마우스');
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('건을 전송했습니다.');
  const items = await listAll(stack);
  expect(
    items.flatMap(({ changes }) => changes).find(({ property }) => property === 'background-color'),
  ).toMatchObject({ after: 'var(--brand)', afterTokenValue: 'rgb(1, 2, 3)' });
});

test('화면 크기 요청의 후보가 여럿이면 이름을 알리고 좁은 화면에서도 넘치지 않는다', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  await addVariables(page, ':root { --danger: red; --color-danger: red; --destructive: red; }');
  const target = subscribeButton(page);
  await pick(stack, target);
  await page.setViewportSize({ width: 320, height: 700 });
  await setTextValue(page, INPUT, '모바일에서는 배경 위험 색으로');
  const hint = page.locator('li', { hasText: '맞는 변수가 여러 개예요' });
  await expect(hint).toContainText('--danger, --color-danger');
  await expect(hint).toContainText('"배경색 var(--danger)"');
  expect(
    await hint.evaluate((element) => {
      const { right } = element.getBoundingClientRect();
      return element.scrollWidth <= element.clientWidth && right <= window.innerWidth;
    }),
  ).toBe(true);
});

for (const value of ['light-dark(black, rgb(200, 0, 0))', 'currentColor', '#c81e281a']) {
  test(`견본 색을 읽어도 전환 이벤트가 없고 움직이던 것이 이어진다: ${value}`, async ({
    stack,
  }) => {
    const page = await openSidePanel(stack);
    await addVariables(
      page,
      `:root { color-scheme: dark; --brand: ${value}; --color-brand: ${value}; }
       @keyframes e2e-spin { to { rotate: 360deg; } }`,
    );
    const target = subscribeButton(page);
    await pick(stack, target);
    await target.evaluate(async (element) => {
      element.style.cssText = 'opacity: 1; transition: all 60s linear; animation: e2e-spin 60s';
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      await frame();
      for (const animation of element.getAnimations()) {
        if ('transitionProperty' in animation) {
          animation.finish();
        }
      }
      element.style.opacity = '0';
      await frame();
      await frame();
      const seen: string[] = [];
      for (const type of ['run', 'start', 'end', 'cancel']) {
        document.addEventListener(
          `transition${type}`,
          (event) => {
            if (event.target instanceof Node && event.target.contains(element)) {
              seen.push(`${type}:${(event as TransitionEvent).propertyName}`);
            }
          },
          true,
        );
      }
      Object.assign(window, { e2eSeen: seen, e2eMoving: element.getAnimations() });
    });
    const read = () =>
      target.evaluate((element) => {
        const { e2eSeen, e2eMoving } = window as unknown as {
          e2eSeen: string[];
          e2eMoving: Animation[];
        };
        const { backgroundColor, color, borderTopColor } = getComputedStyle(element);
        return {
          seen: e2eSeen,
          html: element.outerHTML,
          colors: [backgroundColor, color, borderTopColor],
          moving: element
            .getAnimations()
            .map((animation, at) => [animation === e2eMoving[at], animation.playState]),
        };
      });
    const before = await read();
    expect(before.moving).toEqual([
      [true, 'running'],
      [true, 'running'],
    ]);
    await setTextValue(page, INPUT, '브랜드 색으로');
    await expect(choice(page, '글자색 --color-brand').locator('span')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await read()).toEqual(before);
    expect(before.seen).toEqual([]);
  });
}

test('이어받아 바꾼 문장도 고르기 전에는 버튼만 보인다 (AC-5)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await addVariables(page, ':root { --brand: rgb(10, 120, 60); --color-brand: rgb(20, 30, 200); }');
  const target = subscribeButton(page);
  const before = await background(target);
  await pick(stack, target);
  await setTextValue(page, INPUT, '배경 파란색');
  await expect.poll(() => background(target)).toBe('rgb(0, 0, 255)');
  await setTextValue(page, INPUT, '방금 거 말고 배경 브랜드 색으로');
  await domClickButton(page, '미리보기 적용');
  await expect(choice(page, '배경색 --brand')).toBeVisible();
  await expect(choice(page, '닫기')).toBeVisible();
  await expect(page.locator(STATUS)).not.toContainText('이어서 적용했어요');
  await expect.poll(() => background(target)).toBe(before);
  await choice(page, '배경색 --color-brand').click();
  await page.mouse.move(1, 1);
  await expect.poll(() => background(target)).toBe('rgb(20, 30, 200)');
  expect(stack.consoleErrors).toEqual([]);
});

test('같은 변수라도 자리마다 그 자리의 색을 전달한다 (AC-9)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await addVariables(
    page,
    ':root { --brand: color-mix(in srgb, currentColor 50%, rgb(200, 0, 0)); }',
  );
  const target = subscribeButton(page);
  await target.evaluate((element) => {
    element.style.transition = 'none';
    element.parentElement?.style.setProperty('color', 'rgb(0, 0, 0)');
  });
  await pick(stack, target);
  await setTextValue(page, INPUT, '배경 브랜드 색으로, 글자 브랜드 색으로');
  await expect(page.locator(STATUS)).toContainText('2개 속성');
  await domClickButton(page, '확정');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  const [item] = await listAll(stack);
  // 글자는 부모의 글자색과, 배경은 그렇게 바뀐 글자색과 섞인다.
  expect(
    Object.fromEntries(item?.changes.map((one) => [one.property, one.afterTokenValue]) ?? []),
  ).toEqual({ 'background-color': 'rgb(150, 0, 0)', color: 'rgb(100, 0, 0)' });
});
