import { describe, expect, it, vi } from 'vitest';
import { createDebuggerAttachmentManager } from '../debugger/attachment-manager';
import {
  DEBUGGER_PROTOCOL_VERSION,
  createForceHoverSession,
  type DebuggerLike,
  type DebuggerTarget,
} from './chrome-debugger';

type CommandCall = { readonly method: string; readonly params?: unknown };

const createDebuggerStub = (
  options: {
    readonly attachError?: unknown;
    readonly documentNodeId?: number | null;
    readonly nodeIds?: readonly number[];
    readonly commandErrorOn?: string;
    readonly detachError?: boolean;
  } = {},
) => {
  const attached: Array<{ readonly tabId: number; readonly version: string }> = [];
  const detached: number[] = [];
  const commands: CommandCall[] = [];
  const listeners = new Set<(source: { readonly tabId?: number }, reason: string) => void>();

  const api: DebuggerLike = {
    async attach(target: DebuggerTarget, version: string) {
      if (options.attachError !== undefined) {
        throw options.attachError;
      }
      attached.push({ tabId: target.tabId, version });
    },
    async detach(target: DebuggerTarget) {
      if (options.detachError === true) {
        throw new Error('detach failed');
      }
      detached.push(target.tabId);
    },
    async sendCommand(_target: DebuggerTarget, method: string, params?: unknown) {
      commands.push({ method, ...(params === undefined ? {} : { params }) });
      if (options.commandErrorOn === method) {
        throw new Error(`${method} failed`);
      }
      if (method === 'DOM.getDocument') {
        const nodeId = options.documentNodeId === undefined ? 5 : options.documentNodeId;
        return nodeId === null ? {} : { root: { nodeId } };
      }
      if (method === 'DOM.querySelectorAll') {
        return { nodeIds: options.nodeIds ?? [11] };
      }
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
    commands,
    emitDetach(tabId: number, reason: string) {
      for (const listener of listeners) {
        listener({ tabId }, reason);
      }
    },
    listenerCount: () => listeners.size,
  };
};

const requiredOrder = (commands: readonly CommandCall[]): string[] =>
  commands
    .map((command) => command.method)
    .filter((method) =>
      ['DOM.getDocument', 'DOM.querySelectorAll', 'CSS.forcePseudoState'].includes(method),
    );

const createSession = (
  stub: ReturnType<typeof createDebuggerStub>,
  onDetach?: (tabId: number, reason: string) => void,
) => {
  const manager = createDebuggerAttachmentManager({ debugger: stub.api });
  const session = createForceHoverSession({
    attachments: manager,
    ...(onDetach === undefined ? {} : { onDetach }),
  });
  return { manager, session };
};

describe('createForceHoverSession', () => {
  it('attaches with protocol 1.3, resolves the node and forces hover in order', async () => {
    const stub = createDebuggerStub();
    const { session } = createSession(stub);

    const result = await session.attach(7, '[data-cp-mount~="i-a"]');

    expect(result).toEqual({ ok: true });
    expect(stub.attached).toEqual([{ tabId: 7, version: DEBUGGER_PROTOCOL_VERSION }]);
    expect(requiredOrder(stub.commands)).toEqual([
      'DOM.getDocument',
      'DOM.querySelectorAll',
      'CSS.forcePseudoState',
    ]);
    const forced = stub.commands.find((command) => command.method === 'CSS.forcePseudoState');
    expect(forced?.params).toEqual({ nodeId: 11, forcedPseudoClasses: ['hover'] });
    expect(session.activeTabIds()).toEqual([7]);
  });

  it('classifies a DevTools/CDP conflict and detaches safely (E-05)', async () => {
    const stub = createDebuggerStub({
      attachError: new Error('Another debugger is already attached to the tab'),
    });
    const { session } = createSession(stub);

    const result = await session.attach(7, '[data-cp-mount~="i-a"]');

    expect(result).toEqual({ ok: false, reason: 'cdp-conflict' });
    expect(stub.detached).toEqual([7]);
    expect(session.activeTabIds()).toEqual([]);
  });

  it('returns attach-failed when attach throws for another reason', async () => {
    const stub = createDebuggerStub({ attachError: new Error('Permission denied') });
    const { session } = createSession(stub);

    expect(await session.attach(7, 'x')).toEqual({ ok: false, reason: 'attach-failed' });
  });

  it('returns selector-not-found when the selector matches no node and detaches', async () => {
    const stub = createDebuggerStub({ nodeIds: [] });
    const { session } = createSession(stub);

    expect(await session.attach(7, 'missing')).toEqual({
      ok: false,
      reason: 'selector-not-found',
    });
    expect(stub.detached).toEqual([7]);
    expect(session.activeTabIds()).toEqual([]);
  });

  it('returns attach-failed when DOM.getDocument fails and detaches', async () => {
    const stub = createDebuggerStub({ commandErrorOn: 'DOM.getDocument' });
    const { session } = createSession(stub);

    expect(await session.attach(7, 'x')).toEqual({ ok: false, reason: 'attach-failed' });
    expect(stub.detached).toEqual([7]);
  });

  it('clears forced pseudo classes and detaches on release', async () => {
    const stub = createDebuggerStub();
    const { session } = createSession(stub);
    await session.attach(7, 'x');

    await session.release(7);

    const cleared = stub.commands
      .filter((command) => command.method === 'CSS.forcePseudoState')
      .at(-1);
    expect(cleared?.params).toEqual({ nodeId: 11, forcedPseudoClasses: [] });
    expect(stub.detached).toEqual([7]);
    expect(session.activeTabIds()).toEqual([]);
  });

  it('swallows detach failures during release', async () => {
    const stub = createDebuggerStub({ detachError: true });
    const { session } = createSession(stub);
    await session.attach(7, 'x');

    await expect(session.release(7)).resolves.toBeUndefined();
    expect(session.activeTabIds()).toEqual([]);
  });

  it('reports external detach (canceled_by_user) but not self-initiated release', async () => {
    const stub = createDebuggerStub();
    const onDetach = vi.fn();
    const { session } = createSession(stub, onDetach);
    await session.attach(7, 'x');

    stub.emitDetach(7, 'canceled_by_user');
    expect(onDetach).toHaveBeenCalledWith(7, 'canceled_by_user');
    expect(session.activeTabIds()).toEqual([]);

    onDetach.mockClear();
    await session.attach(8, 'x');
    await session.release(8);
    stub.emitDetach(8, 'target_closed');
    expect(onDetach).not.toHaveBeenCalled();
  });

  it('releases all active tabs and removes the detach listener on dispose', async () => {
    const stub = createDebuggerStub();
    const { manager, session } = createSession(stub);
    await session.attach(1, 'x');
    await session.attach(2, 'x');

    await session.releaseAll();
    expect(stub.detached).toEqual([1, 2]);
    expect(session.activeTabIds()).toEqual([]);

    expect(stub.listenerCount()).toBe(1);
    session.dispose();
    manager.dispose();
    expect(stub.listenerCount()).toBe(0);
  });

  it('keeps the shared attach for preview-emulation when hover releases', async () => {
    const stub = createDebuggerStub();
    const { manager, session } = createSession(stub);
    await manager.acquire(7, 'preview-emulation');
    await session.attach(7, 'x');

    await session.release(7);

    expect(stub.detached).toEqual([]);
    expect(manager.holds(7, 'preview-emulation')).toBe(true);
  });
});
