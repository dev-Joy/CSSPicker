import { test, expect } from '../../fixtures/stack';
import { waitForSnapshot } from '../../support/extension';
import {
  domClickSelector,
  open3DWindow,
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

  // AC-05 3D — INT-20261209-165952: 3D 는 SidePanel [3D 뷰 열기]로 연 별도 창에서만 렌더한다.
  // 1) 별도 창이 첫 subtree 캡처를 적용했는지는 창의 스테이지 DOM 으로 확인한다.
  const popup = await open3DWindow(stack, sidePanel);
  await popup.locator('[data-layer3d-stage]').waitFor({ timeout: 20_000 });

  // 2) 노드 단위 계약(isLibrary·isLibrarySource)은 SW 중계 경로로 1회 명시 요청해 검증한다
  //    (symlink.spec.ts:38-47 과 동일한 저장소 관행).
  await stack.sw.evaluate(
    async ({ tabId }) => {
      await chrome.tabs.sendMessage(
        tabId,
        { type: 'CAPTURE_3D_SNAPSHOT', payload: { mode: 'subtree-focus' } },
        { frameId: 0 },
      );
    },
    { tabId: stack.fixtureTabId },
  );

  // AC-05 3D — Pick 후 자동 subtree 캡처의 실제 스냅샷과 인스펙터.
  const snapshot = await waitForSnapshot(
    stack.sw,
    (candidate) =>
      candidate.tabId === stack.fixtureTabId &&
      candidate.nodes.some((node) => node.componentName === 'UpgradeButton'),
  );
  expect(snapshot.nodes.length).toBeGreaterThan(0);
  const pickedNode = snapshot.nodes.find((node) => node.componentName === 'UpgradeButton');
  expect(pickedNode).toBeDefined();
  expect(pickedNode?.isLibrary).toBe(false);
  expect(['heuristic', 'realpath-verified']).toContain(pickedNode?.isLibrarySource);
  await popup.locator('[data-layer-inspector]').waitFor({ state: 'attached' });
  // 별도 창은 자체 캡처 스냅샷을 렌더하므로 SW 경유 스냅샷과 같은 노드가 나타날 때까지 기다린다.
  const pickedNodeSelector = `[data-layer3d-stage] [data-node-id="${pickedNode?.nodeId}"]`;
  await popup.locator(pickedNodeSelector).waitFor({ state: 'attached', timeout: 20_000 });
  await domClickSelector(popup, pickedNodeSelector);
  await expect(popup.locator('[data-inspector-kind="user"]')).toHaveText('사용자');
  await popup.close();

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
