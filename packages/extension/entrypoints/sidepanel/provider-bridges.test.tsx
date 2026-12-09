import { act, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditStoreProvider } from '../../lib/edit-store/provider';
import type { EditStore } from '../../lib/edit-store/store-context';
import { useEditStore } from '../../lib/edit-store/use-edit-store';
import { UUID_A, createEditItem } from '../../lib/testing/edit-item';
import { cleanupDom, render } from '../../lib/testing/render';
import { createEditStoreProviderBridges } from './provider-bridges';

type FilteredActivated = (info: { readonly tabId: number; readonly windowId?: number }) => void;

type ActivatedListener = (info: { readonly tabId: number }) => void;
type RemovedListener = (tabId: number) => void;

const eventOf = <T,>() => ({
  addListener: (_listener: T) => undefined,
  removeListener: (_listener: T) => undefined,
});

afterEach(() => {
  cleanupDom();
});

describe('createEditStoreProviderBridges (B1)', () => {
  it('delegates runtime messages to the injected browser runtime', async () => {
    const sendMessage = vi.fn(async () => undefined);
    const bridges = createEditStoreProviderBridges({
      runtime: { sendMessage },
      tabs: {
        onActivated: eventOf<ActivatedListener>(),
        onRemoved: eventOf<RemovedListener>(),
      },
    });

    await bridges.runtime.sendMessage({ type: 'PREVIEW_SET' });
    expect(sendMessage).toHaveBeenCalledWith({ type: 'PREVIEW_SET' });
  });

  it('passes the browser tab events through unchanged', () => {
    const onActivated = eventOf<ActivatedListener>();
    const onRemoved = eventOf<RemovedListener>();
    const bridges = createEditStoreProviderBridges({
      runtime: { sendMessage: async () => undefined },
      tabs: { onActivated, onRemoved },
    });

    expect(bridges.tabs.onActivated).toBe(onActivated);
    expect(bridges.tabs.onRemoved).toBe(onRemoved);
  });

  it('wires the injected runtime into the provider like App does', () => {
    let store: EditStore | null = null;
    const sendMessage = vi.fn(async () => undefined);
    const bridges = createEditStoreProviderBridges({
      runtime: { sendMessage },
      tabs: {
        onActivated: eventOf<ActivatedListener>(),
        onRemoved: eventOf<RemovedListener>(),
      },
    });

    function Probe() {
      const value = useEditStore();
      useEffect(() => {
        store = value;
      }, [value]);
      return null;
    }

    render(
      <EditStoreProvider {...bridges}>
        <Probe />
      </EditStoreProvider>,
    );
    act(() => store?.dispatch({ type: 'draft/add', item: createEditItem({ changeId: UUID_A }) }));

    expect(sendMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'PREVIEW_SET' }));
  });

  it('ignores tab activations outside the SidePanel host window (INT-20261206-005147 E-07)', async () => {
    const registered = new Set<FilteredActivated>();
    const onActivated = {
      addListener: (listener: FilteredActivated) => registered.add(listener),
      removeListener: (listener: FilteredActivated) => registered.delete(listener),
    };
    const bridges = createEditStoreProviderBridges({
      runtime: { sendMessage: async () => undefined },
      tabs: { onActivated, onRemoved: eventOf<RemovedListener>() },
      windows: { getCurrent: async () => ({ id: 1 }) },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const received: number[] = [];
    const listener = (info: { readonly tabId: number }) => received.push(info.tabId);
    bridges.tabs.onActivated.addListener(listener);
    const fire = (info: { tabId: number; windowId?: number }) => {
      for (const registeredListener of registered) {
        registeredListener(info);
      }
    };

    fire({ tabId: 900, windowId: 2 }); // 별도 3D popup 창 포커스
    fire({ tabId: 8, windowId: 1 });
    fire({ tabId: 9 });
    expect(received).toEqual([8, 9]);

    bridges.tabs.onActivated.removeListener?.(listener);
    expect(registered.size).toBe(0);
  });
});
