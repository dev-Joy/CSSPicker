import assert from 'node:assert/strict';
import {
  isDomMovePendingChange,
  isTextChangePendingChange,
  USER_DESIRED_VISUAL_RESULT_LABEL,
  type McpListPendingResult,
} from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import {
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';

const STYLE_REQUEST = '배경색을 토마토색으로 바꿔줘';

// ③ FR-08 — INT-20261206-005538 FR-4·FR-5·FR-11: 메모와 분리된 전용 입력란의 styleRequest 단독 전송.
test('스타일 변경 요청 단독 항목이 전송되어 pending에 changes 빈 항목으로 저장된다', async ({
  stack,
}) => {
  const sidePanel = await openSidePanel(stack);
  await pickFromSidePanel(stack, sidePanel, stack.page.getByRole('button', { name: '구독하기' }));

  const queue = sidePanel.locator('[aria-label="변경 대기열"]');
  await expect(queue.locator('[data-change-id]')).toHaveCount(1);

  // 메모(note)가 아닌 전용 "스타일 변경 요청" 입력란에만 값을 넣는다.
  await setTextValue(sidePanel, '#edit-style-request', STYLE_REQUEST);
  // FR-11 — 큐 행 요약이 "변경 없음" 대신 스타일 요청을 표시한다.
  await expect(queue).toContainText(`스타일 요청: ${STYLE_REQUEST}`);
  await expect(sidePanel.locator('[data-style-request-count]')).toContainText(
    `${STYLE_REQUEST.length}/`,
  );

  await sendPending(sidePanel);
  await expect
    .poll(() => panelText(sidePanel), {
      timeout: 15_000,
    })
    .toContain('1건을 전송했습니다.');

  const claimed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  assert.equal(claimed.changes.length, 1);
  const item = claimed.changes[0];
  assert.ok(item !== undefined);
  assert.ok(!isDomMovePendingChange(item) && !isTextChangePendingChange(item));
  expect(item.changes).toEqual([]);
  expect(item.rawCss).toBeUndefined();
  expect(item.userDesiredVisualResult).toEqual({
    label: USER_DESIRED_VISUAL_RESULT_LABEL,
    text: STYLE_REQUEST,
  });
  // NFR-4 — 원본 styleRequest 키는 MCP 응답에 중복 노출하지 않는다.
  expect('styleRequest' in item).toBe(false);
  // INT-20261211-140648 NFR-1 — React 항목에는 documentTarget 키가 없다.
  expect('documentTarget' in item).toBe(false);
  await stack.ws.waitFor('change:claimed', (event) => event.payload.ids.includes(item.id));
});
