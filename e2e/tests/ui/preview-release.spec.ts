import assert from 'node:assert/strict';
import type { AppliedResponse, McpListPendingResult, PendingResponse } from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import {
  openAdvancedOptions,
  openSidePanel,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

const previewText = (page: import('@playwright/test').Page): Promise<string> =>
  page.evaluate(() => document.querySelector('#__csspicker_preview__')?.textContent ?? '');

const targetLetterSpacing = (page: import('@playwright/test').Page): Promise<string> =>
  page.evaluate(() => {
    const button = Array.from(document.querySelectorAll('button')).find(
      (candidate) => candidate.textContent?.trim() === '구독하기',
    );
    return button === undefined ? '' : getComputedStyle(button).letterSpacing;
  });

// ③ FR-08 A1 — UI 편집 → 프리뷰 → 전송 → claim 유지 → applied 즉시 해제.
test('UI 프리뷰가 claim 중 유지되고 applied WS 후 제거된다', async ({ stack }) => {
  const sidePanel = await openSidePanel(stack);
  await pickFromSidePanel(
    stack,
    sidePanel,
    stack.page.getByRole('button', { name: '구독하기' }),
  );

  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'letter-spacing: 0.02em;');
  await expect.poll(() => previewText(stack.page), { timeout: 10_000 }).toContain(
    'letter-spacing',
  );
  await expect
    .poll(() => targetLetterSpacing(stack.page), { timeout: 10_000 })
    .not.toBe('normal');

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

  const claimed = await stack.mcp.callTool<
    PendingResponse & Pick<McpListPendingResult, 'claimToken'>
  >('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  assert.equal(claimed.changes.length, 1);
  const { claimToken } = claimed;
  assert.ok(claimToken !== undefined, 'claim:true must return claimToken');
  const item = claimed.changes[0];
  assert.ok(item !== undefined);
  await stack.ws.waitFor('change:claimed', (event) => event.payload.ids.includes(item.id));
  await expect.poll(() => previewText(stack.page), { timeout: 10_000 }).toContain(item.id);
  await sidePanel.locator(`[data-change-id="${item.id}"]`).waitFor({ timeout: 10_000 });

  const applied = await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: [item.id],
    claimToken,
  });
  expect(applied.appliedIds).toContain(item.id);
  await stack.ws.waitFor('change:applied', (event) => event.payload.ids.includes(item.id));

  await expect
    .poll(() => previewText(stack.page), { timeout: 10_000 })
    .not.toContain(item.id);
  await expect
    .poll(() => targetLetterSpacing(stack.page), { timeout: 10_000 })
    .toBe('normal');
});
