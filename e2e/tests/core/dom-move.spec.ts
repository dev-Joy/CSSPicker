import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  isDomMovePendingChange,
  PostChangesResponseSchema,
  TOKEN_HEADER,
  type DomMovePendingChangeDraftInput,
  type McpListPendingResult,
  type ReactTarget,
  type SourceLocation,
} from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';
import { createRealDraft } from '../../support/driver-flow';

// INT-20261215-140844 — 드래그 기반 DOM 이동(reorder) 코어 E2E(데몬 HTTP + MCP stdio + 스키마 검증 + 워크스페이스 격리).

const changesUrl = (port: number): string => `http://127.0.0.1:${port}/changes`;

const extensionHeaders = (token: string, extensionId: string): Record<string, string> => ({
  'content-type': 'application/json',
  [TOKEN_HEADER]: token,
  origin: `chrome-extension://${extensionId}`,
});

const makeDomMoveDraft = (params: {
  readonly pageUrl: string;
  readonly tabId: number;
  readonly reactTarget: ReactTarget;
  readonly movedElementSource: SourceLocation | null;
  readonly referenceElementSource: SourceLocation | null;
  readonly fromIndex?: number;
  readonly toIndex?: number;
  readonly newPosition?: 'before' | 'after';
}): DomMovePendingChangeDraftInput => ({
  clientChangeId: randomUUID(),
  origin: new URL(params.pageUrl).origin,
  pageUrl: params.pageUrl,
  tabId: params.tabId,
  reactTarget: params.reactTarget,
  kind: 'dom_move',
  mutation: {
    kind: 'dom_move',
    action: 'reorder',
    movedElementSource: params.movedElementSource,
    referenceElementSource: params.referenceElementSource,
    newPosition: params.newPosition ?? 'after',
    parentSelector: 'main > header',
    movedSelector: 'main > header > p:nth-of-type(1)',
    referenceSelector: 'main > header > p:nth-of-type(2)',
    fromIndex: params.fromIndex ?? 0,
    toIndex: params.toIndex ?? 2,
    listKeyHint: 'header-item-0',
  },
});

test('스타일 변경과 dom_move 변경을 혼재 전송하면 list_pending_changes에 구조화되어 노출되고 HTML 전체 문자열은 포함되지 않는다', async ({
  stack,
}) => {
  const { pick, draft: styleDraft } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const appFile = join(stack.workspaceRoot, 'src/App.tsx');
  const domMoveDraft = makeDomMoveDraft({
    pageUrl: stack.page.url(),
    tabId: stack.fixtureTabId,
    reactTarget: {
      ...pick.reactTarget,
      location: { file: appFile, line: 15, column: 9, source: 'debugSource' },
    },
    movedElementSource: { file: appFile, line: 15, column: 9, source: 'debugSource' },
    referenceElementSource: { file: appFile, line: 19, column: 9, source: 'debugSource' },
    newPosition: 'after',
    fromIndex: 0,
    toIndex: 2,
  });

  const postRes = await fetch(changesUrl(stack.daemon.port), {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({ items: [styleDraft, domMoveDraft] }),
  });
  expect(postRes.status).toBe(200);
  const posted = PostChangesResponseSchema.parse(await postRes.json());
  expect(posted.changes).toHaveLength(2);

  const listed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
  });
  const styleItem = listed.changes.find(
    (item) => item.clientChangeId === styleDraft.clientChangeId,
  );
  const domMoveItem = listed.changes.find(
    (item) => item.clientChangeId === domMoveDraft.clientChangeId,
  );
  assert.ok(styleItem !== undefined, 'style change must be present in list_pending_changes');
  assert.ok(domMoveItem !== undefined, 'dom_move change must be present in list_pending_changes');
  expect(isDomMovePendingChange(styleItem)).toBe(false);
  assert.ok(isDomMovePendingChange(domMoveItem));

  expect(domMoveItem.kind).toBe('dom_move');
  expect(domMoveItem.mutation.action).toBe('reorder');
  expect(domMoveItem.mutation.movedElementSource).toMatchObject({
    file: 'src/App.tsx',
    line: 15,
    column: 9,
  });
  expect(domMoveItem.mutation.referenceElementSource).toMatchObject({
    file: 'src/App.tsx',
    line: 19,
    column: 9,
  });
  expect(domMoveItem.mutation.newPosition).toBe('after');
  expect(domMoveItem.mutation.fromIndex).toBe(0);
  expect(domMoveItem.mutation.toIndex).toBe(2);

  const serialized = JSON.stringify(domMoveItem);
  expect(serialized).not.toContain('outerHTML');
  expect(serialized).not.toContain('innerHTML');
});

test('무효한 dom_move 페이로드(fromIndex === toIndex, action: reparent, outerHTML 혼입)는 400으로 거부한다', async ({
  stack,
}) => {
  const { pick } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const appFile = join(stack.workspaceRoot, 'src/App.tsx');
  const baseDraft = makeDomMoveDraft({
    pageUrl: stack.page.url(),
    tabId: stack.fixtureTabId,
    reactTarget: {
      ...pick.reactTarget,
      location: { file: appFile, line: 15, column: 9, source: 'debugSource' },
    },
    movedElementSource: { file: appFile, line: 15, column: 9, source: 'debugSource' },
    referenceElementSource: { file: appFile, line: 19, column: 9, source: 'debugSource' },
  });

  // 1) fromIndex === toIndex
  const sameIndexRes = await fetch(changesUrl(stack.daemon.port), {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({
      items: [
        {
          ...baseDraft,
          clientChangeId: randomUUID(),
          mutation: { ...baseDraft.mutation, fromIndex: 1, toIndex: 1 },
        },
      ],
    }),
  });
  expect(sameIndexRes.status).toBe(400);

  // 2) action: 'reparent'
  const reparentRes = await fetch(changesUrl(stack.daemon.port), {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({
      items: [
        {
          ...baseDraft,
          clientChangeId: randomUUID(),
          mutation: { ...baseDraft.mutation, action: 'reparent' },
        },
      ],
    }),
  });
  expect(reparentRes.status).toBe(400);

  // 3) outerHTML 혼입
  const outerHtmlRes = await fetch(changesUrl(stack.daemon.port), {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({
      items: [
        {
          ...baseDraft,
          clientChangeId: randomUUID(),
          mutation: { ...baseDraft.mutation, outerHTML: '<p>leaked</p>' },
        },
      ],
    }),
  });
  expect(outerHtmlRes.status).toBe(400);
});

test('movedElementSource 또는 referenceElementSource가 워크스페이스 외부 경로이면 list_pending_changes에서 제외된다', async ({
  stack,
}) => {
  const { pick } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const appFile = join(stack.workspaceRoot, 'src/App.tsx');
  const outsideDir = await mkdtemp(join(tmpdir(), 'csspicker-outside-'));
  const outsideFile = join(outsideDir, 'Outside.tsx');
  await writeFile(outsideFile, 'export const Outside = () => <div />;\n', 'utf8');

  try {
    const insideTarget: ReactTarget = {
      ...pick.reactTarget,
      location: { file: appFile, line: 15, column: 9, source: 'debugSource' },
    };
    const outsideMovedDraft = makeDomMoveDraft({
      pageUrl: stack.page.url(),
      tabId: stack.fixtureTabId,
      reactTarget: insideTarget,
      movedElementSource: { file: outsideFile, line: 1, column: 1, source: 'debugSource' },
      referenceElementSource: { file: appFile, line: 19, column: 9, source: 'debugSource' },
    });
    const outsideRefDraft = makeDomMoveDraft({
      pageUrl: stack.page.url(),
      tabId: stack.fixtureTabId,
      reactTarget: insideTarget,
      movedElementSource: { file: appFile, line: 15, column: 9, source: 'debugSource' },
      referenceElementSource: { file: outsideFile, line: 1, column: 1, source: 'debugSource' },
    });

    const postRes = await fetch(changesUrl(stack.daemon.port), {
      method: 'POST',
      headers: extensionHeaders(stack.daemon.token, stack.extensionId),
      body: JSON.stringify({ items: [outsideMovedDraft, outsideRefDraft] }),
    });
    expect(postRes.status).toBe(200);
    const posted = PostChangesResponseSchema.parse(await postRes.json());
    expect(posted.changes).toHaveLength(2);

    const listed = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
      workspaceRoot: stack.workspaceRoot,
    });
    const returnedClientIds = listed.changes.map((item) => item.clientChangeId);
    expect(returnedClientIds).not.toContain(outsideMovedDraft.clientChangeId);
    expect(returnedClientIds).not.toContain(outsideRefDraft.clientChangeId);
  } finally {
    await rm(outsideDir, { recursive: true, force: true });
  }
});
