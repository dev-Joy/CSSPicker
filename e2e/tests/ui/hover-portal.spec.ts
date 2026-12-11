import { test, expect } from '../../fixtures/stack';
import {
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  setSelectValue,
} from '../../support/ui';

// ③ FR-08 FR-09 — stylesheet-clone hover 고정(Tailwind @layer 포함)과 shadcn Popover Portal.
test('hover 고정 clone 과 Popover Portal 이 적용되고 프리뷰가 Portal 안에 들어가지 않는다', async ({
  stack,
}) => {
  const sidePanel = await openSidePanel(stack);
  await pickFromSidePanel(
    stack,
    sidePanel,
    stack.page.getByRole('button', { name: '구독하기' }),
  );

  await openAdvancedOptions(sidePanel);
  await setSelectValue(sidePanel, 'select[aria-label="상태(pseudoState)"]', 'hover');
  await stack.page.mouse.move(5, 5);
  const backgroundBefore = await stack.page.evaluate(() => {
    const button = Array.from(document.querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === '구독하기',
    );
    return button === undefined ? '' : getComputedStyle(button).backgroundColor;
  });
  await openAdvancedOptions(sidePanel);
  await sidePanel.locator('button[aria-label="hover 고정 토글"]').waitFor();
  await sidePanel.evaluate(() => {
    const button = document.querySelector('button[aria-label="hover 고정 토글"]');
    if (button instanceof HTMLButtonElement) {
      button.click();
    }
  });

  await stack.page.locator('[data-cp-force-hover="true"]').waitFor({ timeout: 10_000 });
  await expect
    .poll(
      () =>
        stack.page.evaluate(
          () => document.querySelector('#__csspicker_preview__')?.textContent ?? '',
        ),
      { timeout: 10_000 },
    )
    .toContain('[data-cp-force-hover="true"]');
  await expect
    .poll(
      () =>
        stack.page.evaluate(
          () => document.querySelector('#__csspicker_preview__')?.textContent ?? '',
        ),
      { timeout: 10_000 },
    )
    .toContain('@layer utilities');
  await expect
    .poll(
      () =>
        stack.page.evaluate(() => {
          const button = Array.from(document.querySelectorAll('button')).find(
            (candidate) => candidate.textContent?.trim() === '구독하기',
          );
          return button === undefined ? '' : getComputedStyle(button).backgroundColor;
        }),
      { timeout: 10_000 },
    )
    .not.toBe(backgroundBefore);

  await stack.page.getByRole('button', { name: '플랜 비교' }).click();
  const dialog = stack.page.getByRole('dialog', { name: '플랜 비교' });
  await dialog.waitFor({ state: 'visible' });
  await expect(dialog).toContainText('무료 플랜');

  const portalCheck = await stack.page.evaluate(() => {
    const dialogElement = document.querySelector('[role="dialog"]');
    const preview = document.querySelector('#__csspicker_preview__');
    const overlay = document.querySelector('#__csspicker_overlay_host__');
    return {
      dialogOnBody: dialogElement?.parentElement === document.body,
      previewInsideDialog:
        dialogElement !== null && preview !== null && dialogElement.contains(preview),
      overlayInsideDialog:
        dialogElement !== null && overlay !== null && dialogElement.contains(overlay),
    };
  });
  expect(portalCheck.dialogOnBody).toBe(true);
  expect(portalCheck.previewInsideDialog).toBe(false);
  expect(portalCheck.overlayInsideDialog).toBe(false);
});
