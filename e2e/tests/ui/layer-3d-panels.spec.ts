import { test, expect } from '../../fixtures/stack';
import { collectDetachedWindowErrors, pickAndOpen3DWindow } from '../../support/layer-3d';
import { domClickSelector, openSidePanel } from '../../support/ui';

// INT-20261210-003123 — AC-05·AC-06·AC-08·AC-09:
// 좌측 컴포넌트 트리(검색·선택)와 우측 인스펙터/props 패널이 단일 선택으로 동기화되고,
// 헤더 [트리] 토글·최소 창(480×360)에서도 스테이지가 붕괴하지 않는지 별도 3D 창에서 확인한다.

test('트리 검색·선택이 인스펙터와 props 패널을 같은 노드로 동기화한다 (AC-05·AC-06·AC-08)', async ({
  stack,
}) => {
  const windowErrors = collectDetachedWindowErrors(stack.context, stack.extensionId);
  const sidePanel = await openSidePanel(stack);
  const popup = await pickAndOpen3DWindow(stack, sidePanel);

  // FR-09 — wide 밴드(≥1180)에서 트리·인스펙터가 동시에 열린다.
  await popup.setViewportSize({ width: 1280, height: 760 });
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();
  await expect(popup.locator('[data-inspector-dock]')).toBeVisible();

  const rows = popup.locator('[data-tree-node]');
  await expect(rows.first()).toBeVisible({ timeout: 15_000 });
  const total = await rows.count();
  expect(total).toBeGreaterThan(0);

  const names = (await rows.locator('[data-tree-name]').allTextContents()).map((name) =>
    name.trim(),
  );
  expect(names[0]?.length ?? 0).toBeGreaterThan(0);

  // AC-05 — 검색어 입력 시 노드 목록이 실제로 줄어든다(항상 참인 rows <= total 단언 금지).
  const matchCountOf = (term: string): number =>
    names.filter((name) => name.toLowerCase().includes(term.toLowerCase())).length;
  const needle = names
    .filter((name) => name.length > 0 && matchCountOf(name) < names.length)
    .sort((a, b) => matchCountOf(a) - matchCountOf(b))[0];
  expect(needle, '검색으로 좁힐 수 있는 컴포넌트명이 있어야 한다').toBeTruthy();
  await popup.locator('[data-tree-search]').fill(needle as string);
  await expect.poll(async () => rows.count(), { timeout: 10_000 }).toBeLessThan(total);
  await expect(rows.first()).toBeVisible();

  // AC-05·AC-08 — 노드 클릭 1회로 3D 층·인스펙터가 같은 노드를 표시한다.
  const filteredFirstName =
    (await rows.first().locator('[data-tree-name]').textContent())?.trim() ?? '';
  expect(filteredFirstName.length).toBeGreaterThan(0);
  const selectedId = await rows.first().getAttribute('data-tree-node');
  expect(selectedId).toBeTruthy();
  await rows.first().click();

  await expect(popup.locator('[data-inspector-name]')).toHaveText(filteredFirstName);
  await expect(popup.locator(`[data-tree-node="${selectedId}"]`)).toHaveAttribute(
    'data-tree-selected',
    'true',
  );
  await expect(
    popup.locator(`[data-scene-root] button[data-node-id="${selectedId}"]`),
  ).toHaveAttribute('aria-pressed', 'true');

  // AC-06 — props 가 실제로 수집되는 노드를 골라 [data-props-row] 1개 이상을 요구한다.
  // (수집 실패 폴백 문구만으로 통과하지 않도록, 후보 노드를 순서대로 선택해 성공 1건을 필수화한다.)
  // 검색을 비워 후보를 넓힌다 — 검색 결과가 1건이면 후보가 그 노드로 고정된다.
  await popup.locator('[data-tree-search]').fill('');
  await expect.poll(async () => rows.count(), { timeout: 10_000 }).toBeGreaterThan(1);
  await expect(popup.locator('[data-node-props]')).toBeVisible();
  const propsRowCount = async (): Promise<number> => popup.locator('[data-props-row]').count();
  const candidateCount = Math.min(await rows.count(), 8);
  let propsFound = false;
  for (let index = 0; index < candidateCount && !propsFound; index += 1) {
    if (index > 0) {
      await rows.nth(index).click();
      await expect(popup.locator('[data-inspector-name]')).not.toHaveText('');
    }
    try {
      await expect.poll(propsRowCount, { timeout: 2_500 }).toBeGreaterThan(0);
      propsFound = true;
    } catch {
      propsFound = false;
    }
  }
  expect(propsFound, '[data-props-row] 를 1개 이상 수집한 노드가 있어야 한다').toBe(true);

  expect(windowErrors).toEqual([]);
});

test('헤더 [트리] 토글과 1000·800·480px 밴드에서 스테이지가 붕괴하지 않는다 (FR-05·FR-09·AC-09)', async ({
  stack,
}) => {
  const windowErrors = collectDetachedWindowErrors(stack.context, stack.extensionId);
  const sidePanel = await openSidePanel(stack);
  const popup = await pickAndOpen3DWindow(stack, sidePanel);

  await popup.setViewportSize({ width: 1280, height: 760 });
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();

  // (c) [트리] 토글 표시/숨김
  await domClickSelector(popup, '[data-toggle-tree]');
  await expect(popup.locator('[data-tree-panel]')).toHaveCount(0);
  await expect(popup.locator('[data-toggle-tree]')).toHaveAttribute('aria-pressed', 'false');

  await domClickSelector(popup, '[data-toggle-tree]');
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();
  await expect(popup.locator('[data-toggle-tree]')).toHaveAttribute('aria-pressed', 'true');

  const stageMinSide = () =>
    popup.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-layer3d-stage]');
      if (stage === null) {
        return 0;
      }
      const rect = stage.getBoundingClientRect();
      return Math.min(rect.width, rect.height);
    });

  // (c-2) 창 폭 1000px — medium: 인스펙터만 접히고 [인스펙터] 토글로 다시 열린다.
  await popup.setViewportSize({ width: 1000, height: 760 });
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();
  await expect(popup.locator('[data-inspector-dock]')).toBeHidden();
  await expect(popup.locator('[data-toggle-inspector]')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(stageMinSide, { timeout: 10_000 }).toBeGreaterThan(0);
  await domClickSelector(popup, '[data-toggle-inspector]');
  await expect(popup.locator('[data-inspector-dock]')).toBeVisible();
  await expect(popup.locator('[data-toggle-inspector]')).toHaveAttribute('aria-pressed', 'true');

  // (c-3) 창 폭 800px — narrow: 트리는 열린 채 두고 인스펙터만 접힌다.
  await popup.setViewportSize({ width: 800, height: 760 });
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();
  await expect(popup.locator('[data-inspector-dock]')).toBeHidden();
  await expect(popup.locator('[data-toggle-inspector]')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(stageMinSide, { timeout: 10_000 }).toBeGreaterThan(0);

  // (d) 최소 창 480×360 — tiny 밴드에서 스테이지 폭·높이가 0보다 크다.
  await popup.setViewportSize({ width: 480, height: 360 });
  await expect.poll(stageMinSide, { timeout: 10_000 }).toBeGreaterThan(0);

  // AC-04 — 스테이지가 하단 컨트롤 바와 겹치지 않고(허용 오차 1px) 스테이지 높이는 0보다 크다.
  const measureLayout = () =>
    popup.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-layer3d-stage]');
      const bar = document.querySelector<HTMLElement>('[data-camera-panel]');
      if (stage === null || bar === null) {
        return null;
      }
      const stageRect = stage.getBoundingClientRect();
      const barRect = bar.getBoundingClientRect();
      return {
        stageBottom: Math.round(stageRect.bottom * 100) / 100,
        stageHeight: Math.round(stageRect.height * 100) / 100,
        barTop: Math.round(barRect.top * 100) / 100,
        position: getComputedStyle(bar).position,
      };
    });

  await expect
    .poll(
      async () => {
        const rects = await measureLayout();
        return rects === null ? Number.POSITIVE_INFINITY : rects.stageBottom - rects.barTop;
      },
      { timeout: 10_000 },
    )
    .toBeLessThanOrEqual(1);

  const layout = await measureLayout();
  const rectDetail = `stage.bottom=${layout?.stageBottom} cameraPanel.top=${layout?.barTop}`;
  expect(layout, rectDetail).not.toBeNull();
  expect(layout?.stageHeight ?? 0, rectDetail).toBeGreaterThan(0);
  expect(layout?.stageBottom ?? 0, rectDetail).toBeLessThanOrEqual((layout?.barTop ?? 0) + 1);
  // 바는 스테이지 위 오버레이가 아니라 아래 정적 형제다.
  expect(layout?.position, rectDetail).not.toBe('absolute');

  // 작은 창에서도 헤더 [트리] 토글로 오버레이 드로어를 열 수 있다.
  await expect(popup.locator('[data-tree-panel]')).toHaveCount(0);
  await domClickSelector(popup, '[data-toggle-tree]');
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();
  await expect(popup.locator('[data-drawer-close="tree"]')).toBeVisible();

  expect(windowErrors).toEqual([]);
});

test('창 폭 1180·719px 경계에서 밴드가 명세대로 전환된다 (FR-09·AC-09)', async ({ stack }) => {
  const windowErrors = collectDetachedWindowErrors(stack.context, stack.extensionId);
  const sidePanel = await openSidePanel(stack);
  const popup = await pickAndOpen3DWindow(stack, sidePanel);

  const stageMinSide = () =>
    popup.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-layer3d-stage]');
      if (stage === null) {
        return 0;
      }
      const rect = stage.getBoundingClientRect();
      return Math.min(rect.width, rect.height);
    });

  // 1180px — wide 경계: 트리·인스펙터가 동시에 열린다.
  await popup.setViewportSize({ width: 1180, height: 760 });
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();
  await expect(popup.locator('[data-inspector-dock]')).toBeVisible();
  await expect(popup.locator('[data-toggle-tree]')).toHaveAttribute('aria-pressed', 'true');
  await expect(popup.locator('[data-toggle-inspector]')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(stageMinSide, { timeout: 10_000 }).toBeGreaterThan(0);

  // 719px — tiny 경계: 둘 다 접히고 헤더 토글로 드로어를 연다.
  await popup.setViewportSize({ width: 719, height: 760 });
  await expect(popup.locator('[data-tree-panel]')).toHaveCount(0);
  await expect(popup.locator('[data-inspector-dock]')).toBeHidden();
  await expect.poll(stageMinSide, { timeout: 10_000 }).toBeGreaterThan(0);

  await domClickSelector(popup, '[data-toggle-tree]');
  await expect(popup.locator('[data-tree-panel]')).toBeVisible();
  await expect(popup.locator('[data-drawer-close="tree"]')).toBeVisible();
  await domClickSelector(popup, '[data-drawer-close="tree"]');
  await expect(popup.locator('[data-tree-panel]')).toHaveCount(0);

  await domClickSelector(popup, '[data-toggle-inspector]');
  await expect(popup.locator('[data-inspector-dock]')).toBeVisible();
  await expect(popup.locator('[data-drawer-close="inspector"]')).toBeVisible();

  expect(windowErrors).toEqual([]);
});
