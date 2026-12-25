import assert from 'node:assert/strict';
import type { McpListPendingResult } from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import {
  openSidePanel,
  panelText,
  pickFromSidePanel,
  sendPending,
  setTextValue,
} from '../../support/ui';
import { isWindows } from '../../support/paths';

const STYLE_REQUEST = '버튼 배경을 토마토색으로 바꿔줘';

// INT-20261211-140648 AC-3·AC-4 — 비React 단일 HTML pick 이 documentTarget 을 MCP 까지 전달한다.
test('단일 HTML 요소 pick → pending 항목에 documentTarget(유일 selector·<style> 규칙)이 실린다', async ({
  stack,
}) => {
  test.skip(
    isWindows(),
    'Windows 네이티브는 프로세스 cwd 조회 불가 + node_modules 없는 정적 서버는 CommandLine으로 루트 도출 불가(deriveRootFromCommandLine null → unresolved) — INT-20261218-030507, 수동 바인딩(UI 후보 고정·POST /project-roots/bind·csspicker <path>)으로 우회',
  );
  const sidePanel = await openSidePanel(stack);
  await pickFromSidePanel(stack, sidePanel, stack.page.getByRole('button', { name: '구독하기' }));

  const queue = sidePanel.locator('[aria-label="변경 대기열"]');
  await expect(queue.locator('[data-change-id]')).toHaveCount(1);
  await setTextValue(sidePanel, '#edit-style-request', STYLE_REQUEST);

  await sendPending(sidePanel);
  await expect
    .poll(() => panelText(sidePanel), {
      timeout: 15_000,
    })
    .toContain('1건을 전송했습니다.');

  const listed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: false,
  });
  assert.equal(listed.changes.length, 1);
  const item = listed.changes[0];
  assert.ok(item !== undefined);
  expect(item.reactTarget.location.source).toBe('unresolved');
  const target = item.documentTarget;
  assert.ok(target !== undefined);
  expect(target.kind).toBe('single-html');
  expect(target.documentPath).toBe('/');
  expect(target.selectorUnique).toBe(true);
  expect(target.selector).toBe('#cta');
  expect(await stack.page.locator(target.selector).count()).toBe(1);
  expect(target.classTokens).toEqual(['cta-button']);
  // 두 번째 원본 <style>(styleIndex 1)의 `.cta-button` 규칙.
  expect(target.styleRules.map((rule) => [rule.styleIndex, rule.selectorText])).toEqual([
    [1, '.cta-button'],
  ]);
  expect(stack.consoleErrors).toEqual([]);
});
