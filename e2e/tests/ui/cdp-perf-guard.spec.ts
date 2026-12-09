import type { Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  activateFixtureTab,
  domClickButton,
  domClickSelector,
  open3DWindow,
  openSidePanel,
} from '../../support/ui';
import { perfBudgets, readCdpPerf } from '../../support/perf-cdp';

// INT-20261206-145500 FR-7·D-04 — CDP Performance.getMetrics 2단계 성능 회귀 계측.
// 1단계(기본): 경고 모드 — 임계 초과 시 실측치 로그만 남기고 통과.
// 2단계: CSSPICKER_CDP_PERF_ENFORCE=1 일 때 heapDelta/layoutDelta 초과를 실패로 단언.

const MB = 1024 * 1024;
const TOGGLE_COUNT = 10;

// 기존 ui 스펙(layer-3d-planes.spec.ts)의 피킹/3D 토글 흐름을 공용 헬퍼 수정 없이 로컬 복제한다.
// INT-20261209-165952 — 3D 는 별도 창에서만 렌더하므로 [3D 뷰 열기]로 연 popup 페이지를 반환한다.
const pickNestedLeafAndWait3D = async (stack: Stack, sidePanel: Page): Promise<Page> => {
  const leaf = stack.page.getByTestId('nested-layer-6');
  await leaf.scrollIntoViewIfNeeded();
  const box = await leaf.boundingBox();
  expect(box).not.toBeNull();
  if (box === null) {
    throw new Error('nested-layer-6 has no bounding box');
  }

  await activateFixtureTab(stack);
  await domClickButton(sidePanel, 'Pick 시작');
  await expect(sidePanel.getByRole('button', { name: 'Pick 끄기' })).toBeVisible();
  await stack.page.locator('#__csspicker_overlay_host__').waitFor({ state: 'attached' });

  await stack.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await sidePanel.locator('[aria-label="편집 패널"]').waitFor({ timeout: 20_000 });
  const popup = await open3DWindow(stack, sidePanel);
  await popup.locator('[data-scene-root]').waitFor({ timeout: 20_000 });
  return popup;
};

test('3D 카메라 프리셋 10회 토글에서 CDP JSHeap/LayoutDuration 증가폭이 예산 이내다 (AC-7)', async ({
  stack,
  browserName,
}) => {
  test.setTimeout(180_000);
  test.skip(browserName !== 'chromium', 'CDP Performance.getMetrics 는 Chromium 전용입니다.');

  const sidePanel = await openSidePanel(stack);
  const popup = await pickNestedLeafAndWait3D(stack, sidePanel);

  const cdp = await popup.context().newCDPSession(popup);
  const budgets = perfBudgets();
  try {
    await cdp.send('Performance.enable');
    const before = await readCdpPerf(cdp);

    for (let index = 0; index < TOGGLE_COUNT; index += 1) {
      const preset = index % 2 === 0 ? 'top-down-2d' : 'isometric-45';
      await domClickSelector(popup, `[data-camera-preset="${preset}"]`);
      await expect(popup.locator(`[data-camera-preset="${preset}"]`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }

    const after = await readCdpPerf(cdp);
    const heapDelta = after.jsHeapUsedSize - before.jsHeapUsedSize;
    const layoutDelta = after.layoutDuration - before.layoutDuration;
    console.log(
      `[cdp-perf] heapDelta=${(heapDelta / MB).toFixed(2)}MB layoutDelta=${layoutDelta.toFixed(3)}s enforce=${budgets.enforce}`,
    );

    const overHeap = heapDelta > budgets.heapDelta;
    const overLayout = layoutDelta > budgets.layoutDelta;
    if (budgets.enforce) {
      expect(heapDelta).toBeLessThanOrEqual(budgets.heapDelta);
      expect(layoutDelta).toBeLessThanOrEqual(budgets.layoutDelta);
    } else if (overHeap || overLayout) {
      console.warn(
        `[cdp-perf][warn] 예산 초과 heapDelta=${(heapDelta / MB).toFixed(2)}MB/${(budgets.heapDelta / MB).toFixed(2)}MB layoutDelta=${layoutDelta.toFixed(3)}s/${budgets.layoutDelta.toFixed(3)}s`,
      );
    }
  } finally {
    await cdp.detach();
  }
});
