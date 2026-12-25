import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../fixtures/stack';
import { openSidePanel } from '../../support/ui';

// INT-20261224-223232 — Pick 중 패널 조작이 뒤 페이지 요소를 선택하지 않는다.
// 합성 click()(isTrusted=false)은 결함을 재현하지 못하므로 패널도 실제 마우스·키보드로만 조작한다.

const PICK_RESULT_SETTLE_MS = 1_000;

const pickOn = (page: Page): Locator => page.getByRole('button', { name: '요소 선택 시작' });
const pickOff = (page: Page): Locator => page.getByRole('button', { name: '요소 선택 끄기' });

const startPick = async (page: Page): Promise<void> => {
  await pickOn(page).click();
  await expect(pickOff(page)).toBeVisible();
  await page.locator('#__csspicker_overlay_host__').waitFor({ state: 'attached' });
};

/** 선택 결과는 Pick 종료 뒤 비동기로 도착하므로, 잠시 기다린 뒤 선택이 없음을 단언한다. */
const expectNoSelection = async (page: Page): Promise<void> => {
  await page.waitForTimeout(PICK_RESULT_SETTLE_MS);
  await expect(page.locator('[aria-label="선택한 요소"]')).toHaveCount(0);
  await expect(page.locator('[data-first-steps]')).toBeVisible();
};

const highlightLabel = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const label = document
      .getElementById('__csspicker_overlay_host__')
      ?.shadowRoot?.querySelector<HTMLElement>('[data-cp-highlight-label]');
    return label?.style.display === 'block' ? (label.textContent ?? '') : '';
  });

const hoverLeaf = async (page: Page): Promise<{ x: number; y: number }> => {
  const leaf = page.getByTestId('nested-layer-6');
  await leaf.scrollIntoViewIfNeeded();
  const box = await leaf.boundingBox();
  if (box === null) {
    throw new Error('nested-layer-6 has no bounding box');
  }
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(point.x, point.y);
  await expect.poll(() => highlightLabel(page)).toContain('button');
  return point;
};

test("마우스로 'Pick 끄기'를 누르면 선택 없이 Pick 만 꺼진다 (E-1)", async ({ stack }) => {
  const page = await openSidePanel(stack);
  await startPick(page);
  await pickOff(page).click();
  await expect(pickOn(page)).toBeVisible();
  await expectNoSelection(page);
});

for (const key of ['Space', 'Enter'] as const) {
  test(`${key} 로 'Pick 끄기'를 눌러도 선택 없이 Pick 만 꺼진다 (E-2)`, async ({ stack }) => {
    const page = await openSidePanel(stack);
    await startPick(page);
    await pickOff(page).focus();
    await page.keyboard.press(key);
    await expect(pickOn(page)).toBeVisible();
    await expectNoSelection(page);
  });
}

test('Pick 중 패널 위치를 바꿔도 Pick 이 유지된다 (E-3)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await startPick(page);
  await page.getByRole('button', { name: '하단', exact: true }).click();
  await expect(page.locator('[data-cp-embed-panel]')).toHaveAttribute('data-dock', 'bottom');
  await expectNoSelection(page);
  await expect(pickOff(page)).toBeVisible();
});

test('포인터가 패널로 들어가면 페이지 강조가 사라진다 (E-4)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await startPick(page);
  await hoverLeaf(page);
  await pickOff(page).hover();
  await expect(page.locator('[data-cp-highlight="hover"]')).toBeHidden();
});

test('Pick 시작 버튼에 포커스가 남아도 층 순환과 페이지 선택이 된다 (E-5·E-6)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  await startPick(page);
  const point = await hoverLeaf(page);
  const leafLabel = await highlightLabel(page);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => highlightLabel(page)).not.toBe(leafLabel);
  expect(await highlightLabel(page)).not.toBe('');

  await page.mouse.click(point.x, point.y);
  await expect(page.locator('[aria-label="편집 패널"]')).toBeVisible({ timeout: 20_000 });
});

test('패널 버튼에 포커스가 있어도 Escape 로 Pick 을 취소한다 (E-7)', async ({ stack }) => {
  const page = await openSidePanel(stack);
  await startPick(page);
  await pickOff(page).focus();
  await page.keyboard.press('Escape');
  await expect(pickOn(page)).toBeVisible();
  await expect(page.locator('[data-cp-embed-panel]')).toBeVisible();
  await expectNoSelection(page);
});
