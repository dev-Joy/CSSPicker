import { test, expect } from '../../fixtures/stack';
import { collectDetachedWindowErrors, pickAndOpen3DWindow } from '../../support/layer-3d';
import {
  DETACHED_3D_WINDOW_PATH,
  domClickButton,
  domClickSelector,
  openSidePanel,
} from '../../support/ui';

// INT-20261209-165952 — SidePanel 은 3D 를 렌더하지 않는다. Pick·편집 패널까지만 기다리고
// 3D 렌더 검증은 [3D 뷰 열기]로 연 별도 창(popup)에서 수행한다(헬퍼: e2e/support/layer-3d.ts).

// INT-20261206-005146 — AC-01, AC-06, AC-07, AC-08 (INT-20261209-165952 AC-10: 별도 창 대상):
// 실제 컴포넌트 복제 DOM 평면 렌더, sandbox="" + 엄격 CSP 격리, 스냅샷 생성 시간(≤200ms)·크기(≤2MB) 검증.
test('별도 3D 창이 sandbox="" iframe에 실제 컴포넌트 복제 평면을 격리 렌더하고 성능·크기 예산을 지킨다 (AC-01·AC-06·AC-07·AC-08·AC-10)', async ({
  stack,
}) => {
  const windowErrors = collectDetachedWindowErrors(stack.context, stack.extensionId);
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

  // INT-20261209-165953 회귀: 첫 load 전 srcdoc 재설정으로 iframe 문서가 0×0 에 고정되면 복제 판이
  // 그려지지 않는다. iframe 문서 레이아웃 폭 > 0 이고 크기가 0 이 아닌 복제 평면이 1개 이상이어야 한다.
  // (하네스 viewport 에뮬레이션 때문에 innerWidth 대신 getBoundingClientRect 로 판정하며, 같은 이유로
  // 바깥 히트박스 대비 위치 오차는 E2E 에서 단언하지 않는다 — 실 창(viewport:null) 프로브로 확인.)
  const stageFrame = iframe.contentFrame();
  const readFrameLayout = () =>
    stageFrame.locator('html').evaluate((html) => {
      const nonZeroPlanes = [...html.querySelectorAll('[data-plane-id]')].filter((plane) => {
        const rect = plane.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      }).length;
      return { htmlWidth: html.getBoundingClientRect().width, nonZeroPlanes };
    });
  await expect
    .poll(
      async () => {
        const layout = await readFrameLayout();
        return layout.htmlWidth > 0 && layout.nonZeroPlanes >= 1;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  const frameLayout = await readFrameLayout();
  expect(frameLayout.htmlWidth).toBeGreaterThan(0);
  expect(frameLayout.nonZeroPlanes).toBeGreaterThanOrEqual(1);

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
  const windowErrors = collectDetachedWindowErrors(stack.context, stack.extensionId);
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

// INT-20261209-165953 — AC-02·AC-03·AC-05·AC-06:
// 스테이지가 별도 창 주 영역을 차지하고(스크롤 없음), 노드별 텍스처 판(clone/screenshot)을 depth 별로 쌓으며,
// 컨트롤·인스펙터를 접으면 스테이지가 창 너비를 채운다.
test('별도 3D 창 스테이지가 주 영역을 차지하고 텍스처 판을 depth별로 쌓는다 (INT-20261209-165953 AC-02·AC-03·AC-05·AC-06)', async ({
  stack,
}) => {
  const windowErrors = collectDetachedWindowErrors(stack.context, stack.extensionId);
  const sidePanel = await openSidePanel(stack);
  const popup = await pickAndOpen3DWindow(stack, sidePanel);

  // 기본 별도 창 크기 재현(영속 컨텍스트 기본 viewport 는 1280×900).
  // INT-20261210-003123 FR-09 — wide 밴드(≥1180)에서 트리·인스펙터가 동시에 열린 상태로 시작한다.
  await popup.setViewportSize({ width: 1280, height: 760 });
  await expect(popup.locator('[data-detached-empty]')).toHaveCount(0, { timeout: 20_000 });
  await expect(popup.locator('[data-layer3d-stage] [data-texture-source]').first()).toBeAttached({
    timeout: 15_000,
  });

  const measureLayout = () =>
    popup.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-layer3d-stage]');
      const bar = document.querySelector<HTMLElement>('[data-camera-panel]');
      const rect = stage?.getBoundingClientRect() ?? null;
      return {
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
        scrollHeight: document.documentElement.scrollHeight,
        barHeight: bar?.getBoundingClientRect().height ?? 0,
        stage:
          rect === null ? null : { width: rect.width, height: rect.height, bottom: rect.bottom },
      };
    });

  // AC-05: 스테이지가 창 높이의 60% 이상을 차지하고 하단 컨트롤 바 아래까지 채우며 문서 스크롤이 없다.
  await expect
    .poll(async () => {
      const layout = await measureLayout();
      return layout.stage === null ? 0 : layout.stage.height / layout.innerHeight;
    })
    .toBeGreaterThanOrEqual(0.6);
  const layout = await measureLayout();
  expect(layout.stage).not.toBeNull();
  if (layout.stage !== null) {
    // FR-04 — 스테이지 아래에 하단 컨트롤 바가 있어 남는 여백은 바 높이(+패딩)까지 허용한다.
    expect(layout.innerHeight - layout.stage.bottom).toBeLessThanOrEqual(layout.barHeight + 16);
  }
  expect(layout.scrollHeight).toBeLessThanOrEqual(layout.innerHeight + 1);

  // AC-02: 텍스처 판(clone/screenshot)이 1개 이상이거나, 없으면 원인 배지가 보인다.
  const textured = popup.locator(
    '[data-layer3d-stage] [data-texture-source="clone"], [data-layer3d-stage] [data-texture-source="screenshot"]',
  );
  const noticeBadge = popup.locator('[data-capture-error], [data-clone-fallback]');
  // 크롭·복제 판 확정은 비동기이므로 텍스처 판 또는 원인 배지가 나타날 때까지 대기한다.
  await expect
    .poll(async () => (await textured.count()) + (await noticeBadge.count()), { timeout: 15_000 })
    .toBeGreaterThan(0);
  const texturedCount = await textured.count();
  if (texturedCount > 0) {
    await expect(popup.locator('[data-scene-backdrop]')).not.toHaveAttribute(
      'data-backdrop-kind',
      'grid',
    );
  } else {
    await expect(noticeBadge.first()).toBeVisible();
  }

  // AC-03: depth 가 다른 clone 판은 서로 다른 translateZ 로 쌓인다.
  const cloneStack = await popup.evaluate(() => {
    const nodes = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-layer3d-stage] [data-texture-source="clone"]',
      ),
    ];
    return {
      depths: [...new Set(nodes.map((node) => node.getAttribute('data-node-depth')))].length,
      transforms: [...new Set(nodes.map((node) => node.style.transform))].length,
    };
  });
  if (cloneStack.depths >= 2) {
    expect(cloneStack.transforms).toBeGreaterThanOrEqual(2);
  }

  await test.info().attach('layer-3d-stage.png', {
    body: await popup.screenshot(),
    contentType: 'image/png',
  });

  // AC-06: 컨트롤·인스펙터·트리를 접으면 스테이지가 창 너비 90% 이상을 차지한다.
  // FR-09 — 트리 240px 가 남아 있으면 90% 에 도달하지 못하므로 트리도 함께 접는다.
  await domClickSelector(popup, '[data-toggle-controls]');
  await domClickSelector(popup, '[data-toggle-inspector]');
  await domClickSelector(popup, '[data-toggle-tree]');
  await expect(popup.locator('[data-camera-panel]')).toBeHidden();
  await expect(popup.locator('[data-inspector-dock]')).toBeHidden();
  await expect(popup.locator('[data-tree-panel]')).toHaveCount(0);
  await expect(popup.locator('[data-toggle-controls]')).toHaveAttribute('aria-expanded', 'false');
  await expect
    .poll(async () => {
      const collapsed = await measureLayout();
      return collapsed.stage === null ? 0 : collapsed.stage.width / collapsed.innerWidth;
    })
    .toBeGreaterThanOrEqual(0.9);
  // 접혀도 카메라 표면은 DOM 에 남는다(FR-08).
  await expect(popup.locator('[data-camera-surface]')).toBeAttached();

  // FR-08: 접힌 상태에서도 스테이지 위 드래그 회전·휠 줌이 sceneTransform 을 갱신한다.
  const readSceneTransform = (): Promise<string> =>
    popup.evaluate(
      () => document.querySelector<HTMLElement>('[data-scene-root]')?.style.transform ?? '',
    );
  const collapsedTransform = await readSceneTransform();
  expect(collapsedTransform.length).toBeGreaterThan(0);
  await popup.evaluate(() => {
    const gesture = document.querySelector<HTMLElement>('[data-stage-gesture]');
    if (gesture === null) {
      return;
    }
    const init = { button: 0, pointerId: 1, bubbles: true } as const;
    gesture.dispatchEvent(new PointerEvent('pointerdown', { ...init, clientX: 200, clientY: 200 }));
    gesture.dispatchEvent(new PointerEvent('pointermove', { ...init, clientX: 260, clientY: 240 }));
    gesture.dispatchEvent(new PointerEvent('pointerup', { ...init, clientX: 260, clientY: 240 }));
  });
  await expect.poll(() => readSceneTransform()).not.toBe(collapsedTransform);
  const draggedTransform = await readSceneTransform();
  await popup.evaluate(() => {
    document
      .querySelector<HTMLElement>('[data-stage-gesture]')
      ?.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true }));
  });
  await expect.poll(() => readSceneTransform()).not.toBe(draggedTransform);

  expect(windowErrors).toEqual([]);
});
