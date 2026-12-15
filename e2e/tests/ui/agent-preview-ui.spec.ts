import type { Page } from '@playwright/test';
import {
  GetPreviewResponseSchema,
  TOKEN_HEADER,
  type PostPreviewResponse,
  type PostPreviewsClearResponse,
} from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import { activateFixtureTab, domClickButton, openSidePanel } from '../../support/ui';

// INT-20261215-143721 — 에이전트 라이브 프리뷰 UI E2E(로컬 Vite React + Chrome MV3 SidePanel).

const TARGET_SELECTOR = '[data-testid="nested-layer-1"]';
const PANEL_SCOPE = '[aria-label="에이전트 라이브 프리뷰"]';

const previewStyleText = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector('#__csspicker_preview__')?.textContent ?? '');

const targetBackgroundColor = (page: Page): Promise<string> =>
  page.evaluate((selector) => {
    const element = document.querySelector(selector);
    return element === null ? '' : getComputedStyle(element).backgroundColor;
  }, TARGET_SELECTOR);

test('다중 시안 프리뷰 주입 → SidePanel 시안 전환 → 확정 → clear 원복 및 콘솔 에러 0건을 검증한다', async ({
  stack,
}) => {
  const sidePanel = await openSidePanel(stack);
  const sidePanelConsoleErrors: string[] = [];
  sidePanel.on('console', (message) => {
    if (message.type() === 'error') {
      sidePanelConsoleErrors.push(`sidepanel console: ${message.text()}`);
    }
  });
  sidePanel.on('pageerror', (error) => {
    sidePanelConsoleErrors.push(`sidepanel pageerror: ${error.message}`);
  });

  await activateFixtureTab(stack);
  const initialBackground = await targetBackgroundColor(stack.page);

  // 1) MCP preview_styles(POST /previews)로 다중 시안 2개 전달
  const created = await stack.mcp.callTool<PostPreviewResponse>('preview_styles', {
    title: '라이브 프리뷰 시안 비교',
    workspaceRoot: stack.workspaceRoot,
    tabId: stack.fixtureTabId,
    variants: [
      {
        variantId: 'v1',
        label: '안 1: 스카이 배경',
        description: '은은한 하늘색 배경과 부드러운 그림자',
        patches: [
          {
            target: { kind: 'selector', cssSelector: TARGET_SELECTOR },
            declarations: [
              { property: 'background-color', value: 'rgb(240, 249, 255)' },
              { property: 'box-shadow', value: '0 4px 12px rgba(0, 0, 0, 0.12)' },
            ],
          },
        ],
      },
      {
        variantId: 'v2',
        label: '안 2: 앰버 테두리',
        description: '따뜻한 앰버 배경과 선명한 테두리',
        patches: [
          {
            target: { kind: 'selector', cssSelector: TARGET_SELECTOR },
            declarations: [
              { property: 'background-color', value: 'rgb(254, 243, 199)' },
              { property: 'border-color', value: 'rgb(245, 158, 11)' },
            ],
          },
        ],
      },
    ],
  });
  const { previewId } = created.preview;

  // 2) <style id="__csspicker_preview__"> 주입 및 시안 1 computed style 즉시 반영 확인
  await expect
    .poll(() => previewStyleText(stack.page), { timeout: 15_000 })
    .toContain('rgb(240, 249, 255)');
  await expect
    .poll(() => targetBackgroundColor(stack.page), { timeout: 15_000 })
    .toBe('rgb(240, 249, 255)');

  // 3) SidePanel AgentPreviewPanel 에서 시안 2 클릭 전환 → computed style 즉시 교체 확인
  await sidePanel.locator(`[data-preview-id="${previewId}"]`).waitFor({ timeout: 15_000 });
  await domClickButton(sidePanel, '안 2: 앰버 테두리', PANEL_SCOPE);
  await expect
    .poll(() => targetBackgroundColor(stack.page), { timeout: 15_000 })
    .toBe('rgb(254, 243, 199)');

  // 4) [마음에 듦 → 소스 반영] 클릭 → 확정 배너 + GET /previews/:id status: 'approved' 확인
  await domClickButton(sidePanel, '마음에 듦 → 소스 반영', PANEL_SCOPE);
  await sidePanel.locator('[data-preview-approved]').waitFor({ timeout: 15_000 });

  await expect
    .poll(
      async () => {
        const res = await fetch(`http://127.0.0.1:${stack.daemon.port}/previews/${previewId}`, {
          headers: { [TOKEN_HEADER]: stack.daemon.token },
        });
        if (res.status !== 200) {
          return null;
        }
        const parsed = GetPreviewResponseSchema.parse(await res.json());
        return `${parsed.preview.status}:${parsed.preview.approvedVariantId ?? ''}`;
      },
      { timeout: 15_000 },
    )
    .toBe('approved:v2');

  // 5) POST /previews/clear 호출 → DOM 임시 스타일 원복 확인
  const cleared = await stack.mcp.callTool<PostPreviewsClearResponse>('clear_preview', {
    previewIds: [previewId],
  });
  expect(cleared.clearedIds).toContain(previewId);

  await expect
    .poll(() => previewStyleText(stack.page), { timeout: 15_000 })
    .not.toContain('rgb(254, 243, 199)');
  await expect
    .poll(() => targetBackgroundColor(stack.page), { timeout: 15_000 })
    .toBe(initialBackground);

  // 6) 브라우저 콘솔 에러 0건 확인
  expect(stack.consoleErrors).toEqual([]);
  expect(sidePanelConsoleErrors).toEqual([]);
});
