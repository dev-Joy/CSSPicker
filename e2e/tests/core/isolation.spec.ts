import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { relative } from 'node:path';
import type { PendingResponse } from '@csspicker/shared';
import { startStack } from '../../fixtures/stack';
import { createRealDraft } from '../../support/driver-flow';
import { test, expect } from '../../fixtures/stack';

test('workspaceRoot 격리: A 루트 claim 은 A 만, B 는 pending 유지 후 B 루트로 claim 된다', async () => {
  const stackA = await startStack({
    fixtureName: 'vite-react19-shadcn-tw4',
    label: 'isolation:A',
  });
  const stackB = await startStack({
    fixtureName: 'vite-react18-mui-v5',
    label: 'isolation:B',
  });
  try {
    const draftA = (
      await createRealDraft(stackA, stackA.page.getByRole('button', { name: '구독하기' }))
    ).draft;
    const draftB = (
      await createRealDraft(stackB, stackB.page.getByRole('button', { name: '장바구니 담기' }))
    ).draft;

    const itemA = (await stackA.postDraft(draftA)).changes[0];
    assert.ok(itemA !== undefined);
    // B 데몬의 항목은 daemon 별 UUID 공간이 달라 A 응답과 비교하는 것은 필터 증명이 아니다.
    // B 데몬 항목은 B 자신의 claim 검증에만 사용한다.
    const itemBOnB = (await stackB.postDraft(draftB)).changes[0];
    assert.ok(itemBOnB !== undefined);
    // B origin/root 드래프트를 같은 A 데몬에 적재해야 workspaceRoot 필터의 실제 증명이 된다.
    const itemB = (await stackA.postDraft(draftB)).changes[0];
    assert.ok(itemB !== undefined);

    const claimedA = await stackA.mcp.callTool<PendingResponse>('list_pending_changes', {
      workspaceRoot: stackA.workspaceRoot,
      claim: true,
    });
    expect(claimedA.changes.map((change) => change.id)).toEqual([itemA.id]);
    expect(claimedA.changes.map((change) => change.id)).not.toContain(itemB.id);
    expect(claimedA.changes[0]?.status).toBe('claimed');
    expect((claimedA.warnings ?? []).map((warning) => warning.code)).not.toContain(
      'workspace-root-not-provided',
    );
    await stackA.ws.waitFor('change:claimed', (event) => event.payload.ids.includes(itemA.id));

    const pendingBOnB = await stackB.mcp.callTool<PendingResponse>('list_pending_changes', {
      workspaceRoot: stackB.workspaceRoot,
    });
    const pendingBOnBItem = pendingBOnB.changes.find((change) => change.id === itemBOnB.id);
    assert.ok(pendingBOnBItem !== undefined, 'B daemon must keep its item pending');
    expect(pendingBOnBItem.status).toBe('pending');
    expect(pendingBOnB.changes.map((change) => change.id)).not.toContain(itemA.id);

    const claimedBOnB = await stackB.mcp.callTool<PendingResponse>('list_pending_changes', {
      workspaceRoot: stackB.workspaceRoot,
      claim: true,
    });
    expect(claimedBOnB.changes.map((change) => change.id)).toContain(itemBOnB.id);
    expect(claimedBOnB.changes.find((change) => change.id === itemBOnB.id)?.status).toBe('claimed');
    await stackB.ws.waitFor('change:claimed', (event) => event.payload.ids.includes(itemBOnB.id));

    const pendingB = await stackA.mcp.callTool<PendingResponse>('list_pending_changes', {
      workspaceRoot: stackB.workspaceRoot,
    });
    const bItem = pendingB.changes.find((change) => change.id === itemB.id);
    assert.ok(bItem !== undefined, 'B root must still see its pending change');
    expect(bItem.status).toBe('pending');
    expect(pendingB.changes.map((change) => change.id)).not.toContain(itemA.id);
    expect((pendingB.warnings ?? []).map((warning) => warning.code)).not.toContain(
      'workspace-root-not-provided',
    );

    const claimedB = await stackA.mcp.callTool<PendingResponse>('list_pending_changes', {
      workspaceRoot: stackB.workspaceRoot,
      claim: true,
    });
    const claimedBItem = claimedB.changes.find((change) => change.id === itemB.id);
    assert.ok(claimedBItem !== undefined);
    expect(claimedBItem.status).toBe('claimed');
    assert.ok(claimedBItem.verification?.resolvedFile !== undefined);
    const inside = relative(
      realpathSync(stackB.workspaceRoot),
      realpathSync(claimedBItem.verification.resolvedFile),
    );
    expect(inside.startsWith('..')).toBe(false);
    await stackA.ws.waitFor('change:claimed', (event) => event.payload.ids.includes(itemB.id));
  } finally {
    await stackB.stop();
    await stackA.stop();
  }
});
