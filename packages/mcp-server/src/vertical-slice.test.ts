import { mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AppliedResponseSchema,
  DEFAULT_PORT,
  GetChangesResponseSchema,
  McpListPendingResultSchema,
  PendingResponseSchema,
  PostChangesResponseSchema,
  ReleaseResponseSchema,
  RUNTIME_DIR_NAME,
  RUNTIME_FILE_NAME,
  type PendingChange,
  type PendingChangeDraftInput,
} from '@csspicker/shared';
import {
  getFreePort,
  startTestDaemon,
  type TestDaemon,
  type WsClient,
} from '../../daemon/src/testing/daemon-harness.js';
import { draftInput } from '../../daemon/src/testing/fixtures.js';
import { DAEMON_START_HINT } from './errors.js';
import { createLogger } from './logger.js';
import { createCssPickerMcpServer } from './server.js';
import { ZLOOM_WORKFLOW_HINT } from './zloom-detector.js';
import {
  FAKE_TOKEN,
  connectClient,
  createTempHome,
  removeTempHome,
  toolError,
  writePairingToken,
  writeRuntimeJson,
  type ConnectedClient,
} from './testing/mcp-test-utils.js';

// plan Step 8 · AC-12 — 데몬(HTTP·WS) ↔ MCP 수직 슬라이스. 임시 홈·동적 포트만 사용(실제 ~ · 19520 미사용).
const BUTTON_TSX = [
  'export function Button() {',
  '  return (',
  '    <div>',
  '      <button className="btn">Save</button>',
  '    </div>',
  '  );',
  '}',
  '',
].join('\n');

const ORIGIN_A = 'http://localhost:3000';
const ORIGIN_B = 'http://localhost:5173';

describe('vertical slice: daemon ↔ extension(ws) ↔ MCP (AC-12)', () => {
  let home: string | undefined;
  let daemon: TestDaemon | undefined;
  let ws: WsClient | undefined;
  let mcp: ConnectedClient | undefined;

  afterEach(async () => {
    ws?.close();
    ws = undefined;
    await mcp?.close();
    mcp = undefined;
    await daemon?.stop();
    daemon = undefined;
    if (home !== undefined) {
      removeTempHome(home);
      home = undefined;
    }
  });

  const makeProject = (base: string, name: string): string => {
    const root = join(base, name);
    mkdirSync(join(root, 'src', 'components'), { recursive: true });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name }));
    writeFileSync(join(root, 'src', 'components', 'Button.tsx'), BUTTON_TSX);
    return root;
  };

  const item = (origin: string): PendingChangeDraftInput => {
    const input = draftInput({ origin, pageUrl: `${origin}/` });
    return {
      ...input,
      reactTarget: {
        ...input.reactTarget,
        location: { file: 'src/components/Button.tsx', line: 4, column: 7, source: 'debugSource' },
      },
    };
  };

  const post = async (d: TestDaemon, items: unknown[]): Promise<PendingChange[]> => {
    const res = await d.json('POST', '/changes', { items });
    expect(res.status).toBe(200);
    return PostChangesResponseSchema.parse(res.json()).changes;
  };

  it('posts over HTTP, claims/applies/skips via MCP, streams WS events, then reports daemon errors', async () => {
    home = realpathSync(createTempHome());
    const projects = join(home, 'projects');
    const projectA = makeProject(projects, 'project-a');
    const projectB = makeProject(projects, 'project-b');

    // 1) 임시 홈 · 동적 포트 데몬 + runtime.json 0600
    daemon = await startTestDaemon({ homeDir: home });
    const { token } = daemon.handle;
    expect(daemon.handle.port).not.toBe(DEFAULT_PORT);
    const runtimePath = join(home, RUNTIME_DIR_NAME, RUNTIME_FILE_NAME);
    expect(statSync(runtimePath).mode & 0o777).toBe(0o600);

    const mcpLogs: string[] = [];
    mcp = await connectClient(
      createCssPickerMcpServer({
        homeDir: home,
        logger: createLogger({ sink: (line) => mcpLogs.push(line) }),
      }),
    );

    // 2) Extension 역할 WS 클라이언트(서브프로토콜 토큰 + chrome-extension:// Origin)
    ws = await daemon.connectWs();

    // 3) raw HTTP POST /changes — Origin ↔ projectRoot 수동 바인딩(절대경로)
    for (const [origin, projectRoot] of [
      [ORIGIN_A, projectA],
      [ORIGIN_B, projectB],
    ] as const) {
      expect((await daemon.json('PUT', '/project-roots', { origin, projectRoot })).status).toBe(
        200,
      );
    }
    const [a, b, c] = await post(daemon, [item(ORIGIN_A), item(ORIGIN_A), item(ORIGIN_A)]);
    const [other] = await post(daemon, [item(ORIGIN_B)]);
    expect(a?.verification).toMatchObject({
      projectRoot: projectA,
      rootResolutionSource: 'manual-binding',
      confidence: 'exact',
      resolvedRelativeFile: 'src/components/Button.tsx',
    });
    expect(other?.verification).toMatchObject({ projectRoot: projectB });

    // 4) MCP list_pending_changes({ workspaceRoot, claim }) → project A 만 claimed + change:claimed
    const listed = await mcp.call('list_pending_changes', { workspaceRoot: projectA, claim: true });
    expect(listed.isError).toBeFalsy();
    const pending = PendingResponseSchema.parse(listed.structuredContent);
    expect(pending.changes.map((change) => [change.id, change.status])).toEqual([
      [a!.id, 'claimed'],
      [b!.id, 'claimed'],
      [c!.id, 'claimed'],
    ]);
    expect(pending.warnings).toBeUndefined();
    const { claimToken } = McpListPendingResultSchema.parse(listed.structuredContent);
    expect(claimToken).toMatch(/^[0-9a-f]{64}$/);
    const claimed = await ws.waitFor((event) => event.type === 'change:claimed');
    expect(claimed.type === 'change:claimed' ? [...claimed.payload.ids].sort() : []).toEqual(
      [a!.id, b!.id, c!.id].sort(),
    );

    // 5) mark_changes_applied → change:applied · change:skipped(reason)
    const reason = 'manual-review: style system requires a human decision';
    const marked = await mcp.call('mark_changes_applied', {
      ids: [a!.id],
      skipped: [{ id: b!.id, reason }],
      claimToken,
    });
    expect(AppliedResponseSchema.parse(marked.structuredContent)).toEqual({
      appliedIds: [a!.id],
      skippedIds: [b!.id],
      notFoundIds: [],
    });
    const applied = await ws.waitFor((event) => event.type === 'change:applied');
    expect(applied.type === 'change:applied' ? applied.payload.ids : []).toContain(a!.id);
    const skipped = await ws.waitFor((event) => event.type === 'change:skipped');
    expect(skipped.type === 'change:skipped' ? skipped.payload.items : []).toContainEqual(
      expect.objectContaining({ id: b!.id, reason }),
    );

    // 6) release_changes — 선점(claimed) 해제 → pending + change:released, 재호출은 멱등(notFoundIds)
    const released = await mcp.call('release_changes', { ids: [c!.id], claimToken });
    expect(ReleaseResponseSchema.parse(released.structuredContent)).toEqual({
      releasedIds: [c!.id],
      notFoundIds: [],
    });
    const releasedEvent = await ws.waitFor((event) => event.type === 'change:released');
    expect(releasedEvent.type === 'change:released' ? releasedEvent.payload.ids : []).toContain(
      c!.id,
    );
    const releasedAgain = await mcp.call('release_changes', { ids: [c!.id] });
    expect(ReleaseResponseSchema.parse(releasedAgain.structuredContent)).toEqual({
      releasedIds: [],
      notFoundIds: [c!.id],
    });

    // 7) mark_changes_applied 재호출도 멱등 — 이미 종결된 id 는 notFoundIds
    const reapplied = await mcp.call('mark_changes_applied', { ids: [a!.id] });
    expect(AppliedResponseSchema.parse(reapplied.structuredContent)).toEqual({
      appliedIds: [],
      skippedIds: [],
      notFoundIds: [a!.id],
    });

    // workspaceRoot 격리: project B 항목은 끝까지 pending
    const status = GetChangesResponseSchema.parse(
      (
        await daemon.request({ path: `/changes?ids=${a!.id},${b!.id},${c!.id},${other!.id}` })
      ).json(),
    );
    expect(status.changes.map((change) => [change.id, change.status])).toEqual([
      [a!.id, 'applied'],
      [b!.id, 'skipped'],
      [c!.id, 'pending'],
      [other!.id, 'pending'],
    ]);

    // 토큰은 데몬·MCP 로그 어디에도 남지 않는다
    for (const line of [...daemon.logs, ...mcpLogs]) {
      expect(line).not.toContain(token);
    }

    // 8) close() 후 MCP → daemon-not-running (runtime.json 제거)
    ws.close();
    ws = undefined;
    await daemon.stop();
    daemon = undefined;
    const notRunning = await mcp.call('list_pending_changes', { workspaceRoot: projectA });
    expect(toolError(notRunning)).toMatchObject({
      code: 'daemon-not-running',
      hint: DAEMON_START_HINT,
    });

    // 닫힌 포트를 가리키는 runtime.json 수동 작성 → daemon-unreachable
    writeRuntimeJson(home, { pid: process.pid, port: await getFreePort(), version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const unreachable = await mcp.call('list_pending_changes', { workspaceRoot: projectA });
    expect(toolError(unreachable)).toMatchObject({
      code: 'daemon-unreachable',
      hint: DAEMON_START_HINT,
    });
  });

  it('detects zLoom project, exposes workflowHint, and closes via mark_changes_applied skipped intent:<INT-ID> (INT-20261231-155156)', async () => {
    home = realpathSync(createTempHome());
    const zloomProject = makeProject(join(home, 'projects'), 'zloom-app');
    mkdirSync(join(zloomProject, '.zloom'), { recursive: true });
    writeFileSync(join(zloomProject, '.zloom', 'config.json'), JSON.stringify({ enabled: true }));

    daemon = await startTestDaemon({ homeDir: home });
    mcp = await connectClient(createCssPickerMcpServer({ homeDir: home }));
    ws = await daemon.connectWs();

    expect(
      (await daemon.json('PUT', '/project-roots', { origin: ORIGIN_A, projectRoot: zloomProject }))
        .status,
    ).toBe(200);
    const [pendingItem] = await post(daemon, [item(ORIGIN_A)]);

    const listed = await mcp.call('list_pending_changes', {
      workspaceRoot: zloomProject,
      claim: true,
    });
    expect(listed.isError).toBeFalsy();
    const parsed = McpListPendingResultSchema.parse(listed.structuredContent);
    expect(parsed.changes).toHaveLength(1);
    expect(parsed.workflowHint).toEqual(ZLOOM_WORKFLOW_HINT);
    expect(parsed.claimToken).toMatch(/^[0-9a-f]{64}$/);
    await ws.waitFor((event) => event.type === 'change:claimed');

    const intentReason = 'intent:INT-20261231-155156';
    const closed = await mcp.call('mark_changes_applied', {
      ids: [],
      skipped: [{ id: pendingItem!.id, reason: intentReason }],
      claimToken: parsed.claimToken,
    });
    expect(closed.isError).toBeFalsy();
    expect(AppliedResponseSchema.parse(closed.structuredContent)).toEqual({
      appliedIds: [],
      skippedIds: [pendingItem!.id],
      notFoundIds: [],
    });

    const skippedEvent = await ws.waitFor((event) => event.type === 'change:skipped');
    expect(skippedEvent.type === 'change:skipped' ? skippedEvent.payload.items : []).toContainEqual(
      expect.objectContaining({ id: pendingItem!.id, reason: intentReason }),
    );
  });
});
