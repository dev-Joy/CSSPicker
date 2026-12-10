import { expect, type BrowserContext, type Page } from '@playwright/test';
import type { Stack } from '../fixtures/stack';
import { activateFixtureTab, DETACHED_3D_WINDOW_PATH, domClickButton, open3DWindow } from './ui';

// INT-20261209-165953 — 별도 3D 창 E2E 공통 헬퍼(layer-3d-planes·layer-3d-capture-focus 공용).
// INT-20261209-165952 — SidePanel 은 3D 를 렌더하지 않는다. Pick·편집 패널까지만 기다리고
// 3D 렌더 검증은 [3D 뷰 열기]로 연 별도 창(popup)에서 수행한다.
export const pickNestedLeaf = async (stack: Stack, sidePanel: Page): Promise<void> => {
  const leaf = stack.page.getByTestId('nested-layer-6');
  await leaf.scrollIntoViewIfNeeded();
  const box = await leaf.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) {
    return;
  }

  await activateFixtureTab(stack);
  await domClickButton(sidePanel, 'Pick 시작');
  await expect(sidePanel.getByRole('button', { name: 'Pick 끄기' })).toBeVisible();
  await stack.page.locator('#__csspicker_overlay_host__').waitFor({ state: 'attached' });

  await stack.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sidePanel.locator('[aria-label="편집 패널"]').waitFor({ timeout: 20_000 });
};

/** 별도 창 페이지의 pageerror·console error 를 창 생성 시점부터 수집한다. */
export const collectDetachedWindowErrors = (
  context: BrowserContext,
  extensionId: string,
): string[] => {
  const errors: string[] = [];
  const prefix = `chrome-extension://${extensionId}${DETACHED_3D_WINDOW_PATH}`;
  context.on('page', (page) => {
    const isWindowPage = (): boolean => page.url().startsWith(prefix);
    page.on('pageerror', (error) => {
      if (isWindowPage()) {
        errors.push(`pageerror: ${error.message}`);
      }
    });
    page.on('console', (message) => {
      if (message.type() === 'error' && isWindowPage()) {
        errors.push(`console.error: ${message.text()}`);
      }
    });
  });
  return errors;
};

export const pickAndOpen3DWindow = async (stack: Stack, sidePanel: Page): Promise<Page> => {
  await pickNestedLeaf(stack, sidePanel);
  const button = sidePanel.locator('[data-layer3d-window-button]');
  await expect(button).toHaveText('3D 뷰 열기');
  await expect(button).toHaveAttribute('data-window-open', 'false');
  const popup = await open3DWindow(stack, sidePanel);
  await popup.locator('[data-scene-root]').waitFor({ timeout: 20_000 });
  return popup;
};
