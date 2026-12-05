import assert from 'node:assert/strict';
import type { PendingResponse } from '@csspicker/shared';
import { createRealDraft } from '../../support/driver-flow';
import { test, expect } from '../../fixtures/stack';

test('MCP list_pending_changes 는 claim:false 에서 읽기 전용이고 claimed 를 기본 제외한다', async ({
  stack,
}) => {
  const { draft } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const id = (await stack.postDraft(draft)).changes[0]?.id;
  assert.ok(id !== undefined);

  const args = { workspaceRoot: stack.workspaceRoot };
  const first = await stack.mcp.callTool<PendingResponse>('list_pending_changes', args);
  expect(first.changes.find((change) => change.id === id)?.status).toBe('pending');

  const second = await stack.mcp.callTool<PendingResponse>('list_pending_changes', args);
  expect(second.changes.map((change) => `${change.id}:${change.status}`)).toEqual(
    first.changes.map((change) => `${change.id}:${change.status}`),
  );

  // MCP 도구 입력에는 includeClaimed 가 노출되지 않는다(§6.5-1 도구 계약).
  const tools = await stack.mcp.client.listTools();
  const listTool = tools.tools.find((tool) => tool.name === 'list_pending_changes');
  assert.ok(listTool !== undefined);
  const properties = Object.keys(listTool.inputSchema.properties ?? {});
  expect(properties.sort()).toEqual(['claim', 'limit', 'workspaceRoot']);

  await stack.mcp.callTool<PendingResponse>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  await stack.ws.waitFor('change:claimed');

  const afterClaim = await stack.mcp.callTool<PendingResponse>('list_pending_changes', args);
  expect(afterClaim.changes.map((change) => change.id)).not.toContain(id);
});
