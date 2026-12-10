import { test, expect } from '../../fixtures/stack';
import { collectDetachedWindowErrors, pickAndOpen3DWindow } from '../../support/layer-3d';
import { openSidePanel } from '../../support/ui';

// INT-20261209-165953 AC-01 (FR-01) — 별도 3D 창이 포커스된 상태에서
// (a) 복제 번들 상태(fallbackReason·번들 부재·평면 수) (b) captureVisibleTab 실제 결과(오류 원문)를 수집해
// 격자 배경의 원인을 확정한다. 진단 결과는 테스트 산출물(annotation·attachment·stdout)에만 남기고
// 제품 storage·로그에는 쓰지 않는다.

type CloneDiagnosis = {
  readonly kind: 'ok' | 'use-port' | 'error' | 'none';
  readonly cloneStatus: string;
  readonly planesTotal: number;
  readonly planesWithRoot: number;
  readonly skippedReasonCounts: Record<string, number>;
  readonly baseScreenshotError: string | null;
  readonly baseScreenshotErrorDetail: string | null;
  readonly hasScreenshot: boolean;
};

type CaptureDiagnosis =
  | { readonly kind: 'ok'; readonly tabActive: boolean | null; readonly dataUrlLength: number }
  | {
      readonly kind: 'error';
      readonly tabActive: boolean | null;
      readonly message: string;
      readonly classified?: 'permission-expired' | 'other';
    };

const CAPTURE_CLASSIFIED: readonly (string | undefined)[] = ['permission-expired', 'other'];
/** `CaptureErrorKind`(packages/extension/lib/layer-3d/capture-sequence.ts) 정의 집합. */
const CAPTURE_ERROR_KINDS: readonly string[] = [
  'capture-failed',
  'quota',
  'unsupported',
  'target-tab-not-active',
  'permission-expired',
];

test('별도 3D 창 포커스 상태에서 복제 번들·captureVisibleTab 결과를 진단한다 (INT-20261209-165953 AC-01)', async ({
  stack,
}) => {
  const errors = collectDetachedWindowErrors(stack.context, stack.extensionId);
  const sidePanel = await openSidePanel(stack);
  const popup = await pickAndOpen3DWindow(stack, sidePanel);

  // 첫 스냅샷 적용 대기.
  await expect(popup.locator('[data-detached-empty]')).toHaveCount(0, { timeout: 20_000 });

  // 별도 창 포커스 고정 + 기록(windows API 조회는 권한 불필요).
  const focus = await stack.sw.evaluate(async () => {
    const [win] = await chrome.windows.getAll({ windowTypes: ['popup'] });
    if (win?.id !== undefined) {
      await chrome.windows.update(win.id, { focused: true });
    }
    const last = await chrome.windows.getLastFocused();
    return { popupWindowId: win?.id ?? null, lastFocusedType: last.type ?? null };
  });

  // (a) 복제 진단 — 큰 payload 를 넘기지 않도록 브라우저 안에서 요약만 반환한다.
  const clone: CloneDiagnosis = await popup.evaluate(async (tabId) => {
    type Plane = { readonly root?: unknown; readonly skippedReason?: string };
    type Bundle = { readonly fallbackReason?: string; readonly planes?: readonly Plane[] };
    const res = (await chrome.tabs.sendMessage(
      tabId,
      { type: 'DIRECT_CAPTURE_3D_CLONE', payload: { mode: 'subtree-focus' } },
      { frameId: 0 },
    )) as
      | {
          kind: 'ok';
          result: {
            cloneBundle?: Bundle;
            snapshot?: { baseScreenshotDataUrl?: string };
            baseScreenshotError?: string;
            baseScreenshotErrorDetail?: string;
          };
        }
      | { kind: 'use-port'; byteLength: number }
      | { kind: 'error'; reason: string }
      | undefined;
    const empty = {
      planesTotal: 0,
      planesWithRoot: 0,
      skippedReasonCounts: {},
      baseScreenshotError: null,
      baseScreenshotErrorDetail: null,
      hasScreenshot: false,
    };
    if (res === undefined) {
      return { kind: 'none' as const, cloneStatus: 'no-response', ...empty };
    }
    if (res.kind === 'use-port') {
      return { kind: 'use-port' as const, cloneStatus: 'use-port', ...empty };
    }
    if (res.kind === 'error') {
      return { kind: 'error' as const, cloneStatus: `error:${res.reason}`, ...empty };
    }
    const bundle = res.result.cloneBundle;
    const planes = bundle?.planes ?? [];
    const planesWithRoot = planes.filter((plane) => plane.root !== undefined).length;
    const skippedReasonCounts: Record<string, number> = {};
    for (const plane of planes) {
      if (plane.skippedReason !== undefined) {
        skippedReasonCounts[plane.skippedReason] =
          (skippedReasonCounts[plane.skippedReason] ?? 0) + 1;
      }
    }
    const cloneStatus =
      bundle === undefined
        ? 'clone-absent'
        : bundle.fallbackReason !== undefined
          ? bundle.fallbackReason
          : planesWithRoot > 0
            ? 'usable'
            : 'clone-empty';
    return {
      kind: 'ok' as const,
      cloneStatus,
      planesTotal: planes.length,
      planesWithRoot,
      skippedReasonCounts,
      baseScreenshotError: res.result.baseScreenshotError ?? null,
      baseScreenshotErrorDetail: res.result.baseScreenshotErrorDetail ?? null,
      hasScreenshot: (res.result.snapshot?.baseScreenshotDataUrl?.length ?? 0) > 0,
    };
  }, stack.fixtureTabId);

  // (b) captureVisibleTab 원 결과 — background.ts 와 동일한 호출을 SW 에서 재현한다.
  const rawCapture = await stack.sw.evaluate(async (tabId) => {
    const tab = await chrome.tabs.get(tabId);
    try {
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      return { kind: 'ok' as const, tabActive: tab.active ?? null, dataUrlLength: dataUrl.length };
    } catch (error) {
      return {
        kind: 'error' as const,
        tabActive: tab.active ?? null,
        message: error instanceof Error ? error.message : String(error),
      };
    }
  }, stack.fixtureTabId);
  const capture: CaptureDiagnosis =
    rawCapture.kind === 'error'
      ? {
          ...rawCapture,
          classified: /activeTab|<all_urls>|permission/i.test(rawCapture.message)
            ? 'permission-expired'
            : 'other',
        }
      : rawCapture;

  // DOM 관측.
  const dom = await popup.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('[data-layer3d-stage]');
    const stageRect = stage?.getBoundingClientRect() ?? null;
    const hitboxModes: Record<string, number> = {};
    for (const element of document.querySelectorAll('[data-hitbox-mode]')) {
      const mode = element.getAttribute('data-hitbox-mode') ?? '';
      hitboxModes[mode] = (hitboxModes[mode] ?? 0) + 1;
    }
    const textureSourceCounts: Record<string, number> = {};
    for (const element of document.querySelectorAll('[data-texture-source]')) {
      const source = element.getAttribute('data-texture-source') ?? '';
      textureSourceCounts[source] = (textureSourceCounts[source] ?? 0) + 1;
    }
    const hitboxes = [...document.querySelectorAll('[data-layer3d-stage] [data-node-id]')];
    const inStage =
      stageRect === null
        ? 0
        : hitboxes.filter((element) => {
            const rect = element.getBoundingClientRect();
            return (
              rect.right > stageRect.left &&
              rect.left < stageRect.right &&
              rect.bottom > stageRect.top &&
              rect.top < stageRect.bottom
            );
          }).length;
    const badge = document.querySelector('[data-capture-error]');
    return {
      backdropKind:
        document.querySelector('[data-backdrop-kind]')?.getAttribute('data-backdrop-kind') ?? null,
      cloneIframeCount: document.querySelectorAll('iframe[data-clone-stage]').length,
      hitboxModes,
      captureErrorAttr: badge?.getAttribute('data-capture-error') ?? null,
      captureErrorDetailAttr: badge?.getAttribute('data-capture-error-detail') ?? null,
      stageHeightRatio: stageRect === null ? 0 : stageRect.height / window.innerHeight,
      hitboxInStageRatio: hitboxes.length === 0 ? 0 : inStage / hitboxes.length,
      textureSourceCounts,
    };
  });

  const diag = { focus, clone, capture, dom };
  const serialized = JSON.stringify(diag);
  test.info().annotations.push({ type: 'capture-diagnosis', description: serialized });
  console.log('[capture-diagnosis]', serialized);
  await test.info().attach('capture-diagnosis.json', {
    body: JSON.stringify(diag, null, 2),
    contentType: 'application/json',
  });
  await test.info().attach('popup.png', {
    body: await popup.screenshot(),
    contentType: 'image/png',
  });

  // AC-01 단언.
  expect(['ok', 'use-port']).toContain(clone.kind);
  if (capture.kind === 'ok') {
    // 성공이면 실제 이미지 data URL 이 회신된다.
    expect(capture.dataUrlLength).toBeGreaterThan('data:image/png;base64,'.length);
  } else {
    expect(capture.message.trim().length).toBeGreaterThan(0);
    expect(CAPTURE_CLASSIFIED).toContain(capture.classified);
  }
  // 제품 경로: 캡처 오류 코드는 정의된 집합이고, 원 오류 요약(detail)은 1~160자로 전달된다.
  if (clone.kind === 'ok' && clone.baseScreenshotError !== null) {
    expect(CAPTURE_ERROR_KINDS).toContain(clone.baseScreenshotError);
    expect(clone.hasScreenshot).toBe(false);
  }
  for (const detail of [clone.baseScreenshotErrorDetail, dom.captureErrorDetailAttr]) {
    if (detail !== null) {
      expect(detail.trim().length).toBeGreaterThan(0);
      expect(detail.length).toBeLessThanOrEqual(160);
    }
  }
  if (dom.captureErrorAttr !== null) {
    expect(CAPTURE_ERROR_KINDS).toContain(dom.captureErrorAttr);
  }
  if (clone.cloneStatus === 'usable') {
    expect(dom.cloneIframeCount).toBe(1);
    expect(dom.captureErrorAttr).toBeNull();
  } else if (clone.kind === 'ok') {
    expect(dom.backdropKind === 'screenshot' || dom.captureErrorAttr !== null).toBe(true);
  }
  expect(errors).toEqual([]);
});
