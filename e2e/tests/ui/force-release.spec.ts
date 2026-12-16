import assert from 'node:assert/strict';
import type { PendingResponse } from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import {
  domClickButton,
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

// ③ FR-07 D-22 — claimed 잠금·강제 해제 확인 1회·release_changes→WS released→재선점.
test('강제 해제는 확인 1회 후 released 를 받고 재선점 가능해진다', async ({ stack }) => {
  const sidePanel = await openSidePanel(stack);
  await pickFromSidePanel(
    stack,
    sidePanel,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'border-radius: 4px;');
  await sendPending(sidePanel);
  await expect
    .poll(
      () =>
        sidePanel.evaluate((hostId) => {
          const root = document.getElementById(hostId)?.shadowRoot;
          return Array.from(root?.querySelectorAll('[data-change-id]') ?? []).some((row) =>
            (row.textContent ?? '').includes('대기'),
          );
        }, '__csspicker_inspector_host__'),
      { timeout: 15_000 },
    )
    .toBe(true);

  const claimed = await stack.mcp.callTool<PendingResponse>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  assert.equal(claimed.changes.length, 1);
  const item = claimed.changes[0];
  assert.ok(item !== undefined);
  await stack.ws.waitFor('change:claimed', (event) => event.payload.ids.includes(item.id));

  const rowSelector = `[data-change-id="${item.id}"]`;
  const row = sidePanel.locator(rowSelector);
  await row.waitFor({ timeout: 10_000 });
  await expect(row).toContainText('에이전트 반영 중');
  await expect(row.getByRole('button', { name: 'Undo' })).toBeDisabled();

  await domClickButton(sidePanel, '강제 해제', rowSelector);
  await expect(row.getByRole('button', { name: '해제 확인' })).toHaveCount(1);
  await domClickButton(sidePanel, '해제 확인', rowSelector);

  await stack.ws.waitFor('change:released', (event) => event.payload.ids.includes(item.id));
  await expect(row).toContainText('대기');
  await expect(row.getByRole('button', { name: 'Undo' })).toBeEnabled();

  const reclaimed = await stack.mcp.callTool<PendingResponse>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  const reclaimedItem = reclaimed.changes.find((change) => change.id === item.id);
  assert.ok(reclaimedItem !== undefined);
  expect(reclaimedItem.status).toBe('claimed');
});
