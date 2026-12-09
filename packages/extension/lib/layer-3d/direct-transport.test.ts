import { describe, expect, it, vi } from 'vitest';
import { create3DSnapshot } from '../testing/layer-3d';
import type { Layer3DCloneBundle } from './dom-clone-types';
import {
  DIRECT_CLONE_CHUNK_SIZE,
  DIRECT_CLONE_MESSAGE_TYPE,
  DIRECT_CLONE_PORT_NAME,
  LAYER3D_WINDOW_PORT_PREFIX,
  layer3DWindowPortNameOf,
  parseLayer3DWindowPortName,
  requestDirect3DSnapshot,
  type DirectTabsTransport,
  type PortLike,
} from './direct-transport';

const sampleBundle = (overrides: Partial<Layer3DCloneBundle> = {}): Layer3DCloneBundle => ({
  schemaVersion: 1,
  targetOrigin: 'http://localhost:5173',
  styleTable: ['color:rgb(255, 0, 0)'],
  planes: [
    {
      nodeId: 'n1',
      width: 120,
      height: 40,
      root: {
        kind: 'element',
        tag: 'div',
        styleIdx: 0,
        children: [{ kind: 'text', text: 'Hello' }],
      },
    },
  ],
  byteLength: 128,
  captureMs: 12,
  ...overrides,
});

const createMockPort = (
  onFetch: (port: { emitMessage: (msg: unknown) => void; emitDisconnect: () => void }) => void,
): { port: PortLike; disconnected: () => boolean } => {
  const messageListeners = new Set<(message: unknown) => void>();
  const disconnectListeners = new Set<() => void>();
  let isDisconnected = false;

  const emitMessage = (msg: unknown): void => {
    for (const listener of [...messageListeners]) {
      listener(msg);
    }
  };
  const emitDisconnect = (): void => {
    for (const listener of [...disconnectListeners]) {
      listener();
    }
  };

  const port: PortLike = {
    name: DIRECT_CLONE_PORT_NAME,
    postMessage(message) {
      if (
        typeof message === 'object' &&
        message !== null &&
        (message as { kind?: unknown }).kind === 'fetch'
      ) {
        queueMicrotask(() => onFetch({ emitMessage, emitDisconnect }));
      }
    },
    disconnect() {
      isDisconnected = true;
    },
    onMessage: {
      addListener(listener) {
        messageListeners.add(listener);
      },
      removeListener(listener) {
        messageListeners.delete(listener);
      },
    },
    onDisconnect: {
      addListener(listener) {
        disconnectListeners.add(listener);
      },
      removeListener(listener) {
        disconnectListeners.delete(listener);
      },
    },
  };

  return { port, disconnected: () => isDisconnected };
};

describe('direct-transport', () => {
  it('sends DIRECT_CAPTURE_3D_CLONE to frameId 0 and returns sanitized snapshot result', async () => {
    const snapshot = create3DSnapshot();
    const sendMessage = vi.fn().mockResolvedValue({
      kind: 'ok',
      result: {
        snapshot,
        snapshotId: 'snap-1',
        cloneBundle: sampleBundle(),
      },
    });
    const tabs: DirectTabsTransport = { sendMessage };

    const result = await requestDirect3DSnapshot(
      tabs,
      42,
      { mode: 'subtree-focus', targetPoint: { x: 10, y: 20 } },
      'http://localhost:5173',
    );

    expect(sendMessage).toHaveBeenCalledWith(
      42,
      {
        type: DIRECT_CLONE_MESSAGE_TYPE,
        payload: { mode: 'subtree-focus', targetPoint: { x: 10, y: 20 } },
      },
      { frameId: 0 },
    );
    expect(result).not.toBeNull();
    expect(result?.snapshotId).toBe('snap-1');
    expect(result?.cloneBundle?.planes).toHaveLength(1);
    expect(result?.cloneBundle?.targetOrigin).toBe('http://localhost:5173');
  });

  it('sanitizes untrusted cloneBundle payloads and strips malicious nodes/attributes', async () => {
    const snapshot = create3DSnapshot();
    const tabs: DirectTabsTransport = {
      sendMessage: vi.fn().mockResolvedValue({
        kind: 'ok',
        result: {
          snapshot,
          cloneBundle: {
            schemaVersion: 1,
            targetOrigin: 'http://localhost:5173',
            styleTable: ['background:url(https://evil.test/x);color:rgb(1, 2, 3)'],
            planes: [
              {
                nodeId: 'n1',
                width: 100,
                height: 40,
                root: {
                  kind: 'element',
                  tag: 'div',
                  styleIdx: 0,
                  attrs: { onclick: 'alert(1)', 'data-secret': 'token' },
                  children: [
                    { kind: 'element', tag: 'script', styleIdx: 0 },
                    { kind: 'text', text: 'Safe' },
                  ],
                },
              },
            ],
            byteLength: 100,
            captureMs: 5,
          },
        },
      }),
    };

    const result = await requestDirect3DSnapshot(
      tabs,
      7,
      { mode: 'subtree-focus' },
      'http://localhost:5173',
    );

    expect(result).not.toBeNull();
    expect(result?.cloneBundle?.styleTable[0]).toBe('color:rgb(1, 2, 3)');
    const root = result?.cloneBundle?.planes[0]?.root;
    expect(root?.kind).toBe('element');
    if (root?.kind === 'element') {
      expect(root.attrs).toBeUndefined();
      expect(root.children).toEqual([{ kind: 'text', text: 'Safe' }]);
    }
  });

  it('drops cloneBundle when origin mismatches expectedOrigin while keeping snapshot', async () => {
    const snapshot = create3DSnapshot();
    const tabs: DirectTabsTransport = {
      sendMessage: vi.fn().mockResolvedValue({
        kind: 'ok',
        result: {
          snapshot,
          cloneBundle: sampleBundle({ targetOrigin: 'http://localhost:9999' }),
        },
      }),
    };

    const result = await requestDirect3DSnapshot(
      tabs,
      7,
      { mode: 'subtree-focus' },
      'http://localhost:5173',
    );

    expect(result).not.toBeNull();
    expect(result?.snapshot.mode).toBe('subtree-focus');
    expect(result?.cloneBundle).toBeUndefined();
  });

  it('receives chunked payload over Port when response is use-port and disconnects immediately', async () => {
    const snapshot = create3DSnapshot();
    const fullPayload = {
      snapshot,
      snapshotId: 'snap-port-1',
      cloneBundle: sampleBundle({
        styleTable: [`color:rgb(10, 20, 30)`],
      }),
    };
    const serialized = JSON.stringify(fullPayload);
    const chunkSize = Math.max(16, Math.ceil(serialized.length / 3));
    const chunks: string[] = [];
    for (let offset = 0; offset < serialized.length; offset += chunkSize) {
      chunks.push(serialized.slice(offset, offset + chunkSize));
    }

    const mock = createMockPort(({ emitMessage }) => {
      for (let i = 0; i < chunks.length; i += 1) {
        emitMessage({
          kind: 'chunk',
          requestId: 'req-large-1',
          index: i,
          total: chunks.length,
          data: chunks[i],
        });
      }
    });

    const connect = vi.fn().mockReturnValue(mock.port);
    const tabs: DirectTabsTransport = {
      sendMessage: vi.fn().mockResolvedValue({
        kind: 'use-port',
        requestId: 'req-large-1',
        byteLength: DIRECT_CLONE_CHUNK_SIZE * 5,
      }),
      connect,
    };

    const result = await requestDirect3DSnapshot(
      tabs,
      99,
      { mode: 'full-page' },
      'http://localhost:5173',
    );

    expect(connect).toHaveBeenCalledWith(99, { name: DIRECT_CLONE_PORT_NAME, frameId: 0 });
    expect(result).not.toBeNull();
    expect(result?.snapshotId).toBe('snap-port-1');
    expect(result?.cloneBundle?.planes).toHaveLength(1);
    expect(mock.disconnected()).toBe(true);
  });

  it('returns null on sendMessage rejection, error response, or missing connect', async () => {
    const rejectingTabs: DirectTabsTransport = {
      sendMessage: vi.fn().mockRejectedValue(new Error('No receiving end')),
    };
    expect(await requestDirect3DSnapshot(rejectingTabs, 1, { mode: 'subtree-focus' })).toBeNull();

    const errorTabs: DirectTabsTransport = {
      sendMessage: vi.fn().mockResolvedValue({ kind: 'error', reason: 'not-top-frame' }),
    };
    expect(await requestDirect3DSnapshot(errorTabs, 1, { mode: 'subtree-focus' })).toBeNull();

    const noConnectTabs: DirectTabsTransport = {
      sendMessage: vi.fn().mockResolvedValue({
        kind: 'use-port',
        requestId: 'req-2',
        byteLength: 1_500_000,
      }),
    };
    expect(await requestDirect3DSnapshot(noConnectTabs, 1, { mode: 'full-page' })).toBeNull();
  });
});

describe('layer3d window lifecycle port name (INT-20261206-005147)', () => {
  it('round-trips a positive integer tabId', () => {
    expect(layer3DWindowPortNameOf(42)).toBe(`${LAYER3D_WINDOW_PORT_PREFIX}42`);
    expect(parseLayer3DWindowPortName(layer3DWindowPortNameOf(42))).toBe(42);
  });

  it('rejects malformed names and the clone port', () => {
    for (const name of [
      DIRECT_CLONE_PORT_NAME,
      'csspicker-layer3d:',
      'csspicker-layer3d:0',
      'csspicker-layer3d:-1',
      'csspicker-layer3d:1.5',
      'csspicker-layer3d:12abc',
      'csspicker-layer3d:99999999999999999999',
      'other:12',
    ]) {
      expect(parseLayer3DWindowPortName(name)).toBeNull();
    }
  });
});
