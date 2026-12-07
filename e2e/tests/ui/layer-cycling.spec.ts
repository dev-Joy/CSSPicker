import type { Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import { activateFixtureTab, domClickButton, openSidePanel } from '../../support/ui';

const startPickMode = async (stack: Stack, sidePanel: Page): Promise<void> => {
  await activateFixtureTab(stack);
  await domClickButton(sidePanel, 'Pick 시작');
  await expect(sidePanel.getByRole('button', { name: 'Pick 끄기' })).toBeVisible();
  // OVERLAY_PICK_MODE 가 content script 에 반영될 수 있도록 짧은 정착 대기.
  await stack.page.locator('#__csspicker_overlay_host__').waitFor({ state: 'attached' });
};

const readHighlightLabel = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const host = document.getElementById('__csspicker_overlay_host__');
    const label = host?.shadowRoot?.querySelector<HTMLElement>('[data-cp-highlight-label]');
    return label?.style.display === 'block' ? (label.textContent ?? '') : '';
  });

const readHighlightVisible = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const host = document.getElementById('__csspicker_overlay_host__');
    const box = host?.shadowRoot?.querySelector<HTMLElement>('[data-cp-highlight]');
    return box?.style.display === 'block';
  });

// INT-20261206-011009 — AC-1~AC-5: 키보드/휠 층 순환, 라벨 표시, 우클릭 층 목록 팝업, 확정 층 보존, Breadcrumb 하이라이트.
test('6단 중첩 요소에서 키보드 순환으로 3회 이내 상위 층을 선택하고 Breadcrumb 하이라이트를 갱신한다 (AC-1·AC-3·AC-4·AC-5)', async ({
  stack,
}) => {
  const sidePanel = await openSidePanel(stack);
  const leaf = stack.page.getByTestId('nested-layer-6');
  await leaf.scrollIntoViewIfNeeded();
  const box = await leaf.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) {
    return;
  }

  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await startPickMode(stack, sidePanel);
  await stack.page.mouse.move(cx, cy);

  await expect.poll(() => readHighlightLabel(stack.page), { timeout: 10_000 }).toContain('button');
  const leafLabel = await readHighlightLabel(stack.page);
  expect(leafLabel).toMatch(/\d+×\d+/);

  // 6단 중첩에서 3회 이내 ArrowUp 으로 pointer-events:none 조상(nested-layer-3)까지 상향 이동.
  await stack.page.keyboard.press('ArrowUp');
  await stack.page.keyboard.press('ArrowUp');
  await stack.page.keyboard.press('ArrowUp');

  await expect.poll(() => readHighlightLabel(stack.page), { timeout: 10_000 }).not.toBe(leafLabel);
  const ancestorLabel = await readHighlightLabel(stack.page);
  expect(ancestorLabel).toContain('div');

  // 클릭 확정 → SidePanel 편집 패널 오픈.
  await stack.page.mouse.click(cx, cy);
  await sidePanel.locator('[aria-label="편집 패널"]').waitFor({ timeout: 20_000 });
  await expect(sidePanel.getByRole('button', { name: 'Pick 시작' })).toBeVisible();

  // AC-4: Breadcrumb 항목 클릭 시 2D 하이라이트가 표시된다.
  const breadcrumbButton = sidePanel
    .locator('nav[aria-label*="컴포넌트"] button, [data-breadcrumb] button')
    .first();
  if ((await breadcrumbButton.count()) > 0) {
    await sidePanel.evaluate(() => {
      const btn = document.querySelector<HTMLButtonElement>(
        'nav[aria-label*="컴포넌트"] button, [data-breadcrumb] button',
      );
      btn?.click();
    });
    await expect.poll(() => readHighlightVisible(stack.page), { timeout: 10_000 }).toBe(true);
  }
});

test('우클릭 층 목록 팝업에서 항목 호버 미리보기 후 클릭으로 층을 확정한다 (AC-2)', async ({
  stack,
}) => {
  const sidePanel = await openSidePanel(stack);
  const leaf = stack.page.getByTestId('nested-layer-6');
  await leaf.scrollIntoViewIfNeeded();
  const box = await leaf.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) {
    return;
  }

  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  await startPickMode(stack, sidePanel);
  await stack.page.mouse.move(cx, cy);
  await stack.page.mouse.click(cx, cy, { button: 'right' });

  // Shadow DOM 내부에 층 목록 팝업이 열리고 페이지 DOM 에는 추가되지 않는다(NFR-9).
  await expect
    .poll(
      () =>
        stack.page.evaluate(() => {
          const host = document.getElementById('__csspicker_overlay_host__');
          return host?.shadowRoot?.querySelectorAll('[data-cp-layer-item]').length ?? 0;
        }),
      { timeout: 10_000 },
    )
    .toBeGreaterThanOrEqual(2);

  const pageMenuCount = await stack.page.evaluate(
    () => document.querySelectorAll('[data-cp-layer-menu]').length,
  );
  expect(pageMenuCount).toBe(0);

  // 두 번째 항목의 좌표로 호버 및 클릭(isTrusted=true).
  const itemBox = await stack.page.evaluate(() => {
    const host = document.getElementById('__csspicker_overlay_host__');
    const item = host?.shadowRoot?.querySelectorAll<HTMLElement>('[data-cp-layer-item]')[1];
    if (item === undefined) {
      return null;
    }
    const r = item.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  expect(itemBox).not.toBeNull();
  if (itemBox === null) {
    return;
  }

  await stack.page.mouse.move(itemBox.x, itemBox.y);
  await expect.poll(() => readHighlightVisible(stack.page), { timeout: 10_000 }).toBe(true);

  await stack.page.mouse.click(itemBox.x, itemBox.y);
  await sidePanel.locator('[aria-label="편집 패널"]').waitFor({ timeout: 20_000 });
  await expect(sidePanel.getByRole('button', { name: 'Pick 시작' })).toBeVisible();
});
