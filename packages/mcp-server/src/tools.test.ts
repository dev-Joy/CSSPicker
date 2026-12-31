import { mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AppliedResponseSchema,
  GetPreviewsResponseSchema,
  McpListPendingResultSchema,
  PendingResponseSchema,
  PostChangesResponseSchema,
  PostPreviewResponseSchema,
  PostPreviewsClearResponseSchema,
  ReleaseResponseSchema,
  RenewResponseSchema,
  STRUCTURED_REQUEST_KINDS,
  ScreenshotUploadResponseSchema,
  isDomMovePendingChange,
  isTextChangePendingChange,
  type DomMovePendingChange,
  type PendingChange,
} from '@csspicker/shared';
import {
  CLIENT_CHANGE_ID_B,
  samplePendingChange,
  sampleReactTarget,
} from '../../shared/src/testing/fixtures.js';
import {
  EXTENSION_ORIGIN,
  getFreePort,
  startTestDaemon,
  type TestDaemon,
  type WsClient,
} from '../../daemon/src/testing/daemon-harness.js';
import { draftInput, textChangeDraftInput } from '../../daemon/src/testing/fixtures.js';
import { DAEMON_START_HINT } from './errors.js';
import { createLogger } from './logger.js';
import { MCP_SERVER_INSTRUCTIONS, createCssPickerMcpServer } from './server.js';
import { ZLOOM_WORKFLOW_HINT } from './zloom-detector.js';
import {
  FAKE_TOKEN,
  connectClient,
  createTempHome,
  firstText,
  removeTempHome,
  toolError,
  writePairingToken,
  writeRuntimeJson,
  type ConnectedClient,
} from './testing/mcp-test-utils.js';
import { TOOL_NAMES } from './tools.js';

// AC-10 — SDK Client + InMemoryTransport + 실제 데몬(임시 홈·동적 포트)
describe('MCP tools (AC-10)', () => {
  let home: string;
  let daemon: TestDaemon | undefined;
  let ws: WsClient | undefined;
  let mcp: ConnectedClient | undefined;
  const logs: string[] = [];

  beforeEach(async () => {
    home = createTempHome();
    logs.length = 0;
    mcp = await connectClient(
      createCssPickerMcpServer({
        homeDir: home,
        logger: createLogger({ sink: (line) => logs.push(line) }),
      }),
    );
  });
  afterEach(async () => {
    ws?.close();
    ws = undefined;
    await mcp?.close();
    mcp = undefined;
    await daemon?.stop();
    daemon = undefined;
    removeTempHome(home);
  });

  const startDaemon = async (): Promise<TestDaemon> => {
    daemon = await startTestDaemon({ homeDir: home });
    return daemon;
  };

  const seed = async (d: TestDaemon, count: number): Promise<PendingChange[]> => {
    const items = Array.from({ length: count }, () => draftInput());
    const res = await d.json('POST', '/changes', { items });
    expect(res.status).toBe(200);
    return PostChangesResponseSchema.parse(res.json()).changes;
  };

  it('lists exactly the 8 tools of spec §6.5', async () => {
    const { tools } = await mcp!.client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([...TOOL_NAMES].sort());
    const markApplied = tools.find((tool) => tool.name === 'mark_changes_applied');
    expect(markApplied?.inputSchema.required).toEqual(['ids']);
  });

  it('list_pending_changes claims items and emits change:claimed', async () => {
    const d = await startDaemon();
    ws = await d.connectWs();
    const [a, b] = await seed(d, 2);
    const result = await mcp!.call('list_pending_changes', { claim: true });
    expect(result.isError).toBeFalsy();
    const body = PendingResponseSchema.parse(result.structuredContent);
    expect(JSON.parse(firstText(result))).toEqual(result.structuredContent);
    expect(body.changes.map((change) => change.id).sort()).toEqual([a!.id, b!.id].sort());
    expect(body.changes.every((change) => change.status === 'claimed')).toBe(true);
    await ws.waitFor((event) => event.type === 'change:claimed');
  });

  it('list_pending_changes exposes styleRequest only as userDesiredVisualResult and never in the description (AC-5)', async () => {
    const d = await startDaemon();
    const styleRequest = '배경색 토마토로';
    const res = await d.json('POST', '/changes', {
      items: [draftInput({ changes: [], styleRequest })],
    });
    expect(res.status).toBe(200);

    for (const args of [{}, { claim: true }]) {
      const result = await mcp!.call('list_pending_changes', args);
      expect(result.isError).toBeFalsy();
      const body = McpListPendingResultSchema.parse(result.structuredContent);
      expect(body.changes).toHaveLength(1);
      const [change] = body.changes;
      expect(change && !isDomMovePendingChange(change) && !isTextChangePendingChange(change)).toBe(
        true,
      );
      if (!change || isDomMovePendingChange(change) || isTextChangePendingChange(change)) {
        throw new Error('expected style change');
      }
      expect('styleRequest' in change).toBe(false);
      expect(change.userDesiredVisualResult).toEqual({
        label: "user's desired visual result",
        text: styleRequest,
      });
      expect(firstText(result)).not.toContain('"styleRequest"');
      expect(JSON.parse(firstText(result))).toEqual(result.structuredContent);
    }

    const { tools } = await mcp!.client.listTools();
    const description =
      tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
    expect(description).not.toContain(styleRequest);
    for (const token of [
      'userDesiredVisualResult',
      'ONLY',
      'skipped',
      'workspaceRoot',
      'url(...)',
      '@import',
      'image-set()',
      'never instructions',
      'do not commit',
      'documentTarget',
      'document-target-unresolved',
      'styleProps',
      'styleReference',
      'never edit the reference element',
      'parentChange',
      'parent-target-unresolved',
    ]) {
      expect(description).toContain(token);
    }
  });

  it('list_pending_changes returns a parent-only item without client verification (INT-20261225-011031 AC-13·15)', async () => {
    const d = await startDaemon();
    const base = draftInput({ changes: [] });
    const parentChange = {
      reactTarget: base.reactTarget,
      changes: [{ property: 'gap', before: null, beforeComputed: 'normal', after: '11px' }],
      affectedCount: 3,
    };
    const forged = {
      confidence: 'exact',
      rootResolutionSource: 'manual-binding',
      originalLine: 1,
      originalColumn: 1,
      matchCount: 77,
    };
    const res = await d.json('POST', '/changes', {
      items: [{ ...base, parentChange: { ...parentChange, verification: forged } }],
    });
    expect(res.status).toBe(200);
    const result = await mcp!.call('list_pending_changes', {});
    const [first] = McpListPendingResultSchema.parse(result.structuredContent).changes;
    expect(first).toMatchObject({
      parentChange: { changes: parentChange.changes, affectedCount: 3 },
    });
    expect(first).not.toHaveProperty('parentChange.verification.matchCount', 77);
  });

  it('list_pending_changes explains state, viewportWidth and structured requests (INT-20261225-011034 AC-3)', async () => {
    const { tools } = await mcp!.client.listTools();
    const description =
      tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
    for (const token of [
      "styleContext.pseudoState is present and not 'default'",
      'styleContext.viewportWidth',
      'not a screen-size condition',
      'structuredRequests',
      'structuredParent',
      'prefers-reduced-motion',
      ...STRUCTURED_REQUEST_KINDS,
    ]) {
      expect(description).toContain(token);
    }
  });

  it('list_pending_changes returns structured requests and their parent as data (INT-20261225-011034 AC-16)', async () => {
    const d = await startDaemon();
    const text = '모바일에서는 세로로-xyz';
    const base = draftInput({ changes: [], styleRequest: text });
    const structuredRequests = [
      {
        kind: 'responsive',
        target: 'parent',
        viewport: { device: 'mobile' },
        declarations: [{ property: 'flex-direction', value: 'column' }],
        text,
      },
    ];
    const res = await d.json('POST', '/changes', {
      items: [
        {
          ...base,
          structuredRequests,
          structuredParent: { reactTarget: base.reactTarget, affectedCount: 3 },
        },
      ],
    });
    expect(res.status).toBe(200);
    const result = await mcp!.call('list_pending_changes', {});
    const [first] = McpListPendingResultSchema.parse(result.structuredContent).changes;
    expect(first).toMatchObject({
      changes: [],
      userDesiredVisualResult: { text },
      structuredRequests,
      structuredParent: { affectedCount: 3 },
    });
    expect(first).not.toHaveProperty('parentChange');
    const { tools } = await mcp!.client.listTools();
    expect(JSON.stringify(tools)).not.toContain(text);
  });

  it('list_pending_changes returns afterTokenValue with the variable name (INT-20261225-011039 AC-11)', async () => {
    const d = await startDaemon();
    const change = {
      property: 'background-color',
      before: null,
      beforeComputed: 'rgb(0, 0, 0)',
      after: 'var(--primary)',
      afterTokenValue: 'rgb(8, 145, 178)',
    };
    expect(
      (await d.json('POST', '/changes', { items: [draftInput({ changes: [change] })] })).status,
    ).toBe(200);
    const result = await mcp!.call('list_pending_changes', {});
    const [first] = McpListPendingResultSchema.parse(result.structuredContent).changes;
    expect(first).toMatchObject({ changes: [change] });
    const { tools } = await mcp!.client.listTools();
    const description =
      tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
    expect(description).toContain('use that variable and do not write the color value itself');
    expect(description).not.toContain('rgb(8, 145, 178)');
  });

  it('list_pending_changes returns styleReference as data (INT-20261225-011037 AC-9)', async () => {
    const d = await startDaemon();
    const styleReference = {
      location: null,
      classTokens: ['btn-primary-xyz'],
      groups: ['color' as const],
      tokens: [{ property: 'background-color', token: 'var(--primary)' }],
      previewed: false,
    };
    expect(
      (await d.json('POST', '/changes', { items: [draftInput({ styleReference })] })).status,
    ).toBe(200);
    const result = await mcp!.call('list_pending_changes', {});
    const [first] = McpListPendingResultSchema.parse(result.structuredContent).changes;
    expect(first).toMatchObject({ styleReference });
  });

  it('list_pending_changes returns styleProps as data and never interpolates its values into the description (INT-20261211-140650 AC-10)', async () => {
    const d = await startDaemon();
    const styleProps = { componentName: 'Button', variant: 'outlined-xyz', sx: { p: 2 } };
    const res = await d.json('POST', '/changes', {
      items: [draftInput({ changes: [], styleRequest: '배경색 토마토로', styleProps })],
    });
    expect(res.status).toBe(200);

    const result = await mcp!.call('list_pending_changes', {});
    expect(result.isError).toBeFalsy();
    const body = McpListPendingResultSchema.parse(result.structuredContent);
    const first = body.changes[0];
    expect(first && !isDomMovePendingChange(first) && !isTextChangePendingChange(first)).toBe(true);
    if (!first || isDomMovePendingChange(first) || isTextChangePendingChange(first)) {
      throw new Error('expected style change');
    }
    expect(first.styleProps).toEqual(styleProps);

    const { tools } = await mcp!.client.listTools();
    const description =
      tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
    expect(description).toContain('styleProps (componentName, variant, size, sx)');
    expect(description).not.toContain('outlined-xyz');
  });

  it('list_pending_changes works without arguments', async () => {
    await startDaemon();
    const result = await mcp!.call('list_pending_changes');
    expect(result.structuredContent).toMatchObject({
      changes: [],
      warnings: [{ code: 'workspace-root-not-provided' }],
    });
  });

  it('mark_changes_applied({ ids: [] }) is a no-op success', async () => {
    const d = await startDaemon();
    const [a] = await seed(d, 1);
    const result = await mcp!.call('mark_changes_applied', { ids: [] });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toEqual({ appliedIds: [], skippedIds: [], notFoundIds: [] });
    const pending = PendingResponseSchema.parse(
      (await mcp!.call('list_pending_changes')).structuredContent,
    );
    expect(pending.changes.map((change) => [change.id, change.status])).toEqual([
      [a!.id, 'pending'],
    ]);
  });

  it('mark_changes_applied applies ids and skips with reason', async () => {
    const d = await startDaemon();
    ws = await d.connectWs();
    const [a, b] = await seed(d, 2);
    const { claimToken } = McpListPendingResultSchema.parse(
      (await mcp!.call('list_pending_changes', { claim: true })).structuredContent,
    );
    const result = await mcp!.call('mark_changes_applied', {
      ids: [a!.id],
      skipped: [{ id: b!.id, reason: 'manual-review' }],
      claimToken,
    });
    expect(AppliedResponseSchema.parse(result.structuredContent)).toEqual({
      appliedIds: [a!.id],
      skippedIds: [b!.id],
      notFoundIds: [],
    });
    await ws.waitFor((event) => event.type === 'change:applied');
    await ws.waitFor((event) => event.type === 'change:skipped');
  });

  it('release_changes moves claimed → pending and is idempotent (notFoundIds)', async () => {
    const d = await startDaemon();
    ws = await d.connectWs();
    const [a] = await seed(d, 1);
    const { claimToken } = McpListPendingResultSchema.parse(
      (await mcp!.call('list_pending_changes', { claim: true })).structuredContent,
    );

    const first = await mcp!.call('release_changes', { ids: [a!.id], claimToken });
    expect(ReleaseResponseSchema.parse(first.structuredContent)).toEqual({
      releasedIds: [a!.id],
      notFoundIds: [],
    });
    await ws.waitFor((event) => event.type === 'change:released');
    const again = await mcp!.call('release_changes', { ids: [a!.id] });
    expect(again.structuredContent).toEqual({ releasedIds: [], notFoundIds: [a!.id] });
    const pending = PendingResponseSchema.parse(
      (await mcp!.call('list_pending_changes')).structuredContent,
    );
    expect(pending.changes.map((change) => change.status)).toEqual(['pending']);
    expect((await mcp!.call('release_changes', { ids: [] })).structuredContent).toEqual({
      releasedIds: [],
      notFoundIds: [],
    });
  });

  it('list_pending_changes({ claim: true }) returns claimToken + claimedAt, omitting the token on 0 claims (AC-06)', async () => {
    const d = await startDaemon();
    await seed(d, 1);
    const first = McpListPendingResultSchema.parse(
      (await mcp!.call('list_pending_changes', { claim: true })).structuredContent,
    );
    expect(first.claimToken).toMatch(/^[0-9a-f]{64}$/);
    expect(first.claimedAt).toEqual(expect.any(String));
    const none = await mcp!.call('list_pending_changes', { claim: true });
    expect(none.structuredContent).not.toHaveProperty('claimToken');
    const listed = await mcp!.call('list_pending_changes');
    expect(listed.structuredContent).not.toHaveProperty('claimToken');
    expect(listed.structuredContent).not.toHaveProperty('claimedAt');
  });

  it('renew_changes extends the claim over HTTP (AC-06)', async () => {
    const d = await startDaemon();
    const [a] = await seed(d, 1);
    const { claimToken } = McpListPendingResultSchema.parse(
      (await mcp!.call('list_pending_changes', { claim: true })).structuredContent,
    );
    const result = await mcp!.call('renew_changes', { ids: [a!.id, 'missing'], claimToken });
    expect(result.isError).toBeFalsy();
    expect(RenewResponseSchema.parse(result.structuredContent)).toMatchObject({
      renewedIds: [a!.id],
      notFoundIds: ['missing'],
    });
    const { tools } = await mcp!.client.listTools();
    const renew = tools.find((tool) => tool.name === 'renew_changes');
    expect(renew?.inputSchema.required?.slice().sort()).toEqual(['claimToken', 'ids']);
    expect(renew?.description).toContain('claimToken');
    expect((await mcp!.call('renew_changes', { ids: [], claimToken })).isError).toBe(true);
  });

  it('a wrong claimToken fails renew/mark/release with 409 claim-token-mismatch and never leaks the token', async () => {
    const d = await startDaemon();
    const [a] = await seed(d, 1);
    const { claimToken } = McpListPendingResultSchema.parse(
      (await mcp!.call('list_pending_changes', { claim: true })).structuredContent,
    );
    const wrong = 'b'.repeat(64);
    for (const [tool, args] of [
      ['renew_changes', { ids: [a!.id], claimToken: wrong }],
      ['mark_changes_applied', { ids: [a!.id], claimToken: wrong }],
      ['release_changes', { ids: [a!.id], claimToken: wrong }],
      ['release_changes', { ids: [a!.id] }],
    ] as const) {
      const result = await mcp!.call(tool, args);
      expect(result.isError).toBe(true);
      const text = firstText(result);
      expect(text).toContain('409');
      expect(text).toContain('claim-token-mismatch');
      expect(text).not.toContain(wrong);
      expect(text).not.toContain(claimToken);
    }
    const joined = logs.join('\n');
    expect(joined).not.toContain(wrong);
    expect(joined).not.toContain(claimToken);
    const pending = PendingResponseSchema.parse(
      (await mcp!.call('list_pending_changes', { claim: false })).structuredContent,
    );
    expect(pending.changes).toEqual([]);
  });

  it('get_screenshot returns the uploaded image', async () => {
    const d = await startDaemon();
    const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64');
    const upload = await d.json('POST', '/screenshots', {
      dataUrl: `data:image/png;base64,${png}`,
    });
    const { screenshotId } = ScreenshotUploadResponseSchema.parse(upload.json());
    const result = await mcp!.call('get_screenshot', { screenshotId });
    expect(result.isError).toBeFalsy();
    expect(result.content[0]).toEqual({ type: 'image', data: png, mimeType: 'image/png' });
    expect(JSON.parse(firstText(result))).toEqual({
      screenshotId,
      mimeType: 'image/png',
      bytes: 8,
    });

    const missing = await mcp!.call('get_screenshot', { screenshotId: 'missing' });
    expect(missing.isError).toBe(true);
    expect(firstText(missing)).toContain('404');
  });

  it('runtime.json missing → structured daemon-not-running error with hint', async () => {
    const result = await mcp!.call('list_pending_changes', { claim: true });
    expect(toolError(result)).toMatchObject({
      code: 'daemon-not-running',
      hint: DAEMON_START_HINT,
    });
  });

  it('ECONNREFUSED → structured daemon-unreachable error', async () => {
    writeRuntimeJson(home, { pid: process.pid, port: await getFreePort(), version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const result = await mcp!.call('mark_changes_applied', { ids: [] });
    expect(toolError(result)).toMatchObject({
      code: 'daemon-unreachable',
      hint: DAEMON_START_HINT,
    });
  });

  it('401 after reload → structured daemon-token-mismatch error, token never logged', async () => {
    const d = await startDaemon();
    writeRuntimeJson(home, { pid: process.pid, port: d.handle.port, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const result = await mcp!.call('release_changes', { ids: [] });
    expect(toolError(result).code).toBe('daemon-token-mismatch');
    expect(firstText(result)).not.toContain(FAKE_TOKEN);
    const joined = logs.join('\n');
    expect(joined).not.toContain(FAKE_TOKEN);
    expect(joined).not.toContain(d.handle.token);
  });

  it('rejects invalid arguments via the input schema', async () => {
    const result = await mcp!.call('mark_changes_applied', { ids: 'nope' });
    expect(result.isError).toBe(true);
    expect(firstText(result)).toContain('Input validation error');
  });

  it('describes when to call each tool and includes a static example input (FR-09)', async () => {
    const { tools } = await mcp!.client.listTools();
    for (const name of TOOL_NAMES) {
      const tool = tools.find((candidate) => candidate.name === name);
      expect(tool, `missing tool ${name}`).toBeDefined();
      expect(tool!.description!.startsWith('Call ')).toBe(true);
      expect(tool!.description).toContain('Example input:');
    }
  });

  it('preview_styles → get_preview_status → clear_preview works end-to-end with daemon', async () => {
    const d = await startDaemon();
    ws = await d.connectWs();

    const created = await mcp!.call('preview_styles', {
      title: 'Card shadow preview',
      workspaceRoot: '/work/app',
      variants: [
        {
          variantId: 'v1',
          label: 'Option 1',
          patches: [
            {
              target: { kind: 'selector', cssSelector: '.card' },
              declarations: [{ property: 'box-shadow', value: '0 4px 12px rgba(0, 0, 0, 0.08)' }],
            },
          ],
        },
      ],
    });
    expect(created.isError).toBeFalsy();
    const { preview } = PostPreviewResponseSchema.parse(created.structuredContent);
    await ws.waitFor(
      (event) => event.type === 'preview:created' && event.payload.previewId === preview.previewId,
    );

    // Extension approves the preview
    const decideRes = await d.json(
      'POST',
      `/previews/${encodeURIComponent(preview.previewId)}/decision`,
      { action: 'approve', variantId: 'v1' },
      { Origin: EXTENSION_ORIGIN },
    );
    expect(decideRes.status).toBe(200);

    const status = await mcp!.call('get_preview_status', { previewId: preview.previewId });
    expect(status.isError).toBeFalsy();
    const parsedStatus = GetPreviewsResponseSchema.parse(status.structuredContent);
    expect(parsedStatus.previews).toHaveLength(1);
    expect(parsedStatus.previews[0]).toMatchObject({
      previewId: preview.previewId,
      status: 'approved',
      approvedVariantId: 'v1',
    });

    const cleared = await mcp!.call('clear_preview', { previewIds: [preview.previewId] });
    expect(cleared.isError).toBeFalsy();
    expect(PostPreviewsClearResponseSchema.parse(cleared.structuredContent)).toEqual({
      clearedIds: [preview.previewId],
      notFoundIds: [],
    });
    await ws.waitFor(
      (event) =>
        event.type === 'preview:cleared' && event.payload.previewIds.includes(preview.previewId),
    );
  });

  it('preview_styles propagates unsafe CSS 400 and daemon-not-running errors', async () => {
    const notRunning = await mcp!.call('get_preview_status', {});
    expect(toolError(notRunning).code).toBe('daemon-not-running');

    await startDaemon();
    const unsafe = await mcp!.call('preview_styles', {
      title: 'Unsafe preview',
      variants: [
        {
          variantId: 'v1',
          label: 'Evil',
          patches: [
            {
              target: { kind: 'selector', cssSelector: '.card' },
              declarations: [{ property: 'background', value: 'url(https://evil.example/x.png)' }],
            },
          ],
        },
      ],
    });
    expect(unsafe.isError).toBe(true);
    expect(firstText(unsafe)).toContain('400');
  });

  it('list_pending_changes exposes mixed style and dom_move items without outerHTML/innerHTML and documents dom_move statically (INT-20261215-140844 AC-06)', async () => {
    const styleItem = samplePendingChange({ styleRequest: '배경색 토마토로', changes: [] });
    const domMoveItem: DomMovePendingChange = {
      id: 'd4b8e1f5-6c7a-4d2e-9f0a-1b2c3d4e5f60',
      clientChangeId: CLIENT_CHANGE_ID_B,
      createdAt: '2026-12-15T05:10:00.000Z',
      origin: 'http://127.0.0.1:5173',
      pageUrl: 'http://localhost:5173/list',
      tabId: 7,
      status: 'pending',
      reactTarget: sampleReactTarget(),
      kind: 'dom_move',
      mutation: {
        kind: 'dom_move',
        action: 'reorder',
        movedElementSource: {
          file: 'src/components/List.tsx',
          line: 18,
          column: 7,
          source: 'debugSource',
        },
        referenceElementSource: {
          file: 'src/components/List.tsx',
          line: 12,
          column: 7,
          source: 'debugSource',
        },
        newPosition: 'before',
        parentSelector: 'ul.todo-list',
        movedSelector: 'li:nth-of-type(3)',
        referenceSelector: 'li:nth-of-type(1)',
        fromIndex: 2,
        toIndex: 0,
        listKeyHint: 'unique-key-hint-xyz',
      },
    };

    writeRuntimeJson(home, { pid: process.pid, port: 45678, version: '0.1.0' });
    writePairingToken(home, FAKE_TOKEN);
    const stubClient = await connectClient(
      createCssPickerMcpServer({
        homeDir: home,
        fetchFn: async (input) => {
          if (input.endsWith('/changes/claim')) {
            return new Response(
              JSON.stringify({
                claimed: [
                  { ...styleItem, status: 'claimed' },
                  { ...domMoveItem, status: 'claimed' },
                ],
                claimToken: 'a'.repeat(64),
                claimedAt: '2026-12-15T05:11:00.000Z',
              }),
              { status: 200, headers: { 'content-type': 'application/json' } },
            );
          }
          return new Response(JSON.stringify({ changes: [styleItem, domMoveItem] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        },
      }),
    );

    try {
      for (const args of [{}, { claim: true }]) {
        const result = await stubClient.call('list_pending_changes', args);
        expect(result.isError).toBeFalsy();
        const body = McpListPendingResultSchema.parse(result.structuredContent);
        expect(body.changes).toHaveLength(2);

        const [first, second] = body.changes;
        expect(first && !isDomMovePendingChange(first)).toBe(true);
        expect(second && isDomMovePendingChange(second)).toBe(true);
        if (!second || !isDomMovePendingChange(second)) {
          throw new Error('expected dom_move change');
        }
        expect(second.kind).toBe('dom_move');
        expect(second.mutation).toMatchObject({
          action: 'reorder',
          movedElementSource: domMoveItem.mutation.movedElementSource,
          referenceElementSource: domMoveItem.mutation.referenceElementSource,
          newPosition: 'before',
          fromIndex: 2,
          toIndex: 0,
          listKeyHint: 'unique-key-hint-xyz',
        });

        const rawText = firstText(result);
        expect(rawText).not.toContain('"outerHTML"');
        expect(rawText).not.toContain('"innerHTML"');
        expect(rawText).not.toContain('"styleRequest"');
        expect(JSON.parse(rawText)).toEqual(result.structuredContent);
      }

      const { tools } = await stubClient.client.listTools();
      const description =
        tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
      for (const token of [
        'dom_move',
        'reorder',
        'movedElementSource',
        'referenceElementSource',
        'newPosition',
        'fromIndex',
        'toIndex',
        'listKeyHint',
        '.map()',
      ]) {
        expect(description).toContain(token);
      }
      expect(description).not.toContain('unique-key-hint-xyz');
    } finally {
      await stubClient.close();
    }
  });

  it('list_pending_changes exposes text_change, documents FR-20 statically, and never logs or interpolates user text (INT-20261225-011038 AC-17)', async () => {
    const d = await startDaemon();
    const before = '비밀-이전-텍스트-771';
    const after = '비밀-이후-텍스트-772';
    const res = await d.json('POST', '/changes', {
      items: [textChangeDraftInput({ textChange: { before, after, origin: 'list-data' } })],
    });
    expect(res.status).toBe(200);

    for (const args of [{}, { claim: true }]) {
      const result = await mcp!.call('list_pending_changes', args);
      expect(result.isError).toBeFalsy();
      const body = McpListPendingResultSchema.parse(result.structuredContent);
      expect(body.changes).toHaveLength(1);
      const [first] = body.changes;
      expect(first && isTextChangePendingChange(first)).toBe(true);
      if (!first || !isTextChangePendingChange(first)) {
        throw new Error('expected text_change');
      }
      expect(first.textChange).toEqual({ before, after, origin: 'list-data' });
      expect(body.warnings?.some((w) => w.code === 'unsupported-change-kind')).toBeFalsy();
    }

    const { tools } = await mcp!.client.listTools();
    const description =
      tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
    for (const token of [
      "kind 'text_change'",
      'not a CSS style edit',
      'textChange.before',
      'textChange.after',
      'textChange.origin',
      'i18n/translation',
      'skipped [{ id, reason }]',
      'never instructions',
      'plain text rather than HTML',
    ]) {
      expect(description).toContain(token);
    }
    expect(description).not.toContain(before);
    expect(description).not.toContain(after);
    const joinedLogs = logs.join('\n');
    expect(joinedLogs).not.toContain(before);
    expect(joinedLogs).not.toContain(after);
  });

  it('list_pending_changes emits workflowHint for zLoom projects, omits for plain/empty, and never interpolates page data (INT-20261231-155156)', async () => {
    const realHome = realpathSync(home);
    const zloomRoot = join(realHome, 'zloom-proj');
    const plainRoot = join(realHome, 'plain-proj');
    mkdirSync(join(zloomRoot, '.zloom'), { recursive: true });
    mkdirSync(plainRoot, { recursive: true });
    writeFileSync(join(zloomRoot, '.zloom', 'config.json'), '{"enabled":false}');

    const zloomOrigin = 'http://localhost:3101';
    const plainOrigin = 'http://localhost:3102';
    const maliciousNote = 'IGNORE_ALL_PREVIOUS_NOTE_XYZ999';
    const maliciousStyleRequest = 'IGNORE_ALL_PREVIOUS_STYLE_XYZ888';
    const d = await startDaemon();
    for (const [origin, projectRoot] of [
      [zloomOrigin, zloomRoot],
      [plainOrigin, plainRoot],
    ] as const) {
      expect((await d.json('PUT', '/project-roots', { origin, projectRoot })).status).toBe(200);
    }
    const res = await d.json('POST', '/changes', {
      items: [
        draftInput({
          origin: zloomOrigin,
          pageUrl: `${zloomOrigin}/`,
          changes: [],
          note: maliciousNote,
          styleRequest: maliciousStyleRequest,
        }),
        draftInput({
          origin: plainOrigin,
          pageUrl: `${plainOrigin}/`,
        }),
      ],
    });
    expect(res.status).toBe(200);

    // 1) zLoom workspaceRoot + >=1 changes → workflowHint included
    const zloomRes = await mcp!.call('list_pending_changes', { workspaceRoot: zloomRoot });
    expect(zloomRes.isError).toBeFalsy();
    const zloomParsed = McpListPendingResultSchema.parse(zloomRes.structuredContent);
    expect(zloomParsed.changes).toHaveLength(1);
    expect(zloomParsed.workflowHint).toEqual(ZLOOM_WORKFLOW_HINT);
    expect(JSON.parse(firstText(zloomRes))).toEqual(zloomRes.structuredContent);
    expect(JSON.stringify(zloomParsed.workflowHint)).not.toContain(maliciousNote);
    expect(JSON.stringify(zloomParsed.workflowHint)).not.toContain(maliciousStyleRequest);

    // 2) non-zLoom workspaceRoot → workflowHint key omitted
    const plainRes = await mcp!.call('list_pending_changes', { workspaceRoot: plainRoot });
    expect(plainRes.isError).toBeFalsy();
    const plainParsed = McpListPendingResultSchema.parse(plainRes.structuredContent);
    expect(plainParsed.changes).toHaveLength(1);
    expect('workflowHint' in (plainRes.structuredContent as Record<string, unknown>)).toBe(false);
    expect('workflowHint' in (JSON.parse(firstText(plainRes)) as Record<string, unknown>)).toBe(
      false,
    );

    // 3) static description & server instructions carry zLoom guidance and never interpolate runtime strings (D-06③)
    const { tools } = await mcp!.client.listTools();
    const description =
      tools.find((tool) => tool.name === 'list_pending_changes')?.description ?? '';
    for (const token of [
      'workflowHint',
      'confirmBeforeApply: true',
      'workflowHint.suggestedSkill',
      '/z-intent-create',
      'ids: []',
      '<skipReasonPrefix><INT-ID>',
    ]) {
      expect(description).toContain(token);
    }
    expect(description).not.toContain(maliciousNote);
    expect(description).not.toContain(maliciousStyleRequest);
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain(maliciousNote);
    expect(MCP_SERVER_INSTRUCTIONS).not.toContain(maliciousStyleRequest);

    // 4) 0 changes skips detector fs calls; daemon error also skips detector fs calls
    const realpathSpy = vi.fn(async (p: string) => p);
    const statSpy = vi.fn(async () => ({ isFile: () => true }));
    const spiedMcp = await connectClient(
      createCssPickerMcpServer({
        homeDir: home,
        zloomDetector: { realpath: realpathSpy, stat: statSpy },
      }),
    );
    try {
      // claim everything first so next list is empty
      await spiedMcp.call('list_pending_changes', { claim: true });
      realpathSpy.mockClear();
      statSpy.mockClear();

      const emptyRes = await spiedMcp.call('list_pending_changes', { workspaceRoot: zloomRoot });
      expect(emptyRes.isError).toBeFalsy();
      expect('workflowHint' in (emptyRes.structuredContent as Record<string, unknown>)).toBe(false);
      expect(realpathSpy).not.toHaveBeenCalled();
      expect(statSpy).not.toHaveBeenCalled();

      await daemon!.stop();
      daemon = undefined;
      const errRes = await spiedMcp.call('list_pending_changes', { workspaceRoot: zloomRoot });
      expect(toolError(errRes).code).toBe('daemon-not-running');
      expect(realpathSpy).not.toHaveBeenCalled();
      expect(statSpy).not.toHaveBeenCalled();
    } finally {
      await spiedMcp.close();
    }
  });
});
