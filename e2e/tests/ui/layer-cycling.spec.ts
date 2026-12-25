import type { Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  activateFixtureTab,
  domClickButton,
  domClickSelector,
  openSidePanel,
  pickFromSidePanel,
} from '../../support/ui';

const startPickMode = async (stack: Stack, sidePanel: Page): Promise<void> => {
  await activateFixtureTab(stack);
  await domClickButton(sidePanel, '요소 선택 시작');
  await expect(sidePanel.getByRole('button', { name: '요소 선택 끄기' })).toBeVisible();
  // script embed content 기능이 Overlay host 를 생성할 때까지 대기한다.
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

/** 선택 박스의 화면 위치와 라벨. 숨겨져 있으면 null. */
const readSelected = (
  page: Page,
): Promise<{ x: number; y: number; width: number; height: number; label: string } | null> =>
  page.evaluate(() => {
    const shadow = document.getElementById('__csspicker_overlay_host__')?.shadowRoot;
    const box = shadow?.querySelector<HTMLElement>('[data-cp-highlight="selected"]');
    const label = shadow?.querySelector<HTMLElement>('[data-cp-highlight-label="selected"]');
    if (box?.style.display !== 'block') {
      return null;
    }
    const { x, y, width, height } = box.getBoundingClientRect();
    return { x, y, width, height, label: label?.textContent ?? '' };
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

  // 클릭 확정 → 편집 패널 오픈.
  await stack.page.mouse.click(cx, cy);
  await sidePanel.locator('[aria-label="편집 패널"]').waitFor({ timeout: 20_000 });
  await expect(sidePanel.getByRole('button', { name: '요소 선택 시작' })).toBeVisible();

  // AC-4: Breadcrumb 항목 클릭 시 선택 박스 라벨이 요소 표기에서 컴포넌트 이름으로 바뀐다.
  await expect.poll(() => readSelected(stack.page)).toMatchObject({ label: `선택됨 · ${ancestorLabel}` });
  const breadcrumbSelector = 'nav[aria-label*="컴포넌트"] button, [data-breadcrumb] button';
  const layerName = (await sidePanel.locator(breadcrumbSelector).first().innerText()).trim();
  await domClickSelector(sidePanel, breadcrumbSelector);
  await expect
    .poll(async () => (await readSelected(stack.page))?.label, { timeout: 10_000 })
    .toBe(`선택됨 · ${layerName}`);
});

test('확정 후 선택 박스가 남아 스크롤을 따라간다 (INT-20261224-125447 AC-3)', async ({ stack }) => {
  const sidePanel = await openSidePanel(stack);
  const { page } = stack;
  // 뷰포트 크기와 무관하게 스크롤할 여지를 만든다.
  await page.evaluate(() => {
    document.body.style.paddingBottom = '2000px';
  });
  const leaf = page.getByTestId('nested-layer-6');
  await pickFromSidePanel(stack, sidePanel, leaf);

  expect(await readHighlightVisible(page)).toBe(false);
  const expectAligned = async (): Promise<void> => {
    await expect
      .poll(async () => {
        const selected = await readSelected(page);
        const box = await leaf.boundingBox();
        if (selected === null || box === null) {
          return Number.POSITIVE_INFINITY;
        }
        return Math.max(
          Math.abs(selected.x - box.x),
          Math.abs(selected.y - box.y),
          Math.abs(selected.width - box.width),
          Math.abs(selected.height - box.height),
        );
      })
      .toBeLessThanOrEqual(1);
  };
  await expectAligned();

  const before = await leaf.boundingBox();
  await page.evaluate(() => window.scrollBy(0, 120));
  await expect.poll(async () => (await leaf.boundingBox())?.y).not.toBe(before?.y);
  await expectAligned();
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
  await expect(sidePanel.getByRole('button', { name: '요소 선택 시작' })).toBeVisible();
});
