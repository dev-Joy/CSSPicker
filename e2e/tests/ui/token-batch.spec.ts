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

const queueRows = (sidePanel: import('@playwright/test').Page) =>
  sidePanel.locator('[aria-label="배치 큐"] [data-change-id]');

// ③ FR-08 — authored/resolved 토큰 힌트와 2건 배치 전송.
test('토큰 힌트와 2건 배치 전송이 동작한다', async ({ stack }) => {
  const sidePanel = await openSidePanel(stack);

  await pickFromSidePanel(
    stack,
    sidePanel,
    stack.page.getByRole('button', { name: '토큰 버튼' }),
  );
  await openAdvancedOptions(sidePanel);
  await expect(sidePanel.locator('[data-authored-token-hint]')).toBeVisible();
  await expect(sidePanel.locator('[data-authored-token-hint]')).toContainText('var(--primary)');

  // INT-20261210-222226 — Edit 모드는 CSS 속성명 행(`<property> 값` 입력) 대신 쉬운말 컨트롤만
  // 노출하므로 임의 토큰 문자열 입력 경로가 없다(토큰 일치 힌트는 EditPanel.test.tsx 단위 테스트가 검증).
  // 토큰 힌트 확인용 초안만 제거해 배치를 정확히 2건으로 유지한다.
  await domClickButton(sidePanel, 'Undo', '[aria-label="배치 큐"]');
  await expect(queueRows(sidePanel)).toHaveCount(0);

  await pickFromSidePanel(
    stack,
    sidePanel,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'letter-spacing: 0.02em;');
  await expect(queueRows(sidePanel)).toHaveCount(1);
  await expect
    .poll(
      () =>
        stack.page.evaluate(
          () => document.querySelector('#__csspicker_preview__')?.textContent ?? '',
        ),
      { timeout: 10_000 },
    )
    .toContain('0.02em');

  await pickFromSidePanel(
    stack,
    sidePanel,
    stack.page.getByRole('button', { name: '토큰 버튼' }),
  );
  await expect(queueRows(sidePanel)).toHaveCount(2);
  await expect(sidePanel.locator('[data-selection-summary]')).toContainText('TokenButton');
  await openAdvancedOptions(sidePanel);
  await setTextValue(sidePanel, '#raw-css', 'letter-spacing: 0.03em;');
  await expect
    .poll(
      () =>
        stack.page.evaluate(
          () => document.querySelector('#__csspicker_preview__')?.textContent ?? '',
        ),
      { timeout: 10_000 },
    )
    .toContain('0.03em');

  await sendPending(sidePanel);
  await expect
    .poll(() => sidePanel.evaluate(() => document.body.textContent ?? ''), {
      timeout: 15_000,
    })
    .toContain('2건을 전송했습니다.');

  const claimed = await stack.mcp.callTool<PendingResponse>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  assert.equal(claimed.changes.length, 2);
  const ids = claimed.changes.map((change) => change.id);
  const event = await stack.ws.waitFor('change:claimed');
  for (const id of ids) {
    expect(event.payload.ids).toContain(id);
  }
});
