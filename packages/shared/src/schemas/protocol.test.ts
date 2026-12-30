import { describe, expect, it } from 'vitest';
import { sampleReactTarget } from '../testing/fixtures.js';
import { BRIDGE_NS, BridgeEnvelopeSchema, CORE_BRIDGE_MESSAGE_TYPES } from './bridge.js';
import { VERIFICATION_REASONS, WARNING_CODES } from './codes.js';
import {
  ListPendingChangesArgsSchema,
  MarkChangesAppliedArgsSchema,
  MCP_ERROR_CODES,
  McpToolErrorSchema,
  ReleaseChangesArgsSchema,
} from './mcp.js';
import { RuntimeFileSchema } from './runtime-file.js';
import { WsServerEventSchema } from './ws-events.js';

describe('BridgeEnvelopeSchema', () => {
  it('requires namespace and nonce >= 16 chars', () => {
    const envelope = {
      ns: BRIDGE_NS,
      nonce: 'a'.repeat(16),
      type: CORE_BRIDGE_MESSAGE_TYPES.PICK_REQUEST,
      payload: { x: 1 },
    };
    expect(BridgeEnvelopeSchema.safeParse(envelope).success).toBe(true);
    expect(BridgeEnvelopeSchema.safeParse({ ...envelope, nonce: 'short' }).success).toBe(false);
    expect(BridgeEnvelopeSchema.safeParse({ ...envelope, ns: 'OTHER' }).success).toBe(false);
  });
});

describe('WsServerEventSchema', () => {
  it('accepts all five event types', () => {
    const events = [
      { type: 'change:claimed', payload: { ids: ['a'], tabId: 1 } },
      { type: 'change:applied', payload: { ids: ['a'] } },
      { type: 'change:skipped', payload: { items: [{ id: 'a', reason: 'r', tabId: 1 }] } },
      { type: 'change:released', payload: { ids: ['a'] } },
      { type: 'change:pending', payload: { ids: ['a'], tabId: 2 } },
    ];
    for (const event of events) {
      expect(WsServerEventSchema.safeParse(event).success).toBe(true);
    }
  });

  it('rejects unknown types and missing reason', () => {
    expect(WsServerEventSchema.safeParse({ type: 'change:deleted', payload: {} }).success).toBe(
      false,
    );
    expect(
      WsServerEventSchema.safeParse({ type: 'change:skipped', payload: { items: [{ id: 'a' }] } })
        .success,
    ).toBe(false);
  });

  it('accepts change:revalidated payloads with or without tabId and optional fields', () => {
    const minimalUpdate = { id: 'c1', reactTarget: sampleReactTarget(), warnings: [] };
    expect(
      WsServerEventSchema.safeParse({
        type: 'change:revalidated',
        payload: { updates: [minimalUpdate] },
      }).success,
    ).toBe(true);

    const fullUpdate = {
      id: 'c2',
      reactTarget: sampleReactTarget(),
      verification: {
        confidence: 'exact',
        projectRoot: '/work/app',
        rootResolutionSource: 'page-hint-walkup',
        originalLine: 1,
        originalColumn: 1,
        matchCount: 1,
      },
      warnings: [{ code: 'workspace-root-not-provided', message: 'all projects' }],
      mutation: {
        kind: 'dom_move',
        action: 'reorder',
        movedElementSource: null,
        referenceElementSource: null,
        newPosition: 'before',
        parentSelector: 'ul',
        movedSelector: 'li',
        referenceSelector: 'li',
        fromIndex: 1,
        toIndex: 0,
      },
    };
    expect(
      WsServerEventSchema.safeParse({
        type: 'change:revalidated',
        payload: { tabId: 3, updates: [minimalUpdate, fullUpdate] },
      }).success,
    ).toBe(true);
  });

  it('rejects change:revalidated with empty updates or missing warnings', () => {
    expect(
      WsServerEventSchema.safeParse({
        type: 'change:revalidated',
        payload: { updates: [] },
      }).success,
    ).toBe(false);
    expect(
      WsServerEventSchema.safeParse({
        type: 'change:revalidated',
        payload: { updates: [{ id: 'c1', reactTarget: sampleReactTarget() }] },
      }).success,
    ).toBe(false);
  });
});

describe('MCP schemas', () => {
  it('accepts empty args and empty ids', () => {
    expect(ListPendingChangesArgsSchema.safeParse({}).success).toBe(true);
    expect(MarkChangesAppliedArgsSchema.safeParse({ ids: [] }).success).toBe(true);
    expect(ReleaseChangesArgsSchema.safeParse({ ids: [] }).success).toBe(true);
  });

  it('rejects invalid args and unknown error code', () => {
    expect(ListPendingChangesArgsSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(ListPendingChangesArgsSchema.safeParse({ claim: 'true' }).success).toBe(false);
    expect(MarkChangesAppliedArgsSchema.safeParse({}).success).toBe(false);
    expect(
      McpToolErrorSchema.safeParse({ code: MCP_ERROR_CODES[0], message: 'm', hint: 'h' }).success,
    ).toBe(true);
    expect(McpToolErrorSchema.safeParse({ code: 'boom', message: 'm' }).success).toBe(false);
  });
});

describe('RuntimeFileSchema', () => {
  it('validates pid, port range and version (no token field)', () => {
    const runtime = { pid: 123, port: 19520, version: '0.1.0' };
    expect(RuntimeFileSchema.safeParse(runtime).success).toBe(true);
    expect(RuntimeFileSchema.safeParse({ ...runtime, port: 0 }).success).toBe(false);
    expect(RuntimeFileSchema.safeParse({ ...runtime, port: 65536 }).success).toBe(false);
    expect(RuntimeFileSchema.safeParse({ ...runtime, pid: 0 }).success).toBe(false);
    expect(RuntimeFileSchema.safeParse({ ...runtime, version: 1 }).success).toBe(false);
  });

  it('strips a legacy token field instead of accepting it', () => {
    const parsed = RuntimeFileSchema.parse({
      pid: 123,
      port: 19520,
      version: '0.1.0',
      token: 'legacy-token-value',
    });
    expect(parsed).toEqual({ pid: 123, port: 19520, version: '0.1.0' });
    expect('token' in parsed).toBe(false);
  });
});

describe('code registries', () => {
  it('matches spec §6.1.8', () => {
    expect(WARNING_CODES).toEqual([
      'react-fiber-not-found',
      'sourcemap-unresolved',
      'protected-area',
      'workspace-root-not-provided',
      'definition-location-unresolved',
      'unsupported-change-kind',
    ]);
    expect(VERIFICATION_REASONS).toHaveLength(10);
    expect(VERIFICATION_REASONS).toContain('file-too-large');
  });
});
