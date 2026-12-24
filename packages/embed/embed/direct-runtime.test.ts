import { describe, expect, it, vi } from 'vitest';
import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import type { EmbedDaemonClient } from './auth-client';
import { createEmbedRuntime } from './direct-runtime';

const fakeClient = (): EmbedDaemonClient => ({
  handleDaemonRequest: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
  requestJson: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
  wsConnectInfo: vi.fn(async () => ({ url: 'ws://localhost/ws', protocols: [] })),
  refreshBootstrapToken: vi.fn(async () => true),
});

describe('createEmbedRuntime', () => {
  it('routes DAEMON_REQUEST records to the embed daemon client', async () => {
    const client = fakeClient();
    const handleMessage = vi.fn(() => true);
    const runtime = createEmbedRuntime({ client, getFeatures: () => ({ handleMessage }) });
    const message = {
      type: RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST,
      path: '/changes',
      method: 'GET',
    };
    await expect(runtime.sendMessage(message)).resolves.toEqual({
      kind: 'ok',
      status: 200,
      data: {},
    });
    expect(client.handleDaemonRequest).toHaveBeenCalledWith(message);
    expect(handleMessage).not.toHaveBeenCalled();
  });

  it('forwards feature messages to the content features and resolves undefined', async () => {
    const client = fakeClient();
    const handleMessage = vi.fn(() => true);
    const runtime = createEmbedRuntime({ client, getFeatures: () => ({ handleMessage }) });
    const message = { type: 'OVERLAY_PICK_MODE', payload: { tabId: 1, enabled: true } };
    await expect(runtime.sendMessage(message)).resolves.toBeUndefined();
    expect(handleMessage).toHaveBeenCalledWith(message);
    expect(client.handleDaemonRequest).not.toHaveBeenCalled();
  });

  it('handles missing features and swallows synchronous feature throws', async () => {
    const client = fakeClient();
    const runtimeWithoutFeatures = createEmbedRuntime({ client, getFeatures: () => null });
    await expect(runtimeWithoutFeatures.sendMessage({ type: 'X' })).resolves.toBeUndefined();

    const runtimeThrowing = createEmbedRuntime({
      client,
      getFeatures: () => ({
        handleMessage() {
          throw new Error('boom');
        },
      }),
    });
    await expect(runtimeThrowing.sendMessage({ type: 'X' })).resolves.toBeUndefined();
    await expect(runtimeThrowing.sendMessage('not-a-record')).resolves.toBeUndefined();
  });

  it('emits to panel listeners, isolates exceptions and supports unsubscribe', () => {
    const client = fakeClient();
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    const received: unknown[] = [];
    const throwing = vi.fn(() => {
      throw new Error('listener failure');
    });
    const unsubscribeFirst = runtime.subscribe(throwing);
    const unsubscribeSecond = runtime.subscribe((message) => received.push(message));

    expect(() =>
      runtime.emitToPanel({ type: 'PICK_STATE', payload: { enabled: true } }),
    ).not.toThrow();
    expect(throwing).toHaveBeenCalledTimes(1);
    expect(received).toEqual([{ type: 'PICK_STATE', payload: { enabled: true } }]);

    unsubscribeFirst();
    unsubscribeSecond();
    runtime.emitToPanel({ type: 'PICK_STATE', payload: { enabled: false } });
    expect(throwing).toHaveBeenCalledTimes(1);
    expect(received).toHaveLength(1);
  });
});

describe('createEmbedRuntime abort signal (INT-20261224-123630 FR-14)', () => {
  it('hands the same signal instance to the daemon client', async () => {
    const client = fakeClient();
    const runtime = createEmbedRuntime({ client, getFeatures: () => null });
    const { signal } = new AbortController();
    await runtime.sendMessage({
      type: RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST,
      path: '/style-previews/config',
      method: 'GET',
      signal,
    });
    expect(vi.mocked(client.handleDaemonRequest).mock.calls[0]?.[0]['signal']).toBe(signal);
  });
});
