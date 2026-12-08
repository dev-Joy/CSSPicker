import assert from 'node:assert/strict';
import type { AppliedResponse, McpListPendingResult, PendingResponse } from '@csspicker/shared';
import { createRealDraft } from '../../support/driver-flow';
import { test, expect } from '../../fixtures/stack';

// ③ FR-04 파이프라인 경로만 검증한다(소스 해석 단언은 driver.resolution.spec.ts).
// next-webpack의 ① F-1 공백과 무관하게 pick → POST → claim → applied 회귀를 가시화한다.
test('실제 클릭 → pending → claim → applied 파이프라인이 동작한다', async ({ stack }) => {
  const target =
    stack.fixtureName === 'next16-react19-antd5'
      ? stack.page.getByRole('button', { name: '업그레이드' })
      : stack.page.getByRole('button', { name: '구독하기' });

  const health = await stack.daemon.health();
  expect(health.service).toBe('csspicker-daemon');

  const { draft } = await createRealDraft(stack, target);
  const posted = await stack.postDraft(draft);
  assert.equal(posted.changes.length, 1);
  const item = posted.changes[0];
  assert.ok(item !== undefined, 'POST /changes must return the stored item');
  expect(item.status).toBe('pending');
  const id = item.id;

  const readOnlyArgs = { workspaceRoot: stack.workspaceRoot };
  const firstRead = await stack.mcp.callTool<PendingResponse>(
    'list_pending_changes',
    readOnlyArgs,
  );
  const secondRead = await stack.mcp.callTool<PendingResponse>(
    'list_pending_changes',
    readOnlyArgs,
  );
  const snapshot = (response: PendingResponse) =>
    response.changes.map((change) => `${change.id}:${change.status}`).sort();
  expect(snapshot(secondRead)).toEqual(snapshot(firstRead));
  expect(firstRead.changes.find((change) => change.id === id)?.status).toBe('pending');

  const claimed = await stack.mcp.callTool<
    PendingResponse & Pick<McpListPendingResult, 'claimToken'>
  >('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  const claimedItem = claimed.changes.find((change) => change.id === id);
  assert.ok(claimedItem !== undefined, 'claim:true must return the pending change');
  expect(claimedItem.status).toBe('claimed');
  const { claimToken } = claimed;
  assert.ok(claimToken !== undefined, 'claim:true must return claimToken');
  expect((claimed.warnings ?? []).map((warning) => warning.code)).not.toContain(
    'workspace-root-not-provided',
  );
  const claimedEvent = await stack.ws.waitFor('change:claimed');
  expect(claimedEvent.payload.ids).toContain(id);

  const afterClaim = await stack.mcp.callTool<PendingResponse>(
    'list_pending_changes',
    readOnlyArgs,
  );
  expect(afterClaim.changes.map((change) => change.id)).not.toContain(id);

  const applied = await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: [id],
    claimToken,
  });
  expect(applied.appliedIds).toContain(id);
  expect(applied.notFoundIds).toEqual([]);
  const appliedEvent = await stack.ws.waitFor('change:applied');
  expect(appliedEvent.payload.ids).toContain(id);
});
