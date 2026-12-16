import assert from 'node:assert/strict';
import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures/stack';
import {
  activateFixtureTab,
  domClickButton,
  domClickSelector,
  openSidePanel,
  waitForRelayed,
} from '../../support/ui';

// INT-20261215-140844 — 드래그 기반 DOM 이동(reorder) UI E2E(Shadow DOM Drop Indicator + 즉시 재배치 + Undo/Redo + 콘솔 에러 0건).

const headerChildrenOrder = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('main > header > *')).map(
      (element) => `${element.tagName}:${(element.textContent ?? '').trim()}`,
    ),
  );

const isDropIndicatorVisible = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const indicator = document
      .getElementById('__csspicker_overlay_host__')
      ?.shadowRoot?.querySelector('[data-cp-drop-indicator]');
    if (!(indicator instanceof HTMLElement)) {
      return false;
    }
    const rect = indicator.getBoundingClientRect();
    return indicator.style.display === 'block' && (rect.width > 0 || rect.height > 0);
  });

test('이동 모드 활성화 → 형제 드래그 시 Shadow DOM Drop Indicator 표시 → 드롭 순서 변경 → Undo/Redo 원복·재적용 및 콘솔 에러 0건을 검증한다', async ({
  stack,
}) => {
  const sidePanel = await openSidePanel(stack);
  const sidePanelConsoleErrors: string[] = [];
  sidePanel.on('console', (message) => {
    if (message.type() === 'error') {
      sidePanelConsoleErrors.push(`sidepanel console: ${message.text()}`);
    }
  });
  sidePanel.on('pageerror', (error) => {
    sidePanelConsoleErrors.push(`sidepanel pageerror: ${error.message}`);
  });

  await activateFixtureTab(stack);

  const initialOrder = await headerChildrenOrder(stack.page);
  expect(initialOrder).toHaveLength(3);
  const reorderedExpected = [initialOrder[1], initialOrder[2], initialOrder[0]];

  // 1) SidePanel에서 DOM 이동 모드 활성화
  await domClickButton(sidePanel, 'DOM 이동');
  await expect(sidePanel.getByRole('button', { name: '이동 끄기' })).toBeVisible();
  await waitForRelayed(stack, 'DOM_MOVE_MODE_SET');

  // 2) 같은 부모(main > header) 내 첫 번째 형제를 세 번째 형제 아래로 Pointer Events 드래그
  const firstChild = stack.page.locator('main > header > *').nth(0);
  const thirdChild = stack.page.locator('main > header > *').nth(2);
  const firstBox = await firstChild.boundingBox();
  const thirdBox = await thirdChild.boundingBox();
  assert.ok(firstBox !== null, 'first header child must have a bounding box');
  assert.ok(thirdBox !== null, 'third header child must have a bounding box');

  const startX = firstBox.x + firstBox.width / 2;
  const startY = firstBox.y + firstBox.height / 2;
  const targetX = thirdBox.x + thirdBox.width / 2;
  const targetY = thirdBox.y + thirdBox.height * 0.85;

  await stack.page.mouse.move(startX, startY);
  await stack.page.mouse.down();
  await stack.page.mouse.move(targetX, targetY, { steps: 10 });

  // 3) Shadow DOM 단일 호스트(#__csspicker_overlay_host__) 내부 [data-cp-drop-indicator] 표시 확인
  await expect.poll(() => isDropIndicatorVisible(stack.page), { timeout: 10_000 }).toBe(true);

  // 4) 드롭 시 형제 순서 즉시 변경 확인
  await stack.page.mouse.up();
  await expect
    .poll(() => headerChildrenOrder(stack.page), { timeout: 10_000 })
    .toEqual(reorderedExpected);

  // 5) Undo 클릭 → DOM 원복 확인
  const undoButton = sidePanel.locator('button[aria-label="DOM 이동 실행 취소"]');
  await expect(undoButton).toBeEnabled({ timeout: 15_000 });
  await domClickSelector(sidePanel, 'button[aria-label="DOM 이동 실행 취소"]');
  await expect
    .poll(() => headerChildrenOrder(stack.page), { timeout: 10_000 })
    .toEqual(initialOrder);

  // 6) Redo 클릭 → DOM 재적용 확인
  const redoButton = sidePanel.locator('button[aria-label="DOM 이동 다시 실행"]');
  await expect(redoButton).toBeEnabled({ timeout: 15_000 });
  await domClickSelector(sidePanel, 'button[aria-label="DOM 이동 다시 실행"]');
  await expect
    .poll(() => headerChildrenOrder(stack.page), { timeout: 10_000 })
    .toEqual(reorderedExpected);

  // 7) 콘솔 에러 0건 확인
  expect(stack.consoleErrors).toEqual([]);
  expect(sidePanelConsoleErrors).toEqual([]);
});
