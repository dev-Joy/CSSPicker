import { afterEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_MESSAGE_TYPES } from '../lib/messages/types';
import { OVERLAY_HOST_ID } from '../lib/overlay/host';
import type { EmbedDaemonClient } from './auth-client';
import { createEmbedSession } from './session';

const fakeClient = (): EmbedDaemonClient => ({
  handleDaemonRequest: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
  requestJson: vi.fn(async () => ({ kind: 'ok' as const, status: 200, data: {} })),
  wsConnectInfo: vi.fn(async () => ({ url: 'ws://127.0.0.1:49152/ws', protocols: [] })),
  refreshBootstrapToken: vi.fn(async () => true),
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('createEmbedSession', () => {
  it('wires content features and main-world collector in the same page', () => {
    const session = createEmbedSession({
      win: window,
      doc: document,
      client: fakeClient(),
      nonce: 'n'.repeat(32),
    });

    expect(session.features.handleMessage({ type: 'UNKNOWN_TYPE' })).toBe(false);
    const overlayHost = document.getElementById(OVERLAY_HOST_ID);
    expect(overlayHost).not.toBeNull();

    session.destroy();
    expect(document.getElementById(OVERLAY_HOST_ID)).toBeNull();
  });

  it('routes feature messages from runtime to content features and emits results with embed ids', async () => {
    const session = createEmbedSession({
      win: window,
      doc: document,
      client: fakeClient(),
      nonce: 'n'.repeat(32),
    });
    const received: unknown[] = [];
    const unsubscribe = session.runtime.subscribe((message) => received.push(message));

    await session.runtime.sendMessage({
      type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN,
      tabId: 1,
      frameId: 0,
      payload: { tabId: 1, enabled: false, mode: 'stylesheet-clone' },
    });

    expect(received).toEqual([
      {
        type: FEATURE_MESSAGE_TYPES.SET_HOVER_PIN_RESULT,
        payload: { appliedMode: 'stylesheet-clone' },
        tabId: 1,
        frameId: 0,
      },
    ]);

    session.runtime.emitToPanel({ type: 'CUSTOM', payload: { ok: true } });
    expect(received).toHaveLength(2);

    unsubscribe();
    session.destroy();
  });

  it('is idempotent on destroy', () => {
    const session = createEmbedSession({
      win: window,
      doc: document,
      client: fakeClient(),
      nonce: 'n'.repeat(32),
    });
    session.destroy();
    expect(() => session.destroy()).not.toThrow();
  });

  it('applies and clears inline style preview on the shared document (AC-10)', async () => {
    const target = document.createElement('div');
    target.setAttribute('data-cp-mount', 'i-a');
    document.body.append(target);
    const session = createEmbedSession({
      win: window,
      doc: document,
      client: fakeClient(),
      nonce: 'n'.repeat(32),
    });
    const received: unknown[] = [];
    const unsubscribe = session.runtime.subscribe((message) => received.push(message));

    await session.runtime.sendMessage({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_SET,
      tabId: 1,
      frameId: 0,
      payload: {
        tabId: 1,
        changeId: 'change-1',
        declarations: [{ property: 'background-color', value: 'tomato' }],
        targets: { scope: 'instance', mountTokens: ['i-a'] },
      },
    });
    expect(target.style.getPropertyValue('background-color')).toBe('tomato');
    expect(received).toContainEqual({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_RESULT,
      payload: { changeId: 'change-1', applied: true, appliedCount: 1 },
      tabId: 1,
      frameId: 0,
    });

    await session.runtime.sendMessage({
      type: FEATURE_MESSAGE_TYPES.INLINE_STYLE_PREVIEW_CLEAR,
      tabId: 1,
      frameId: 0,
      payload: { tabId: 1, changeId: 'change-1' },
    });
    expect(target.hasAttribute('style')).toBe(false);
    unsubscribe();
    session.destroy();
  });
});
