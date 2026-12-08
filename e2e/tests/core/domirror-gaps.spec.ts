import assert from 'node:assert/strict';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import type {
  AppliedResponse,
  McpListPendingResult,
  PendingResponse,
  ReactTarget,
  ReleaseResponse,
  RenewResponse,
} from '@csspicker/shared';
import { test, expect, type Stack } from '../../fixtures/stack';
import { createRealDraft } from '../../support/driver-flow';
import { classifyChange, type PolicyContext } from '../../support/csspicker-policy';
import { syntheticDraft } from '../../support/draft';

const policyContext = (stack: Stack): PolicyContext => ({
  workspaceRoot: stack.workspaceRoot,
  exists: (path) => existsSync(path),
  realpath: (path) => realpathSync(path),
});

const isInsideRoot = (root: string, file: string): boolean =>
  !relative(realpathSync(root), realpathSync(file)).startsWith('..');

test('E-3: before === null 이어도 유효 위치·jsx-classname 전략이면 반영 후보다', async ({ stack }) => {
  const { pick, draft } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
    { scope: 'component', forceBeforeNull: true },
  );
  expect(draft.changes[0]?.before).toBeNull();
  expect(pick.styleContext.recommendedEdit).toBe('jsx-classname');

  const item = (await stack.postDraft(draft)).changes[0];
  assert.ok(item !== undefined);
  expect(['exact', 'anchored']).toContain(item.verification?.confidence);
  assert.ok(item.verification?.resolvedFile !== undefined);
  expect(isInsideRoot(stack.workspaceRoot, item.verification.resolvedFile)).toBe(true);

  const verdict = classifyChange(item, policyContext(stack));
  expect(verdict.action).toBe('apply');
});

test('E-5(ambiguous): ±5줄 내 동일 요소 복수 일치는 skip — multiple-matches', async ({
  stack,
}) => {
  const { draft } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '중복 버튼' }).first(),
  );
  const item = (await stack.postDraft(draft)).changes[0];
  assert.ok(item !== undefined);
  expect(item.verification?.confidence).toBe('ambiguous');
  expect(
    (item.verification?.matchCount ?? 0) > 1 ||
      item.verification?.reason === 'multiple-matches',
  ).toBe(true);

  const verdict = classifyChange(item, policyContext(stack));
  expect(verdict.action).toBe('skip');
  expect(verdict.reason).toBe('위치 검증 실패 — multiple-matches');

  const skipped = await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: [],
    skipped: [{ id: item.id, reason: '위치 검증 실패 — multiple-matches' }],
  });
  expect(skipped.skippedIds).toContain(item.id);
  const event = await stack.ws.waitFor('change:skipped', (candidate) =>
    candidate.payload.items.some((entry) => entry.id === item.id),
  );
  expect(event.payload.items.find((entry) => entry.id === item.id)?.reason).toBe(
    '위치 검증 실패 — multiple-matches',
  );
});

test('E-10: 실제 node_modules 위치는 protected-area 경고·정책 skip 이며 change:skipped 로 보고된다', async ({
  stack,
}) => {
  const protectedFile = join(stack.fixtureDir, 'node_modules/react/index.js');
  expect(existsSync(protectedFile)).toBe(true);

  const { pick } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const target: ReactTarget = {
    fiberKey: pick.reactTarget.fiberKey,
    location: {
      file: 'node_modules/react/index.js',
      line: 1,
      column: 1,
      source: 'debugSource',
    },
    componentChain: [],
    slotSelector: pick.reactTarget.slotSelector,
    scope: 'instance',
    ...(pick.reactTarget.fingerprint === undefined
      ? {}
      : { fingerprint: pick.reactTarget.fingerprint }),
  };
  const draft = syntheticDraft({
    reactTarget: target,
    styleContext: pick.styleContext,
    pageUrl: stack.page.url(),
    tabId: stack.fixtureTabId,
    changes: [{ property: 'color', before: null, beforeComputed: 'rgb(0, 0, 0)', after: 'rgb(1, 1, 1)' }],
  });

  const item = (await stack.postDraft(draft)).changes[0];
  assert.ok(item !== undefined);
  expect((item.warnings ?? []).map((warning) => warning.code)).toContain('protected-area');

  const verdict = classifyChange(item, policyContext(stack));
  expect(verdict.action).toBe('skip');
  expect(verdict.reason).toBe('판단 필요 — 보호 영역');

  const skipped = await stack.mcp.callTool<AppliedResponse>('mark_changes_applied', {
    ids: [],
    skipped: [{ id: item.id, reason: '판단 필요 — 보호 영역' }],
  });
  expect(skipped.skippedIds).toContain(item.id);
  expect(skipped.notFoundIds).toEqual([]);
  const event = await stack.ws.waitFor('change:skipped', (candidate) =>
    candidate.payload.items.some((entry) => entry.id === item.id),
  );
  expect(event.payload.items.find((entry) => entry.id === item.id)?.reason).toBe(
    '판단 필요 — 보호 영역',
  );
});

test('E-5: +2 라인 드리프트는 앵커 단일 일치 → anchored + lineDelta 로 보고된다', async ({
  stack,
}) => {
  const appFile = join(stack.fixtureDir, 'src/App.tsx');
  const lines = readFileSync(appFile, 'utf8').split('\n');
  const snippet = 'React 19 + Tailwind v4 + shadcn/ui';
  expect(lines.filter((line) => line.includes(snippet))).toHaveLength(1);
  const snippetIndex = lines.findIndex((line) => line.includes(snippet));
  const headingIndex = lines
    .slice(0, snippetIndex + 1)
    .map((line, index) => ({ line, index }))
    .filter((entry) => entry.line.includes('<h1'))
    .at(-1)?.index;
  assert.ok(headingIndex !== undefined);
  const originalLine = headingIndex + 1;
  const shiftedLine = originalLine + 2;
  expect(shiftedLine).toBeLessThanOrEqual(lines.length);

  const { pick } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const target: ReactTarget = {
    fiberKey: pick.reactTarget.fiberKey,
    location: { file: 'src/App.tsx', line: shiftedLine, column: 1, source: 'debugSource' },
    componentChain: [],
    slotSelector: pick.reactTarget.slotSelector,
    scope: 'instance',
    fingerprint: {
      jsxTagHint: 'h1',
      staticClassTokens: ['text-3xl'],
      textSnippet: snippet,
    },
  };
  const draft = syntheticDraft({
    reactTarget: target,
    styleContext: pick.styleContext,
    pageUrl: stack.page.url(),
    tabId: stack.fixtureTabId,
    changes: [
      { property: 'color', before: null, beforeComputed: 'rgb(15, 23, 42)', after: 'rgb(2, 6, 23)' },
    ],
  });

  const item = (await stack.postDraft(draft)).changes[0];
  assert.ok(item !== undefined);
  expect(item.verification?.confidence).toBe('anchored');
  expect(item.verification?.matchCount).toBe(1);
  expect(item.verification?.resolvedLine).toBe(originalLine);
  expect(item.verification?.lineDelta).toBe(-2);

  const verdict = classifyChange(item, policyContext(stack));
  expect(verdict.action).toBe('apply');
  expect(verdict.lineDelta).toBe(-2);
});

test('E-9: Fixture 루트 밖 파일·비루프백 origin은 skip/미격리 대상이다(다른 루트 증명은 isolation)', async ({
  stack,
}) => {
  const outsideDir = await mkdtemp(join(tmpdir(), 'csspicker-e2e-outside-'));
  const outsideFile = join(outsideDir, 'outside.tsx');
  await writeFile(outsideFile, 'export const Outside = () => <div>outside</div>;\n', 'utf8');
  try {
    const { pick } = await createRealDraft(
      stack,
      stack.page.getByRole('button', { name: '구독하기' }),
    );
    const target: ReactTarget = {
      fiberKey: pick.reactTarget.fiberKey,
      location: { file: outsideFile, line: 1, column: 1, source: 'debugSource' },
      componentChain: [],
      slotSelector: pick.reactTarget.slotSelector,
      scope: 'instance',
    };
    const draft = syntheticDraft({
      reactTarget: target,
      styleContext: pick.styleContext,
      pageUrl: stack.page.url(),
      tabId: stack.fixtureTabId,
      changes: [
        { property: 'color', before: null, beforeComputed: 'rgb(0, 0, 0)', after: 'rgb(1, 1, 1)' },
      ],
    });
    const item = (await stack.postDraft(draft)).changes[0];
    assert.ok(item !== undefined);
    expect(item.verification?.reason).toBe('path-outside-project-root');
    expect((item.warnings ?? []).map((warning) => warning.code)).toContain('protected-area');

    // 비루프백 origin 항목은 "다른 workspaceRoot" 증명이 아니다(그 증명은 isolation.spec).
    // 여기서는 비로컬 origin 이 데몬 root 확정 불가로 claim 에서 제외되는지만 확인한다.
    const otherOriginDraft = syntheticDraft({
      reactTarget: target,
      styleContext: pick.styleContext,
      pageUrl: stack.page.url(),
      origin: 'https://example.com',
      tabId: stack.fixtureTabId,
      changes: [
        { property: 'color', before: null, beforeComputed: 'rgb(0, 0, 0)', after: 'rgb(2, 2, 2)' },
      ],
    });
    const otherOriginItem = (await stack.postDraft(otherOriginDraft)).changes[0];
    assert.ok(otherOriginItem !== undefined);
    expect(otherOriginItem.verification?.reason).toBe('non-local-origin');

    const verdict = classifyChange(item, policyContext(stack));
    expect(verdict.action).toBe('skip');
    // #1(보호 영역)이 #2(위치 검증 실패)보다 먼저 적용된다 — 두 사유 모두 정책상 skip.
    expect(['판단 필요 — 보호 영역', '위치 검증 실패 — path-outside-project-root']).toContain(
      verdict.reason,
    );

    // §6.6.5-1/-3(INT-20261204-014556) · AC-4(INT-20261206-011544) — 루트 밖 경로 항목은 workspaceRoot 유무와 무관하게 MCP 응답에서 제외된다.
    // 다른 루트 격리 증명은 isolation.spec 이 소유한다.
    const all = await stack.mcp.callTool<PendingResponse>('list_pending_changes', {});
    expect(all.changes.map((change) => change.id)).not.toContain(item.id);
    expect((all.warnings ?? []).map((warning) => warning.code)).toContain(
      'workspace-root-not-provided',
    );

    const scoped = await stack.mcp.callTool<PendingResponse>('list_pending_changes', {
      workspaceRoot: stack.workspaceRoot,
      claim: true,
    });
    expect(scoped.changes.map((change) => change.id)).not.toContain(otherOriginItem.id);
    // §6.6.5-1/-3(INT-20261204-014556) · AC-4(INT-20261206-011544) — 스코프 조회에서도 제외된다(아래 분기는 방어적 잔여 확인일 뿐이다).
    if (scoped.changes.some((change) => change.id === item.id)) {
      const returned = scoped.changes.find((change) => change.id === item.id);
      assert.ok(returned !== undefined);
      expect(classifyChange(returned, policyContext(stack)).action).toBe('skip');
    }
  } finally {
    await rm(outsideDir, { recursive: true, force: true });
  }
});

test('claim 잠금: DELETE 409 → release_changes → 재선점 성공', async ({ stack }) => {
  const { draft } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const id = (await stack.postDraft(draft)).changes[0]?.id;
  assert.ok(id !== undefined);

  const claimed = await stack.mcp.callTool<
    PendingResponse & Pick<McpListPendingResult, 'claimToken'>
  >('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  expect(claimed.changes.map((change) => change.id)).toContain(id);
  const { claimToken } = claimed;
  assert.ok(claimToken !== undefined, 'claim:true must return claimToken');
  await stack.ws.waitFor('change:claimed', (event) => event.payload.ids.includes(id));

  const renewed = await stack.mcp.callTool<RenewResponse>('renew_changes', {
    ids: [id],
    claimToken,
  });
  expect(renewed.renewedIds).toContain(id);
  expect(renewed.notFoundIds).toEqual([]);

  const deleted = await stack.deleteChange(id);
  expect(deleted.status).toBe(409);

  const released = await stack.mcp.callTool<ReleaseResponse>('release_changes', {
    ids: [id],
    claimToken,
  });
  expect(released.releasedIds).toContain(id);
  expect(released.notFoundIds).toEqual([]);
  await stack.ws.waitFor('change:released', (event) => event.payload.ids.includes(id));

  const second = await stack.mcp.callTool<ReleaseResponse>('release_changes', {
    ids: [id],
    claimToken,
  });
  expect(second.notFoundIds).toContain(id);

  const reclaimed = await stack.mcp.callTool<PendingResponse>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
    claim: true,
  });
  const reclaimedItem = reclaimed.changes.find((change) => change.id === id);
  assert.ok(reclaimedItem !== undefined);
  expect(reclaimedItem.status).toBe('claimed');
});
