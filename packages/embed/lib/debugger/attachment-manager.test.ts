import { describe, expect, it, vi } from 'vitest';
import { createDebuggerAttachmentManager } from './attachment-manager';
import type { DebuggerLike, DebuggerTarget } from './chrome-api';

type DetachListener = (source: { readonly tabId?: number }, reason: string) => void;

const createDebuggerStub = (
  options: { readonly attachErrors?: readonly unknown[]; readonly detachError?: boolean } = {},
) => {
  const attached: Array<{ readonly tabId: number; readonly version: string }> = [];
  const detached: number[] = [];
  const pendingAttachErrors = [...(options.attachErrors ?? [])];
  const listeners = new Set<DetachListener>();

  const api: DebuggerLike = {
    async attach(target: DebuggerTarget, version: string) {
      const error = pendingAttachErrors.shift();
      if (error !== undefined) {
        throw error;
      }
      attached.push({ tabId: target.tabId, version });
    },
    async detach(target: DebuggerTarget) {
      if (options.detachError === true) {
        throw new Error('detach failed');
      }
      detached.push(target.tabId);
    },
    async sendCommand() {
      return undefined;
    },
    onDetach: {
      addListener(listener) {
        listeners.add(listener);
      },
      removeListener(listener) {
        listeners.delete(listener);
      },
    },
  };

  return {
    api,
    attached,
    detached,
    emitDetach(tabId: number, reason: string) {
      for (const listener of listeners) {
        listener({ tabId }, reason);
      }
    },
    listenerCount: () => listeners.size,
  };
};

describe('createDebuggerAttachmentManager', () => {
  it('attaches once with protocol 1.3 for a hover-pin acquire', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });

    expect(await manager.acquire(7, 'hover-pin')).toEqual({ ok: true });
    expect(stub.attached).toEqual([{ tabId: 7, version: '1.3' }]);
    expect(manager.holds(7, 'hover-pin')).toBe(true);
  });

  it('shares a single attach between hover-pin and preview-emulation', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });

    await manager.acquire(7, 'hover-pin');
    await manager.acquire(7, 'preview-emulation');

    expect(stub.attached).toHaveLength(1);
    expect(manager.clientsOf(7)).toEqual(['hover-pin', 'preview-emulation']);
  });

  it('keeps the attach when only one client releases', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });
    await manager.acquire(7, 'hover-pin');
    await manager.acquire(7, 'preview-emulation');

    await manager.release(7, 'hover-pin');

    expect(stub.detached).toEqual([]);
    expect(manager.holds(7, 'preview-emulation')).toBe(true);
  });

  it('detaches once when the last client releases', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });
    await manager.acquire(7, 'hover-pin');
    await manager.acquire(7, 'preview-emulation');

    await manager.release(7, 'hover-pin');
    await manager.release(7, 'preview-emulation');

    expect(stub.detached).toEqual([7]);
    expect(manager.clientsOf(7)).toEqual([]);
  });

  it('joins concurrent acquires into a single attach', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });

    await Promise.all([manager.acquire(7, 'hover-pin'), manager.acquire(7, 'preview-emulation')]);

    expect(stub.attached).toHaveLength(1);
    expect(manager.clientsOf(7)).toEqual(['hover-pin', 'preview-emulation']);
  });

  it('classifies a CDP conflict, detaches once and holds no client (E-05)', async () => {
    const stub = createDebuggerStub({
      attachErrors: [new Error('Another debugger is already attached to the tab')],
    });
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });

    expect(await manager.acquire(7, 'hover-pin')).toEqual({ ok: false, reason: 'cdp-conflict' });
    expect(stub.detached).toEqual([7]);
    expect(manager.holds(7, 'hover-pin')).toBe(false);
    expect(manager.clientsOf(7)).toEqual([]);
  });

  it('distributes an external detach to every holding client', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });
    const hoverListener = vi.fn();
    const previewListener = vi.fn();
    manager.subscribe('hover-pin', hoverListener);
    manager.subscribe('preview-emulation', previewListener);
    await manager.acquire(7, 'hover-pin');
    await manager.acquire(7, 'preview-emulation');

    stub.emitDetach(7, 'canceled_by_user');

    expect(hoverListener).toHaveBeenCalledWith(7, 'canceled_by_user');
    expect(previewListener).toHaveBeenCalledWith(7, 'canceled_by_user');
    expect(manager.holds(7, 'hover-pin')).toBe(false);
    expect(manager.holds(7, 'preview-emulation')).toBe(false);
  });

  it('suppresses the detach event caused by its own release', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });
    const listener = vi.fn();
    manager.subscribe('hover-pin', listener);
    await manager.acquire(7, 'hover-pin');

    await manager.release(7, 'hover-pin');
    stub.emitDetach(7, 'target_closed');

    expect(listener).not.toHaveBeenCalled();
    expect(stub.detached).toEqual([7]);
  });

  it('ignores external detach events after dispose', async () => {
    const stub = createDebuggerStub();
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });
    const listener = vi.fn();
    manager.subscribe('preview-emulation', listener);
    await manager.acquire(7, 'preview-emulation');

    expect(stub.listenerCount()).toBe(1);
    manager.dispose();
    expect(stub.listenerCount()).toBe(0);
    stub.emitDetach(7, 'canceled_by_user');

    expect(listener).not.toHaveBeenCalled();
  });

  it('allows a fresh acquire after a failed attach', async () => {
    const stub = createDebuggerStub({ attachErrors: [new Error('Permission denied')] });
    const manager = createDebuggerAttachmentManager({ debugger: stub.api });

    expect(await manager.acquire(7, 'hover-pin')).toEqual({ ok: false, reason: 'attach-failed' });
    expect(await manager.acquire(7, 'hover-pin')).toEqual({ ok: true });
    expect(stub.attached).toEqual([{ tabId: 7, version: '1.3' }]);
    expect(manager.holds(7, 'hover-pin')).toBe(true);
  });
});
