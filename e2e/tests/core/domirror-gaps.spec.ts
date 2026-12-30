import assert from 'node:assert/strict';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  isDomMovePendingChange,
  isTextChangePendingChange,
  USER_DESIRED_VISUAL_RESULT_LABEL,
  type AppliedResponse,
  type McpListPendingResult,
  type PendingResponse,
  type ReactTarget,
  type ReleaseResponse,
  type RenewResponse,
} from '@csspicker/shared';
import { test, expect, type Stack } from '../../fixtures/stack';
import { createRealDraft } from '../../support/driver-flow';
import {
  classifyAll,
  classifyChange,
  REASON,
  resolvedKey,
  type PolicyContext,
  type PolicyVerdict,
} from '../../support/csspicker-policy';
import { buildDriverDraft, syntheticDraft } from '../../support/draft';
import { isInsideRoot } from '../../support/paths';

const policyContext = (stack: Stack): PolicyContext => ({
  workspaceRoot: stack.workspaceRoot,
  exists: (path) => existsSync(path),
  realpath: (path) => realpathSync(path),
});

const verdictFor = (verdicts: readonly PolicyVerdict[], id: string): PolicyVerdict => {
  const found = verdicts.find((verdict) => verdict.id === id);
  assert.ok(found !== undefined, `verdict missing for ${id}`);
  return found;
};

const listAndClassify = async (
  stack: Stack,
): Promise<{ all: McpListPendingResult; verdicts: PolicyVerdict[] }> => {
  const all = await stack.mcp.callTool<McpListPendingResult>('list_pending_changes', {
    workspaceRoot: stack.workspaceRoot,
  });
  return { all, verdicts: classifyAll(all.changes, policyContext(stack)) };
};

/** '구독하기' 버튼 실 드래프트 컨텍스트 — buildDriverDraft 용 base 와 syntheticDraft 래퍼를 함께 만든다. */
const subscribeDraftContext = async (stack: Stack) => {
  const { pick, editContext } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const base = {
    pick,
    editContext,
    pageUrl: stack.page.url(),
    tabId: stack.fixtureTabId,
  };
  const synthetic = (input: Pick<Parameters<typeof syntheticDraft>[0], 'changes' | 'rawCss'>) =>
    syntheticDraft({
      reactTarget: pick.reactTarget,
      styleContext: pick.styleContext,
      pageUrl: stack.page.url(),
      tabId: stack.fixtureTabId,
      ...input,
    });
  return { base, synthetic };
};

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

test('AC-4(011544): 보조 필드의 루트 밖 경로는 MCP 응답에서 strip 되고 항목은 정상 반환된다', async ({
  stack,
}) => {
  const outsideDir = await mkdtemp(join(tmpdir(), 'csspicker-e2e-aux-outside-'));
  const outsideFile = join(outsideDir, 'OutsideHelper.tsx');
  await writeFile(outsideFile, 'export const OutsideHelper = () => null;\n', 'utf8');
  try {
    const { pick } = await createRealDraft(
      stack,
      stack.page.getByRole('button', { name: '구독하기' }),
    );
    // 본 위치(reactTarget.location·verification)는 픽스처 루트 내부로 유지하고,
    // componentChain[].location(데몬이 보조 필드로 전달하는 경로성 필드)에만 루트 밖 경로를 섞는다.
    // definitionLocation 은 데몬이 클라이언트 입력을 폐기(stripDefinitionLocation)하므로 E2E 에서는 사용할 수 없다.
    const draft = syntheticDraft({
      reactTarget: {
        ...pick.reactTarget,
        componentChain: [
          ...pick.reactTarget.componentChain,
          {
            name: 'OutsideHelper',
            isUserCode: false,
            location: { file: outsideFile, line: 1, column: 1, source: 'debugSource' },
          },
          {
            name: 'RawFileHelper',
            isUserCode: false,
            // location.file 은 루트 내부로 두고 rawFile(보조 필드)에만 루트 밖 경로를 섞는다.
            location: {
              file: 'src/App.tsx',
              line: 1,
              column: 1,
              source: 'debugSource',
              rawFile: outsideFile,
            },
          },
        ],
      },
      styleContext: pick.styleContext,
      pageUrl: stack.page.url(),
      tabId: stack.fixtureTabId,
      changes: [
        { property: 'color', before: null, beforeComputed: 'rgb(0, 0, 0)', after: 'rgb(1, 1, 1)' },
      ],
    });

    const item = (await stack.postDraft(draft)).changes[0];
    assert.ok(item !== undefined);
    assert.ok(item.verification?.resolvedFile !== undefined);
    expect(isInsideRoot(stack.workspaceRoot, item.verification.resolvedFile)).toBe(true);
    // JSON.stringify 는 Windows 경로의 백슬래시를 이스케이프하므로 대조값도 같은 형태로 맞춘다(POSIX 무영향).
    const outsideFileJson = JSON.stringify(outsideFile).slice(1, -1);
    const outsideDirJson = JSON.stringify(outsideDir).slice(1, -1);
    // POST 응답(클라이언트 자신의 데이터)에는 원문 경로가 남아 있어야 아래 strip 단언이 의미를 갖는다.
    expect(JSON.stringify(item)).toContain(outsideFileJson);

    const all = await stack.mcp.callTool<PendingResponse>('list_pending_changes', {
      workspaceRoot: stack.workspaceRoot,
    });
    const returned = all.changes.find((change) => change.id === item.id);
    assert.ok(returned !== undefined, 'inside-root main location must still be returned');
    expect(JSON.stringify(returned)).not.toContain(outsideFileJson);
    expect(JSON.stringify(returned)).not.toContain(outsideDirJson);
    const outsideNode = returned.reactTarget.componentChain.find(
      (node) => node.name === 'OutsideHelper',
    );
    assert.ok(outsideNode !== undefined);
    expect(outsideNode.location).toBeUndefined();
    // rawFile 보조 필드도 루트 밖이면 strip 되고 location 본체(루트 내부)는 유지된다.
    const postedRawFileNode = item.reactTarget.componentChain.find(
      (node) => node.name === 'RawFileHelper',
    );
    assert.ok(postedRawFileNode !== undefined);
    expect(postedRawFileNode.location?.rawFile).toBe(outsideFile);
    const returnedRawFileNode = returned.reactTarget.componentChain.find(
      (node) => node.name === 'RawFileHelper',
    );
    assert.ok(returnedRawFileNode !== undefined);
    expect(returnedRawFileNode.location?.file).toBe('src/App.tsx');
    expect(returnedRawFileNode.location?.rawFile).toBeUndefined();
    expect(classifyChange(returned, policyContext(stack)).action).toBe('apply');
  } finally {
    await rm(outsideDir, { recursive: true, force: true });
  }
});

test('FR-7·FR-10(005538): 최신 styleRequest 단독이 이전 property 항목을 대체한다(#6)', async ({
  stack,
}) => {
  const styleRequest = '배경색을 토마토색으로 바꿔줘';
  const { base } = await subscribeDraftContext(stack);
  // 같은 resolved 위치에 property 변경 항목을 먼저 둬 #6 중복 그룹핑 경로를 실제로 태운다.
  const propertyItem = (await stack.postDraft(buildDriverDraft(base))).changes[0];
  const styleItem = (await stack.postDraft(buildDriverDraft({ ...base, styleRequest }))).changes[0];
  assert.ok(propertyItem !== undefined);
  assert.ok(styleItem !== undefined);
  assert.ok(!isDomMovePendingChange(styleItem) && !isTextChangePendingChange(styleItem));
  expect(styleItem.changes).toEqual([]);
  // #6 그룹핑이 실제로 같은 resolved 위치에서 일어나야 대체 판정을 검증할 수 있다.
  expect(resolvedKey(styleItem)).toBe(resolvedKey(propertyItem));

  const { all, verdicts: classified } = await listAndClassify(stack);
  const returned = all.changes.find((change) => change.id === styleItem.id);
  assert.ok(returned !== undefined);
  assert.ok(!isDomMovePendingChange(returned) && !isTextChangePendingChange(returned));
  expect(verdictFor(classified, styleItem.id).action).toBe('apply');
  const propertyVerdict = verdictFor(classified, propertyItem.id);
  expect(propertyVerdict.action).toBe('skip');
  expect(propertyVerdict.reason).toBe(REASON.duplicate);

  expect(returned.userDesiredVisualResult).toEqual({
    label: USER_DESIRED_VISUAL_RESULT_LABEL,
    text: styleRequest,
  });
  expect('styleRequest' in returned).toBe(false);

  const listed = await stack.mcp.client.listTools();
  const description =
    listed.tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
  expect(description).not.toContain(styleRequest);
});

test('#6 비대칭: 최신 property + 이전 styleRequest 단독은 둘 다 apply', async ({ stack }) => {
  const { base } = await subscribeDraftContext(stack);
  const styleItem = (await stack.postDraft(buildDriverDraft({ ...base, styleRequest: '글자를 키워줘' })))
    .changes[0];
  const propertyItem = (await stack.postDraft(buildDriverDraft(base))).changes[0];
  assert.ok(styleItem !== undefined);
  assert.ok(propertyItem !== undefined);

  const { verdicts } = await listAndClassify(stack);
  expect(verdictFor(verdicts, styleItem.id).action).toBe('apply');
  expect(verdictFor(verdicts, propertyItem.id).action).toBe('apply');
  expect(verdicts.some((verdict) => verdict.reason === REASON.duplicate)).toBe(false);
  expect(verdicts.some((verdict) => verdict.reason === REASON.partialDuplicate)).toBe(false);
});

test('#6: 동일 위치 styleRequest 단독 2건은 최신만 apply', async ({ stack }) => {
  const { base } = await subscribeDraftContext(stack);
  const older = (await stack.postDraft(buildDriverDraft({ ...base, styleRequest: 'A' }))).changes[0];
  const latest = (await stack.postDraft(buildDriverDraft({ ...base, styleRequest: 'B' }))).changes[0];
  assert.ok(older !== undefined);
  assert.ok(latest !== undefined);
  assert.ok(!isDomMovePendingChange(older) && !isTextChangePendingChange(older));
  assert.ok(!isDomMovePendingChange(latest) && !isTextChangePendingChange(latest));
  expect(resolvedKey(older)).toBe(resolvedKey(latest));

  const { verdicts } = await listAndClassify(stack);
  expect(verdictFor(verdicts, latest.id).action).toBe('apply');
  const olderVerdict = verdictFor(verdicts, older.id);
  expect(olderVerdict.action).toBe('skip');
  expect(olderVerdict.reason).toBe(REASON.duplicate);
});

test('#6: 동일 위치·동일 property 2건은 최신 apply·이전 중복', async ({ stack }) => {
  const { base } = await subscribeDraftContext(stack);
  const older = (await stack.postDraft(buildDriverDraft({ ...base, after: 'rgb(1, 1, 1)' })))
    .changes[0];
  const latest = (await stack.postDraft(buildDriverDraft({ ...base, after: 'rgb(2, 2, 2)' })))
    .changes[0];
  assert.ok(older !== undefined);
  assert.ok(latest !== undefined);
  assert.ok(!isDomMovePendingChange(older) && !isTextChangePendingChange(older));
  assert.ok(!isDomMovePendingChange(latest) && !isTextChangePendingChange(latest));
  expect(resolvedKey(older)).toBe(resolvedKey(latest));
  expect(latest.changes[0]?.property).toBe(older.changes[0]?.property);

  const { verdicts } = await listAndClassify(stack);
  expect(verdictFor(verdicts, latest.id).action).toBe('apply');
  const olderVerdict = verdictFor(verdicts, older.id);
  expect(olderVerdict.action).toBe('skip');
  expect(olderVerdict.reason).toBe(REASON.duplicate);
});

test('#6: 전 속성 대체 — 이전 [color] + 최신 [color, background-color]', async ({ stack }) => {
  const { synthetic } = await subscribeDraftContext(stack);
  const older = (
    await stack.postDraft(
      synthetic({
        changes: [
        { property: 'color', before: null, beforeComputed: 'rgb(15, 23, 42)', after: 'rgb(1, 1, 1)' },
        ],
      }),
    )
  ).changes[0];
  const latest = (
    await stack.postDraft(
      synthetic({
        changes: [
        { property: 'color', before: null, beforeComputed: 'rgb(15, 23, 42)', after: 'rgb(2, 2, 2)' },
        {
          property: 'background-color',
          before: null,
          beforeComputed: 'rgb(255, 255, 255)',
          after: 'rgb(3, 3, 3)',
        },
        ],
      }),
    )
  ).changes[0];
  assert.ok(older !== undefined);
  assert.ok(latest !== undefined);
  assert.ok(!isDomMovePendingChange(older) && !isTextChangePendingChange(older));
  assert.ok(!isDomMovePendingChange(latest) && !isTextChangePendingChange(latest));
  expect(resolvedKey(older)).toBe(resolvedKey(latest));

  const { verdicts } = await listAndClassify(stack);
  expect(verdictFor(verdicts, latest.id).action).toBe('apply');
  const olderVerdict = verdictFor(verdicts, older.id);
  expect(olderVerdict.action).toBe('skip');
  expect(olderVerdict.reason).toBe(REASON.duplicate);
});

test('#6: 부분 중복 — 이전 [color, background-color] + 최신 [color]', async ({ stack }) => {
  const { synthetic } = await subscribeDraftContext(stack);
  const older = (
    await stack.postDraft(
      synthetic({
        changes: [
        { property: 'color', before: null, beforeComputed: 'rgb(15, 23, 42)', after: 'rgb(1, 1, 1)' },
        {
          property: 'background-color',
          before: null,
          beforeComputed: 'rgb(255, 255, 255)',
          after: 'rgb(2, 2, 2)',
        },
        ],
      }),
    )
  ).changes[0];
  const latest = (
    await stack.postDraft(
      synthetic({
        changes: [
        { property: 'color', before: null, beforeComputed: 'rgb(15, 23, 42)', after: 'rgb(3, 3, 3)' },
        ],
      }),
    )
  ).changes[0];
  assert.ok(older !== undefined);
  assert.ok(latest !== undefined);
  assert.ok(!isDomMovePendingChange(older) && !isTextChangePendingChange(older));
  assert.ok(!isDomMovePendingChange(latest) && !isTextChangePendingChange(latest));
  expect(resolvedKey(older)).toBe(resolvedKey(latest));

  const { verdicts } = await listAndClassify(stack);
  expect(verdictFor(verdicts, latest.id).action).toBe('apply');
  const olderVerdict = verdictFor(verdicts, older.id);
  expect(olderVerdict.action).toBe('skip');
  expect(olderVerdict.reason).toBe(REASON.partialDuplicate);
});

test('#6: rawCss 단독 2건 동일 위치는 중복 규칙 미적용', async ({ stack }) => {
  const { synthetic } = await subscribeDraftContext(stack);
  const older = (await stack.postDraft(synthetic({ changes: [], rawCss: 'padding: 4px;' }))).changes[0];
  const latest = (await stack.postDraft(synthetic({ changes: [], rawCss: 'padding: 8px;' }))).changes[0];
  assert.ok(older !== undefined);
  assert.ok(latest !== undefined);
  assert.ok(!isDomMovePendingChange(older) && !isTextChangePendingChange(older));
  assert.ok(!isDomMovePendingChange(latest) && !isTextChangePendingChange(latest));
  expect(resolvedKey(older)).toBe(resolvedKey(latest));
  expect((older.warnings ?? []).map((warning) => warning.code)).toEqual([]);
  expect((latest.warnings ?? []).map((warning) => warning.code)).toEqual([]);

  const { verdicts } = await listAndClassify(stack);
  expect(verdictFor(verdicts, older.id).action).toBe('apply');
  expect(verdictFor(verdicts, latest.id).action).toBe('apply');
  expect(verdicts.some((verdict) => verdict.reason === REASON.duplicate)).toBe(false);
  expect(verdicts.some((verdict) => verdict.reason === REASON.partialDuplicate)).toBe(false);
});

test('#6: 위치가 다르면 property가 같아도 둘 다 apply', async ({ stack }) => {
  const first = (
    await createRealDraft(stack, stack.page.getByRole('button', { name: '구독하기' }), {
      property: 'color',
    })
  ).draft;
  const second = (
    await createRealDraft(stack, stack.page.locator('#root').getByRole('heading', { level: 1 }), {
      property: 'color',
    })
  ).draft;
  const firstItem = (await stack.postDraft(first)).changes[0];
  const secondItem = (await stack.postDraft(second)).changes[0];
  assert.ok(firstItem !== undefined);
  assert.ok(secondItem !== undefined);
  assert.ok(!isDomMovePendingChange(firstItem) && !isTextChangePendingChange(firstItem));
  assert.ok(!isDomMovePendingChange(secondItem) && !isTextChangePendingChange(secondItem));
  expect(firstItem.changes[0]?.property).toBe('color');
  expect(secondItem.changes[0]?.property).toBe('color');
  expect(resolvedKey(firstItem)).not.toBe(resolvedKey(secondItem));

  const { verdicts } = await listAndClassify(stack);
  expect(verdictFor(verdicts, firstItem.id).action).toBe('apply');
  expect(verdictFor(verdicts, secondItem.id).action).toBe('apply');
});

test('FR-10(005538): 혼합 드래프트(changes + styleRequest)가 두 필드를 함께 전달한다', async ({
  stack,
}) => {
  const styleRequest = '여백을 조금 늘려줘';
  const { pick, editContext } = await createRealDraft(
    stack,
    stack.page.getByRole('button', { name: '구독하기' }),
  );
  const draft = buildDriverDraft({
    pick,
    editContext,
    pageUrl: stack.page.url(),
    tabId: stack.fixtureTabId,
    styleRequest,
    mixedWithChanges: true,
  });
  const posted = (await stack.postDraft(draft)).changes[0];
  assert.ok(posted !== undefined);
  assert.ok(!isDomMovePendingChange(posted) && !isTextChangePendingChange(posted));
  expect(posted.changes).toHaveLength(1);
  expect(posted.styleRequest).toBe(styleRequest);

  const { all, verdicts } = await listAndClassify(stack);
  const returned = all.changes.find((change) => change.id === posted.id);
  assert.ok(returned !== undefined);
  assert.ok(!isDomMovePendingChange(returned) && !isTextChangePendingChange(returned));
  expect(returned.userDesiredVisualResult?.text).toBe(styleRequest);
  expect(verdictFor(verdicts, posted.id).action).toBe('apply');
});
