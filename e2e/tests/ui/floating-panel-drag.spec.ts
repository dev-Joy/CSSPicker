import assert from 'node:assert/strict';
import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../../fixtures/stack';
import { openSidePanel } from '../../support/ui';

// INT-20261231-114121 — 플로팅 패널 마우스 드래그 이동, 뒤쪽 요소 픽, 영속화, 클램핑, 더블클릭 복귀.

const STORAGE_KEY = 'csspicker.floatingPanelPosition';

const panelOf = (page: Page): Locator => page.locator('[data-cp-embed-panel]');
const fabOf = (page: Page): Locator => page.locator('[data-cp-embed-fab]');
const dragHandleOf = (page: Page): Locator => page.locator('[data-cp-embed-drag-handle]');
const dragGripOf = (page: Page): Locator => page.locator('[data-cp-embed-drag-grip]');
const headerTitleOf = (page: Page): Locator =>
  panelOf(page).getByRole('heading', { name: 'CSSPicker', exact: true });
const pickOn = (page: Page): Locator => page.getByRole('button', { name: '요소 선택 시작' });
const pickOff = (page: Page): Locator => page.getByRole('button', { name: '요소 선택 끄기' });

const dragHeaderBy = async (page: Page, dx: number, dy: number): Promise<void> => {
  const titleBox = await headerTitleOf(page).boundingBox();
  assert.ok(titleBox !== null, 'floating panel header title must have a bounding box');
  const startX = titleBox.x + titleBox.width / 2;
  const startY = titleBox.y + titleBox.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps: 8 });
  await page.mouse.up();
};

test('플로팅 패널을 드래그해 치운 뒤 가려졌던 페이지 요소를 픽할 수 있다 (AC-2·AC-7)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  await expect(panelOf(page)).toHaveAttribute('data-dock', 'floating');
  await expect(dragHandleOf(page)).toBeVisible();
  await expect(dragGripOf(page)).toBeVisible();

  const initialBox = await panelOf(page).boundingBox();
  assert.ok(initialBox !== null, 'floating panel must have an initial bounding box');

  await page.evaluate(
    ({ x, y }) => {
      const button = document.createElement('button');
      button.id = 'behind-floating-panel';
      button.type = 'button';
      button.textContent = '뒤쪽 가려진 버튼';
      button.style.cssText = `position:fixed;left:${Math.round(x)}px;top:${Math.round(y)}px;padding:8px 12px;background:#fef08a;border:1px solid #ca8a04;z-index:10;`;
      document.body.append(button);
    },
    { x: initialBox.x + initialBox.width / 2 - 50, y: initialBox.y + initialBox.height / 2 - 18 },
  );

  await pickOn(page).click();
  await expect(pickOff(page)).toBeVisible();

  // 픽 모드 활성 중 헤더를 드래그해도 페이지 요소를 잘못 선택하지 않는다.
  await dragHeaderBy(page, -520, -140);
  await expect(pickOff(page)).toBeVisible();
  await expect(page.locator('[aria-label="선택한 요소"]')).toHaveCount(0);

  const movedBox = await panelOf(page).boundingBox();
  assert.ok(movedBox !== null, 'moved floating panel must have a bounding box');
  expect(movedBox.x).toBeLessThan(initialBox.x - 200);

  // 패널이 치워져 드러난 뒤쪽 요소를 픽 모드로 클릭해 선택한다.
  const target = page.locator('#behind-floating-panel');
  await target.hover();
  await target.click();
  await expect(page.locator('[aria-label="편집 패널"]')).toBeVisible({ timeout: 20_000 });
  expect(stack.consoleErrors).toEqual([]);
});

test('플로팅 위치가 접기/열기·도킹 전환·새로고침 후에도 유지되고 FAB 는 고정된다 (AC-3·AC-6)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const fabBefore = await fabOf(page).boundingBox();
  assert.ok(fabBefore !== null, 'FAB must have a bounding box');

  await dragHeaderBy(page, -320, -120);
  const movedBox = await panelOf(page).boundingBox();
  assert.ok(movedBox !== null, 'moved panel must have a bounding box');

  const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
  expect(stored).not.toBeNull();

  // FAB 위치는 변하지 않는다.
  const fabAfter = await fabOf(page).boundingBox();
  assert.ok(fabAfter !== null, 'FAB must still have a bounding box');
  expect(Math.abs(fabAfter.x - fabBefore.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(fabAfter.y - fabBefore.y)).toBeLessThanOrEqual(1);

  // 접기 → FAB 로 다시 열기 후 위치 유지.
  await panelOf(page).locator('[data-cp-embed-collapse]').click();
  await expect(panelOf(page)).toHaveCount(0);
  await fabOf(page).click();
  await expect(panelOf(page)).toBeVisible();
  const reopenedBox = await panelOf(page).boundingBox();
  assert.ok(reopenedBox !== null);
  expect(Math.abs(reopenedBox.x - movedBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(reopenedBox.y - movedBox.y)).toBeLessThanOrEqual(2);

  // right / bottom 도킹에서는 그립이 숨겨지고 드래그가 비활성화된다.
  await panelOf(page).locator('[data-cp-embed-dock="right"]').click();
  await expect(panelOf(page)).toHaveAttribute('data-dock', 'right');
  await expect(dragGripOf(page)).toHaveCount(0);
  await expect(dragHandleOf(page)).toHaveCount(0);

  await panelOf(page).locator('[data-cp-embed-dock="bottom"]').click();
  await expect(panelOf(page)).toHaveAttribute('data-dock', 'bottom');
  await expect(dragGripOf(page)).toHaveCount(0);

  // floating 복귀 시 저장된 위치로 돌아온다.
  await panelOf(page).locator('[data-cp-embed-dock="floating"]').click();
  await expect(panelOf(page)).toHaveAttribute('data-dock', 'floating');
  await expect(dragGripOf(page)).toBeVisible();
  const restoredBox = await panelOf(page).boundingBox();
  assert.ok(restoredBox !== null);
  expect(Math.abs(restoredBox.x - movedBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(restoredBox.y - movedBox.y)).toBeLessThanOrEqual(2);

  // 새로고침 후에도 마지막 플로팅 위치가 복원된다.
  await page.reload();
  await openSidePanel(stack);
  const reloadedBox = await panelOf(page).boundingBox();
  assert.ok(reloadedBox !== null);
  expect(Math.abs(reloadedBox.x - movedBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(reloadedBox.y - movedBox.y)).toBeLessThanOrEqual(2);
  expect(stack.consoleErrors).toEqual([]);
});

test('뷰포트 밖 드래그 및 창 리사이즈 시 패널이 8px 여백 안으로 클램핑된다 (AC-4)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const viewport = page.viewportSize();
  assert.ok(viewport !== null, 'viewport size must be defined');

  // 좌상단 바깥으로 드래그.
  await dragHeaderBy(page, -viewport.width - 200, -viewport.height - 200);
  const topLeftBox = await panelOf(page).boundingBox();
  assert.ok(topLeftBox !== null);
  expect(topLeftBox.x).toBeGreaterThanOrEqual(7);
  expect(topLeftBox.y).toBeGreaterThanOrEqual(7);

  // 우하단 바깥으로 드래그.
  await dragHeaderBy(page, viewport.width + 300, viewport.height + 300);
  const bottomRightBox = await panelOf(page).boundingBox();
  assert.ok(bottomRightBox !== null);
  expect(bottomRightBox.x + bottomRightBox.width).toBeLessThanOrEqual(viewport.width - 7);
  expect(bottomRightBox.y + bottomRightBox.height).toBeLessThanOrEqual(viewport.height - 7);

  // 창 축소 시 새 뷰포트 안으로 자동 보정된다.
  await page.setViewportSize({ width: 700, height: 500 });
  await expect
    .poll(async () => {
      const box = await panelOf(page).boundingBox();
      if (box === null) return false;
      return (
        box.x >= 7 &&
        box.y >= 7 &&
        box.x + box.width <= 700 - 7 &&
        box.y + box.height <= 500 - 7
      );
    })
    .toBe(true);
  expect(stack.consoleErrors).toEqual([]);
});

test('플로팅 헤더를 더블클릭하면 기본 우하단 위치로 복귀하고 저장값이 삭제된다 (AC-5)', async ({
  stack,
}) => {
  const page = await openSidePanel(stack);
  const initialBox = await panelOf(page).boundingBox();
  assert.ok(initialBox !== null);

  await dragHeaderBy(page, -400, -160);
  const movedBox = await panelOf(page).boundingBox();
  assert.ok(movedBox !== null);
  expect(Math.abs(movedBox.x - initialBox.x)).toBeGreaterThan(100);
  expect(await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY)).not.toBeNull();

  await headerTitleOf(page).dblclick();
  await expect
    .poll(() => page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY))
    .toBeNull();

  const resetBox = await panelOf(page).boundingBox();
  assert.ok(resetBox !== null);
  expect(Math.abs(resetBox.x - initialBox.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(resetBox.y - initialBox.y)).toBeLessThanOrEqual(2);
  expect(stack.consoleErrors).toEqual([]);
});
