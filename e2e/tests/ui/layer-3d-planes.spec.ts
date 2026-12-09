import type { BrowserContext, Page } from '@playwright/test';
import { test, expect, type Stack } from '../../fixtures/stack';
import {
  activateFixtureTab,
  DETACHED_3D_WINDOW_PATH,
  domClickButton,
  domClickSelector,
  open3DWindow,
  openSidePanel,
} from '../../support/ui';

// INT-20261209-165952 — SidePanel 은 3D 를 렌더하지 않는다. Pick·편집 패널까지만 기다리고
// 3D 렌더 검증은 [3D 뷰 열기]로 연 별도 창(popup)에서 수행한다.
const pickNestedLeaf = async (stack: Stack, sidePanel: Page): Promise<void> => {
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
const collectWindowErrors = (context: BrowserContext, extensionId: string): string[] => {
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

const pickAndOpen3DWindow = async (stack: Stack, sidePanel: Page): Promise<Page> => {
  await pickNestedLeaf(stack, sidePanel);
  const button = sidePanel.locator('[data-layer3d-window-button]');
  await expect(button).toHaveText('3D 뷰 열기');
  await expect(button).toHaveAttribute('data-window-open', 'false');
  const popup = await open3DWindow(stack, sidePanel);
  await popup.locator('[data-scene-root]').waitFor({ timeout: 20_000 });
  return popup;
};

// INT-20261206-005146 — AC-01, AC-06, AC-07, AC-08 (INT-20261209-165952 AC-10: 별도 창 대상):
// 실제 컴포넌트 복제 DOM 평면 렌더, sandbox="" + 엄격 CSP 격리, 스냅샷 생성 시간(≤200ms)·크기(≤2MB) 검증.
test('별도 3D 창이 sandbox="" iframe에 실제 컴포넌트 복제 평면을 격리 렌더하고 성능·크기 예산을 지킨다 (AC-01·AC-06·AC-07·AC-08·AC-10)', async ({
  stack,
}) => {
  const windowErrors = collectWindowErrors(stack.context, stack.extensionId);
  const sidePanel = await openSidePanel(stack);
  const captureStart = Date.now();
  const popup = await pickAndOpen3DWindow(stack, sidePanel);

  // AC-01 & AC-07: 단일 sandbox="" iframe[data-clone-stage] 및 엄격 CSP 검증
  const iframe = popup.locator('iframe[data-clone-stage]');
  await expect(iframe).toBeVisible({ timeout: 15_000 });
  expect(await iframe.getAttribute('sandbox')).toBe('');

  const srcdoc = (await iframe.getAttribute('srcdoc')) ?? '';
  expect(srcdoc.length).toBeGreaterThan(0);

  // AC-07: default-src 'none', font-src 'none', 단일 targetOrigin CSP, 비허용 태그/핸들러 0건
  const fixtureOrigin = new URL(stack.page.url()).origin;
  expect(srcdoc).toContain("default-src 'none'");
  expect(srcdoc).toContain("font-src 'none'");
  expect(srcdoc).toContain(`img-src ${fixtureOrigin} data:`);
  expect(srcdoc).not.toMatch(/<script\b/i);
  expect(srcdoc).not.toMatch(/\son[a-z]+\s*=/i);

  // AC-01 & AC-06: 실제 컴포넌트 복제 평면(data-plane-id)과 스타일 테이블·스테이지 존재
  expect(srcdoc).toContain('data-plane-id=');
  expect(srcdoc).toMatch(/\.s\d+\{[^}]+\}/);
  expect(srcdoc).toContain('data-srcdoc-stage=');
  expect(srcdoc).toContain('data-srcdoc-scene=');

  // AC-08: 직렬화된 srcdoc/번들 페이로드 크기 ≤ 2MB 및 캡처 시간 예산 검증
  const payloadBytes = Buffer.byteLength(srcdoc, 'utf8');
  expect(payloadBytes).toBeLessThanOrEqual(2 * 1024 * 1024);

  // 직접 스냅샷 수집 시간 계측(≤ 200ms) — 별도 창(확장 페이지)에서 직접 요청한다.
  const measured = await popup.evaluate(async (tabId) => {
    const start = performance.now();
    const res = (await chrome.tabs.sendMessage(
      tabId,
      {
        type: 'DIRECT_CAPTURE_3D_CLONE',
        payload: { mode: 'subtree-focus' },
      },
      { frameId: 0 },
    )) as
      | { kind: 'ok'; result: { cloneBundle?: { captureMs?: number; byteLength?: number } } }
      | { kind: 'use-port'; byteLength: number }
      | { kind: 'error'; reason: string }
      | undefined;
    return {
      elapsedMs: performance.now() - start,
      res,
    };
  }, stack.fixtureTabId);

  expect(captureStart).toBeGreaterThan(0);
  expect(measured.res).toBeDefined();
  expect(measured.res?.kind === 'ok' || measured.res?.kind === 'use-port').toBe(true);
  if (measured.res?.kind === 'ok') {
    const bundle = measured.res.result.cloneBundle;
    expect(bundle).toBeDefined();
    expect(bundle?.captureMs).toBeDefined();
    expect(bundle?.captureMs).toBeLessThanOrEqual(200);
    expect(bundle?.byteLength).toBeDefined();
    expect(bundle?.byteLength).toBeLessThanOrEqual(2 * 1024 * 1024);
  } else if (measured.res?.kind === 'use-port') {
    expect(measured.elapsedMs).toBeLessThanOrEqual(200);
    expect(measured.res.byteLength).toBeLessThanOrEqual(2 * 1024 * 1024);
  }

  expect(windowErrors).toEqual([]);
});

// INT-20261206-005146 — AC-02, AC-03, AC-05 (INT-20261209-165952 AC-10: 별도 창 대상):
// 카메라 회전·줌·팬 동기화, F/더블클릭/0/Front 단축키(입력 필드 포커스 시 비활성), snapshot-node 기반 3D 층 편집 전달,
// SidePanel 버튼 라벨 전환·재클릭 FOCUS(새 창 미생성)·창 닫힘 후 라벨 복귀.
test('별도 3D 창의 카메라 동기화·단축키·층 편집이 동작하고 SidePanel 버튼이 창 수명을 따른다 (AC-02·AC-03·AC-05·AC-10)', async ({
  stack,
}) => {
  const windowErrors = collectWindowErrors(stack.context, stack.extensionId);
  const sidePanel = await openSidePanel(stack);
  const popup = await pickAndOpen3DWindow(stack, sidePanel);

  // AC-10: 창이 열리면 SidePanel 버튼이 '창으로 이동'으로 바뀐다.
  const windowButton = sidePanel.locator('[data-layer3d-window-button]');
  await expect(windowButton).toHaveText('창으로 이동', { timeout: 15_000 });
  await expect(windowButton).toHaveAttribute('data-window-open', 'true');

  const readSceneTransform = (): Promise<string> =>
    popup.evaluate(() => {
      const root = document.querySelector<HTMLElement>('[data-scene-root]');
      return root?.style.transform ?? '';
    });

  const initialTransform = await readSceneTransform();
  expect(initialTransform.length).toBeGreaterThan(0);

  // AC-02: 카메라 표면 드래그 회전 + 휠 줌 → sceneTransform 갱신
  await popup.evaluate(() => {
    const surface = document.querySelector<HTMLElement>('[data-camera-surface]');
    if (surface === null) {
      return;
    }
    surface.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 10, clientY: 10, bubbles: true }),
    );
    surface.dispatchEvent(
      new PointerEvent('pointermove', { clientX: 50, clientY: 40, bubbles: true }),
    );
    surface.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 50, clientY: 40, bubbles: true }),
    );
    surface.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true }));
  });

  await expect.poll(() => readSceneTransform()).not.toBe(initialTransform);
  const rotatedTransform = await readSceneTransform();

  // AC-03: 입력 필드 포커스 중 '0' 단축키는 비활성(카메라 리셋되지 않음)
  const inputFocused = await popup.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('input[type="text"], textarea');
    if (input === null) {
      return false;
    }
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
    return true;
  });
  if (inputFocused) {
    expect(await readSceneTransform()).toBe(rotatedTransform);
  }

  // AC-03: Front 버튼 클릭 → top-down-2d 정면 프리셋 전환
  await domClickSelector(popup, '[data-camera-front]');
  await expect(popup.locator('[data-camera-preset="top-down-2d"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // AC-03: 비입력 상태에서 '0' 키 → 기본 Isometric 뷰 리셋
  await popup.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
  });
  await expect(popup.locator('[data-camera-preset="isometric-45"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // AC-05: 별도 창에서 3D 층 선택 → '이 층 편집' → SidePanel 에 snapshot-node 경로 편집 초안 추가
  const nodeButton = popup.locator('[data-scene-root] button[data-node-id]').first();
  await expect(nodeButton).toBeVisible();
  const targetNodeId = await nodeButton.getAttribute('data-node-id');
  expect(targetNodeId).toBeTruthy();

  await domClickSelector(popup, `[data-scene-root] button[data-node-id="${targetNodeId}"]`);
  await expect(popup.locator('[data-inspector-name]')).toBeVisible();

  const editBtn = popup.locator('[data-layer-inspector] button', { hasText: '이 층 편집' });
  await expect(editBtn).toBeEnabled();
  const draftCountBefore = await sidePanel.locator('[data-change-id]').count();
  await domClickButton(popup, '이 층 편집', '[data-layer-inspector]');
  await expect(popup.getByText('SidePanel에 편집 초안을 만들었습니다.')).toBeVisible({
    timeout: 15_000,
  });
  await expect
    .poll(() => sidePanel.locator('[data-change-id]').count(), { timeout: 15_000 })
    .toBeGreaterThan(draftCountBefore);

  // AC-10: 창이 열린 상태의 재클릭은 FOCUS 로 처리되어 새 창을 만들지 않는다.
  const prefix = `chrome-extension://${stack.extensionId}${DETACHED_3D_WINDOW_PATH}`;
  const countWindowPages = (): number =>
    stack.context.pages().filter((page) => page.url().startsWith(prefix)).length;
  expect(countWindowPages()).toBe(1);
  await domClickSelector(sidePanel, '[data-layer3d-window-button]');
  await popup.waitForTimeout(1_500);
  expect(countWindowPages()).toBe(1);
  await expect(windowButton).toHaveText('창으로 이동');

  // AC-10: 창을 닫으면 SidePanel 버튼 라벨이 '3D 뷰 열기'로 복귀한다.
  await popup.close();
  await expect(windowButton).toHaveText('3D 뷰 열기', { timeout: 15_000 });
  await expect(windowButton).toHaveAttribute('data-window-open', 'false');

  // AC-10: 별도 창 pageerror·console error 0건
  expect(windowErrors).toEqual([]);
});
