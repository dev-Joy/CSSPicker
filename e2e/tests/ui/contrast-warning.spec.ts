import type { Locator, Page } from '@playwright/test';
import { expect, test, type Stack } from '../../fixtures/stack';
import { waitForInspectorReady } from '../../support/inspector';
import {
  domClickButton,
  openAdvancedOptions,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261225-011042 — 글자와 배경의 대비 경고. 비율은 손으로 계산한 값이다.

const INPUT = 'textarea[aria-label="스타일 변경 요청"]';
const RAW_CSS = '#raw-css';
const UNKNOWN = '대비 확인 불가: 실제로 보이는 색을 알 수 없습니다';
const low = (after: string, before = '21.0'): string =>
  `대비가 낮아 읽기 어려울 수 있습니다: 변경 전 ${before}:1 → 변경 후 ${after}:1 (기준 4.5:1)`;

const subscribeButton = (page: Page): Locator =>
  page.getByRole('button', { name: '구독하기', exact: true });
const warningOf = (page: Page): Locator => page.locator('[data-contrast-warning]');

/** 페이지 스타일을 더한 뒤 고르고 마우스를 요소 밖으로 옮긴다. */
const open = async (stack: Stack, css: string): Promise<{ page: Page; target: Locator }> => {
  const page = await openSidePanel(stack);
  const target = subscribeButton(page);
  await target.evaluate((element) => element.classList.add('probe'));
  await page.addStyleTag({
    content: `.probe { color: black; background: white; font-size: 16px; } ${css}`,
  });
  await pickFromSidePanel(stack, page, target);
  await page.mouse.move(1, 1);
  return { page, target };
};

test('확정하거나 전송에 실패하면 남고 전송하면 사라진다 (AC-1·AC-10·AC-13·AC-18)', async ({
  stack,
}) => {
  const { page } = await open(stack, '');
  const warning = warningOf(page);
  await setTextValue(page, INPUT, 'color: yellow');
  await expect(warning).toHaveText(low('1.0'));
  await expect(
    page.locator('[data-cp-embed-panel] p[role="status"]', { hasText: low('1.0') }),
  ).toHaveCount(1);
  await page.setViewportSize({ width: 320, height: 900 });
  expect(await warning.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
    true,
  );
  expect(
    await page
      .locator('[data-cp-embed-panel]')
      .evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
  ).toBe(true);
  await domClickButton(page, '확정');
  await expect(warning).toHaveText(low('1.0'));
  expect(stack.consoleErrors).toEqual([]);

  await page.route('**/changes', (route) => route.abort());
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('전송하지 못했습니다');
  await expect(warning).toHaveText(low('1.0'));
  await page.unroute('**/changes');
  await sendPending(page);
  await expect.poll(() => panelText(page)).toContain('1건을 전송했습니다.');
  await expect(warning).toHaveCount(0);
});

test('투명한 부모와 반투명 배경을 합쳐 재고 그라데이션이면 확인 불가다 (AC-6·AC-7·AC-21)', async ({
  stack,
}) => {
  // 흰색 위의 검정 50% 두 겹 = 63.75. 글자 rgb(119,119,119) 과의 대비는 2.35, 노랑과는 9.7.
  const { page, target } = await open(
    stack,
    '.probe { background: rgba(0, 0, 0, 0.5); color: white; } :has(> .probe) { background: rgba(0, 0, 0, 0.5); } main { background: white; }',
  );
  const warning = warningOf(page);
  await setTextValue(page, INPUT, 'color: #777777');
  await expect(warning).toHaveText(low('2.3', '10.4'));
  await setTextValue(page, INPUT, 'color: yellow');
  await expect(warning).toHaveCount(0);

  await page.addStyleTag({ content: '.probe { background: white; color: yellow; }' });
  await setTextValue(page, INPUT, 'color: white; background-color: yellow');
  await expect(warning).toHaveText(`${low('1.0', '1.0')}. 변경 전부터 대비가 낮았습니다`);
  await setTextValue(page, INPUT, 'color: yellow; background-color: white');
  await expect(warning).toHaveCount(0);

  await target.evaluate((element) => {
    element.style.backgroundImage = 'linear-gradient(red, blue)';
  });
  await setTextValue(page, INPUT, 'color: black');
  await expect(warning).toHaveText(UNKNOWN);
  expect(stack.consoleErrors).toEqual([]);
});

test('전환의 끝 값으로 재고 전환·스크롤·화면을 그대로 둔다 (AC-20)', async ({ stack }) => {
  const { page, target } = await open(
    stack,
    '.probe { transition: color 20s linear; } main { padding-bottom: 3000px; }',
  );
  await page.evaluate(() => window.scrollTo(0, 40));
  await setTextValue(page, INPUT, 'color: yellow');
  await expect(warningOf(page)).toHaveText(low('1.0'));
  const measured = await target.evaluate(async (element) => {
    const read = () => {
      const animations = element.getAnimations();
      return {
        html: element.outerHTML,
        body: document.body.outerHTML,
        scroll: window.scrollY,
        color: getComputedStyle(element).color,
        count: animations.length,
        state: animations[0]?.playState,
        at: Number(animations[0]?.currentTime),
      };
    };
    const before = read();
    // 문서의 속성이 바뀌면 다시 잰다.
    document.documentElement.setAttribute('data-probe', '');
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { before, after: read() };
  });
  const { before, after } = measured;
  expect(after.html).toBe(before.html);
  expect(after.body).toBe(before.body);
  expect([before.scroll, after.scroll]).toEqual([40, 40]);
  expect([before.count, after.count]).toEqual([1, 1]);
  expect(after.state).toBe('running');
  expect(after.color).not.toBe('rgb(255, 255, 0)');
  expect(after.at).toBeGreaterThan(before.at);
  expect(after.at - before.at).toBeLessThan(5_000);
  await expect(warningOf(page)).toHaveText(low('1.0'));
  expect(stack.consoleErrors).toEqual([]);
});

test('직접 CSS 입력의 var()는 확인 불가이고 테마를 바꾸면 새로 잰다 (AC-15·AC-16)', async ({
  stack,
}) => {
  const { page } = await open(
    stack,
    ':root { --primary: rgb(0, 0, 0); } .dark .probe { background: yellow; }',
  );
  const warning = warningOf(page);
  await page.evaluate(() => document.documentElement.classList.remove('dark'));

  await openAdvancedOptions(page);
  await setTextValue(page, RAW_CSS, 'background-color: var(--primary)');
  await expect(warning).toHaveText(UNKNOWN);

  await setTextValue(page, RAW_CSS, '');
  await setTextValue(page, INPUT, 'color: #777777');
  await expect(warning).toHaveText(low('4.4'));
  await page.evaluate(() => document.documentElement.classList.add('dark'));
  // 노란 배경 위: 검정 19.5, 회색 4.17
  await expect(warning).toHaveText(low('4.1', '19.5'));
  await page.evaluate(() => document.documentElement.classList.remove('dark'));
  await expect(warning).toHaveText(low('4.4'));
  expect(stack.consoleErrors).toEqual([]);
});

test('Chrome 내장 AI 미리보기가 만든 색도 같은 경고를 보인다 (AC-14)', async ({ stack }) => {
  const page = await stack.context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(message.text());
    }
  });
  await page.addInitScript(() => {
    const createSession = () => ({
      prompt: async () =>
        JSON.stringify({
          patches: [
            {
              target: 'self',
              declarations: [{ property: 'color', value: 'yellow' }],
            },
          ],
        }),
      clone: async () => createSession(),
      destroy: () => undefined,
    });
    (globalThis as Record<string, unknown>)['LanguageModel'] = {
      availability: async () => 'available',
      create: async () => createSession(),
    };
  });

  await page.goto(stack.url);
  await waitForInspectorReady(page);
  const target = subscribeButton(page);
  await target.evaluate((element) => element.classList.add('probe'));
  await page.addStyleTag({ content: '.probe { color: black; background: white; font-size: 16px; }' });
  await pickFromSidePanel({ ...stack, page }, page, target);
  await page.mouse.move(1, 1);

  await expect(page.locator('[data-chrome-ai-chip="available"]')).toBeVisible();
  await setTextValue(page, INPUT, '글자 노란색으로');
  await expect(warningOf(page)).toHaveText(low('1.0'));
  expect(errors).toEqual([]);
});

test('마우스가 요소 위에 있는 동안은 재지 않고 벗어나면 잰다 (AC-17)', async ({ stack }) => {
  const { page, target } = await open(stack, '.probe:hover { background: black; }');
  await target.hover();
  await setTextValue(page, INPUT, 'color: yellow');
  await expect.poll(() => target.evaluate((element) => element.style.color)).toBe('yellow');
  await expect(warningOf(page)).toHaveCount(0);
  await page.mouse.move(1, 1);
  await expect(warningOf(page)).toHaveText(low('1.0'));
  expect(stack.consoleErrors).toEqual([]);
});
