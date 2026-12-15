import assert from 'node:assert/strict';
import {
  GetPreviewResponseSchema,
  GetPreviewsResponseSchema,
  PostPreviewDecisionResponseSchema,
  TOKEN_HEADER,
  type GetPreviewsResponse,
  type PostPreviewResponse,
  type PostPreviewsClearResponse,
} from '@csspicker/shared';
import { test, expect } from '../../fixtures/stack';

// INT-20261215-143721 — 에이전트 라이브 프리뷰 코어 E2E(데몬 HTTP + WS + MCP stdio + 권한 경계 + CSS 안전성).

const baseUrl = (port: number): string => `http://127.0.0.1:${port}`;

const mcpHeaders = (token: string): Record<string, string> => ({
  'content-type': 'application/json',
  [TOKEN_HEADER]: token,
});

const extensionHeaders = (token: string, extensionId: string): Record<string, string> => ({
  'content-type': 'application/json',
  [TOKEN_HEADER]: token,
  origin: `chrome-extension://${extensionId}`,
});

const twoVariantPayload = (workspaceRoot: string) => ({
  title: '카드 그림자 2종 시안 비교',
  workspaceRoot,
  variants: [
    {
      variantId: 'v1',
      label: '안 1: 은은한 그림자',
      description: '부드러운 블루 틴트 배경과 약한 그림자',
      patches: [
        {
          target: { kind: 'selector' as const, cssSelector: '[data-testid="nested-layer-1"]' },
          declarations: [
            { property: 'background-color', value: 'rgb(240, 249, 255)' },
            { property: 'box-shadow', value: '0 4px 12px rgba(0, 0, 0, 0.12)' },
          ],
        },
      ],
    },
    {
      variantId: 'v2',
      label: '안 2: 선명한 테두리',
      description: '따뜻한 배경과 강조 테두리',
      patches: [
        {
          target: { kind: 'selector' as const, cssSelector: '[data-testid="nested-layer-1"]' },
          declarations: [
            { property: 'background-color', value: 'rgb(254, 243, 199)' },
            { property: 'border-color', value: 'rgb(245, 158, 11)' },
          ],
        },
      ],
    },
  ],
});

test('다중 시안 프리뷰 생성 → select → approve → 조회 → clear 전체 루프가 동작한다', async ({
  stack,
}) => {
  const created = await stack.mcp.callTool<PostPreviewResponse>(
    'preview_styles',
    twoVariantPayload(stack.workspaceRoot),
  );
  const { previewId } = created.preview;
  expect(created.preview.status).toBe('active');
  expect(created.preview.activeVariantId).toBe('v1');
  expect(created.preview.variants).toHaveLength(2);

  const createdEvent = await stack.ws.waitFor(
    'preview:created',
    (event) => event.payload.previewId === previewId,
  );
  expect(createdEvent.payload.previewId).toBe(previewId);

  const selectRes = await fetch(`${baseUrl(stack.daemon.port)}/previews/${previewId}/decision`, {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({ action: 'select', variantId: 'v2' }),
  });
  expect(selectRes.status).toBe(200);
  const selected = PostPreviewDecisionResponseSchema.parse(await selectRes.json());
  expect(selected.preview.activeVariantId).toBe('v2');
  expect(selected.preview.status).toBe('active');

  const updatedEvent = await stack.ws.waitFor(
    'preview:updated',
    (event) => event.payload.previewId === previewId,
  );
  expect(updatedEvent.payload.activeVariantId).toBe('v2');

  const approveRes = await fetch(`${baseUrl(stack.daemon.port)}/previews/${previewId}/decision`, {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({ action: 'approve', variantId: 'v2' }),
  });
  expect(approveRes.status).toBe(200);
  const approved = PostPreviewDecisionResponseSchema.parse(await approveRes.json());
  expect(approved.preview.status).toBe('approved');
  expect(approved.preview.approvedVariantId).toBe('v2');

  const decidedEvent = await stack.ws.waitFor(
    'preview:decided',
    (event) => event.payload.previewId === previewId && event.payload.status === 'approved',
  );
  expect(decidedEvent.payload.approvedVariantId).toBe('v2');

  const singleRes = await fetch(`${baseUrl(stack.daemon.port)}/previews/${previewId}`, {
    headers: { [TOKEN_HEADER]: stack.daemon.token },
  });
  expect(singleRes.status).toBe(200);
  const single = GetPreviewResponseSchema.parse(await singleRes.json());
  expect(single.preview.status).toBe('approved');
  expect(single.preview.approvedVariantId).toBe('v2');

  const listRes = await fetch(
    `${baseUrl(stack.daemon.port)}/previews?workspaceRoot=${encodeURIComponent(stack.workspaceRoot)}`,
    {
      headers: { [TOKEN_HEADER]: stack.daemon.token },
    },
  );
  expect(listRes.status).toBe(200);
  const listed = GetPreviewsResponseSchema.parse(await listRes.json());
  const listedItem = listed.previews.find((item) => item.previewId === previewId);
  assert.ok(listedItem !== undefined, 'GET /previews must include the approved preview');
  expect(listedItem.approvedVariantId).toBe('v2');

  const mcpStatus = await stack.mcp.callTool<GetPreviewsResponse>('get_preview_status', {
    previewId,
  });
  expect(mcpStatus.previews).toHaveLength(1);
  expect(mcpStatus.previews[0]?.approvedVariantId).toBe('v2');

  const cleared = await stack.mcp.callTool<PostPreviewsClearResponse>('clear_preview', {
    previewIds: [previewId],
  });
  expect(cleared.clearedIds).toEqual([previewId]);
  expect(cleared.notFoundIds).toEqual([]);

  const clearedEvent = await stack.ws.waitFor('preview:cleared', (event) =>
    event.payload.previewIds.includes(previewId),
  );
  expect(clearedEvent.payload.previewIds).toContain(previewId);

  const afterClear = await stack.mcp.callTool<GetPreviewsResponse>('get_preview_status', {
    workspaceRoot: stack.workspaceRoot,
  });
  expect(afterClear.previews.map((item) => item.previewId)).not.toContain(previewId);
});

test('AuthClient 권한 경계(403)와 악성 CSS 차단(400)이 동작한다', async ({ stack }) => {
  // 1) Extension 으로 POST /previews 호출 시 403
  const extCreateRes = await fetch(`${baseUrl(stack.daemon.port)}/previews`, {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify(twoVariantPayload(stack.workspaceRoot)),
  });
  expect(extCreateRes.status).toBe(403);
  expect(await extCreateRes.json()).toEqual({ error: 'forbidden' });

  // 2) MCP 로 정상 세션 생성 후, MCP 로 POST /previews/:id/decision 호출 시 403
  const created = await stack.mcp.callTool<PostPreviewResponse>(
    'preview_styles',
    twoVariantPayload(stack.workspaceRoot),
  );
  const { previewId } = created.preview;

  const mcpDecideRes = await fetch(`${baseUrl(stack.daemon.port)}/previews/${previewId}/decision`, {
    method: 'POST',
    headers: mcpHeaders(stack.daemon.token),
    body: JSON.stringify({ action: 'approve', variantId: 'v1' }),
  });
  expect(mcpDecideRes.status).toBe(403);
  expect(await mcpDecideRes.json()).toEqual({ error: 'forbidden' });

  // 3) 악성 CSS: url(https://...) 차단 400
  const urlAttackRes = await fetch(`${baseUrl(stack.daemon.port)}/previews`, {
    method: 'POST',
    headers: mcpHeaders(stack.daemon.token),
    body: JSON.stringify({
      title: '악성 URL 차단 검증',
      variants: [
        {
          variantId: 'bad-url',
          label: 'bad',
          patches: [
            {
              target: { kind: 'selector', cssSelector: '[data-testid="nested-layer-1"]' },
              declarations: [
                { property: 'background-image', value: 'url(https://evil.example/a.png)' },
              ],
            },
          ],
        },
      ],
    }),
  });
  expect(urlAttackRes.status).toBe(400);
  const urlAttackBody = (await urlAttackRes.json()) as { error?: string };
  expect(urlAttackBody.error).toBe('invalid-request');

  // 4) 악성 CSS: rawCss 중괄호 탈출 차단 400
  const braceEscapeRes = await fetch(`${baseUrl(stack.daemon.port)}/previews`, {
    method: 'POST',
    headers: mcpHeaders(stack.daemon.token),
    body: JSON.stringify({
      title: '중괄호 탈출 차단 검증',
      variants: [
        {
          variantId: 'bad-brace',
          label: 'bad',
          patches: [
            {
              target: { kind: 'selector', cssSelector: '[data-testid="nested-layer-1"]' },
              declarations: [],
              rawCss: 'color: red; } body { display: none;',
            },
          ],
        },
      ],
    }),
  });
  expect(braceEscapeRes.status).toBe(400);
  const braceEscapeBody = (await braceEscapeRes.json()) as { error?: string };
  expect(braceEscapeBody.error).toBe('invalid-request');

  await stack.mcp.callTool<PostPreviewsClearResponse>('clear_preview', {
    previewIds: [previewId],
  });
});

test('revise 피드백 기록 및 종결(cleared) 세션 결정 시 409 를 반환한다', async ({ stack }) => {
  const created = await stack.mcp.callTool<PostPreviewResponse>(
    'preview_styles',
    twoVariantPayload(stack.workspaceRoot),
  );
  const { previewId } = created.preview;
  await stack.ws.waitFor('preview:created', (event) => event.payload.previewId === previewId);

  const feedback = '그림자를 조금 더 은은하게 해줘';
  const reviseRes = await fetch(`${baseUrl(stack.daemon.port)}/previews/${previewId}/decision`, {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({ action: 'revise', feedback }),
  });
  expect(reviseRes.status).toBe(200);
  const revised = PostPreviewDecisionResponseSchema.parse(await reviseRes.json());
  expect(revised.preview.status).toBe('rejected');
  expect(revised.preview.feedback).toBe(feedback);

  const decidedEvent = await stack.ws.waitFor(
    'preview:decided',
    (event) => event.payload.previewId === previewId && event.payload.status === 'rejected',
  );
  expect(decidedEvent.payload.status).toBe('rejected');

  const statusAfterRevise = await stack.mcp.callTool<GetPreviewsResponse>('get_preview_status', {
    previewId,
  });
  expect(statusAfterRevise.previews[0]?.feedback).toBe(feedback);
  expect(statusAfterRevise.previews[0]?.status).toBe('rejected');

  const clearRes = await fetch(`${baseUrl(stack.daemon.port)}/previews/clear`, {
    method: 'POST',
    headers: mcpHeaders(stack.daemon.token),
    body: JSON.stringify({ previewIds: [previewId] }),
  });
  expect(clearRes.status).toBe(200);
  await stack.ws.waitFor('preview:cleared', (event) =>
    event.payload.previewIds.includes(previewId),
  );

  // 종결(cleared) 세션에 decision 호출 시 409 conflict
  const conflictRes = await fetch(`${baseUrl(stack.daemon.port)}/previews/${previewId}/decision`, {
    method: 'POST',
    headers: extensionHeaders(stack.daemon.token, stack.extensionId),
    body: JSON.stringify({ action: 'approve', variantId: 'v1' }),
  });
  expect(conflictRes.status).toBe(409);
  const conflictBody = (await conflictRes.json()) as { error?: string };
  expect(conflictBody.error).toBe('conflict');
});
