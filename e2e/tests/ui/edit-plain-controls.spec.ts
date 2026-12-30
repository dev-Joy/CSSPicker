import assert from 'node:assert/strict';
import type { Locator, Page } from '@playwright/test';
import {
  isDomMovePendingChange,
  isTextChangePendingChange,
  type AppliedResponse,
  type McpListPendingResult,
} from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import {
  domClickButton,
  domClickSelector,
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// INT-20261210-222226 — AC-1·AC-9: Edit 모드는 CSS 속성명 대신 쉬운말 컨트롤만 노출하고,
// 슬라이더 조작은 미리보기 computed 만 갱신하며, 프롬프트 갱신·복사·전송 최종값 1건을 실측한다.
// (기존 slider-segment.spec.ts 의 Edit 행 기반 시나리오를 대체한다.)

const QUEUE_ROWS = '[aria-label="변경 대기열"] [data-change-id]';
/** 활성 그룹(action)의 실제 슬라이더 — authored `margin-top: 0` (preflight) 에서 도출된다. */
const MARGIN_CONTROL = '[data-plain-control="action.linkTopMarginPx"]';

const previewText = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector('#__csspicker_preview__')?.textContent ?? '');

const computedNumber = (target: Locator, property: string): Promise<number> =>
  target.evaluate(
    (element, name) => Number.parseFloat(getComputedStyle(element).getPropertyValue(name)),
    property,
  );

/** E-5 — 전역 프리뷰 체크박스가 꺼져 있으면 켠다. */
const ensurePreviewEnabled = async (sidePanel: Page): Promise<void> => {
  const checkbox = sidePanel.locator('input[aria-label="미리보기"]');
  if (!(await checkbox.isChecked())) {
    await domClickSelector(sidePanel, 'input[aria-label="미리보기"]');
  }
};

test('쉬운말 컨트롤로 조정하고 생성 프롬프트를 복사·전송한다', async ({ stack }) => {
  const target = stack.page.getByRole('button', { name: '구독하기' });
  const sidePanel = await openSidePanel(stack);

  await pickFromSidePanel(stack, sidePanel, target);
  const panel = sidePanel.locator('[aria-label="편집 패널"]');
  await expect(panel).toBeVisible();

  // AC-1 — Edit 모드 렌더 트리에 CSS 속성명이 노출되지 않는다.
  await expect(panel.locator('[data-property]')).toHaveCount(0);
  await expect(panel.locator('code')).toHaveCount(0);

  // FR-2·FR-11 — 매칭된 그룹만 탭으로 노출하고 하나만 활성 상태다.
  await expect(panel.locator('[data-plain-controls]')).toBeVisible();
  const pressedTabs = panel.locator('[data-plain-group-tab][aria-pressed="true"]');
  await expect(pressedTabs).toHaveCount(1);
  const activeGroup = await pressedTabs.first().getAttribute('data-plain-group-tab');
  assert.ok(activeGroup !== null && activeGroup.length > 0);

  // authored `var(--radius-md)`·`var(--color-sky-600)` 은 px/hue 로 해석할 수 없어 비활성 + 사유 노출.
  const radiusRow = panel.locator(`[data-plain-control="${activeGroup}.buttonRadiusPx"]`);
  await expect(radiusRow.locator('input[type="number"]')).toBeDisabled();
  await expect(radiusRow.locator('input[type="range"]')).toBeDisabled();
  await expect(radiusRow.locator('[data-plain-control-reason]')).toContainText(
    '직접 조정할 수 없습니다',
  );
  await expect(
    panel.locator(`[data-plain-control="${activeGroup}.accentHue"] [data-plain-control-reason]`),
  ).toContainText('직접 조정할 수 없습니다');

  // FR-2 — 그룹 탭 전환 시 컨트롤 집합이 바뀐다(상호 배타 렌더).
  const marginRow = panel.locator(MARGIN_CONTROL);
  await expect(marginRow).toBeVisible();
  await domClickSelector(sidePanel, '[data-plain-group-tab="card"]');
  await expect(panel.locator('[data-plain-control="card.paddingPx"]')).toBeVisible();
  await expect(panel.locator(MARGIN_CONTROL)).toHaveCount(0);
  await domClickSelector(sidePanel, '[data-plain-group-tab="action"]');
  await expect(marginRow).toBeVisible();

  await expect(sidePanel.locator(QUEUE_ROWS)).toHaveCount(1);
  const initialRows = await sidePanel.locator(QUEUE_ROWS).count();
  const draftChangeId = await sidePanel.locator(QUEUE_ROWS).first().getAttribute('data-change-id');
  assert.ok(draftChangeId !== null && draftChangeId.length > 0);
  await ensurePreviewEnabled(sidePanel);

  // INT-20261211-002003 — 편집 전(변경 0건·요청 없음)에는 프롬프트를 렌더하지 않는다.
  const prompt = panel.locator('textarea[aria-label="생성 프롬프트"]');
  await expect(prompt).toBeHidden();

  // FR-3·FR-4 — 슬라이더 조작은 미리보기만 갱신하고 큐 행 수는 그대로다.
  await setTextValue(sidePanel, `${MARGIN_CONTROL} input[type="range"]`, '45');
  await expect.poll(() => computedNumber(target, 'margin-top')).toBeCloseTo(45, 1);
  await expect.poll(() => previewText(stack.page)).toContain('margin-top: 45px');
  await expect(sidePanel.locator(QUEUE_ROWS)).toHaveCount(initialRows);

  // AC-6·AC-7 — 프롬프트는 실제 CSS 속성명·값으로 즉시 갱신된다.
  await expect(prompt).toHaveValue(/■ 버튼·링크/);
  await expect(prompt).toHaveValue(/margin-top: 45px/);
  await expect(prompt).toHaveValue(/■ 제약/);

  // FR-7·FR-8 — 복사(성공 또는 텍스트 선택 폴백) 안내가 표시된다.
  // 루프백 웹 Origin 에서 clipboard 권한을 best-effort 로 시도한다.
  await stack.context
    .grantPermissions(['clipboard-read', 'clipboard-write'], {
      origin: new URL(sidePanel.url()).origin,
    })
    .catch(() => undefined);
  await domClickButton(sidePanel, '프롬프트 복사', '[aria-label="편집 패널"]');
  await expect(panel.locator('[data-copy-notice="true"]')).toContainText('클립보드');

  // AC-9 — 전송 시 최종값 1건만 기록되고 clientChangeId 가 로컬 draft 와 짝지어진다.
  await sendPending(sidePanel);
  await expect
    .poll(() => panelText(sidePanel))
    .toMatch(/\d+건을 전송했습니다\./);

  const claimed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  expect(claimed.changes).toHaveLength(1);
  const [item] = claimed.changes;
  assert.ok(item !== undefined);
  assert.ok(!isDomMovePendingChange(item) && !isTextChangePendingChange(item));
  expect(item.clientChangeId).toBe(draftChangeId);
  expect(item.changes).toHaveLength(1);
  const [sentChange] = item.changes;
  assert.ok(sentChange !== undefined);
  expect(sentChange).toMatchObject({ property: 'margin-top', after: '45px' });

  const { claimToken } = claimed;
  assert.ok(claimToken !== undefined);
  const applied = await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: [item.id],
    claimToken,
  });
  expect(applied.appliedIds).toContain(item.id);
});
