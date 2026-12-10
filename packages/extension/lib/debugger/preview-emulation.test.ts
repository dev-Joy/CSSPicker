import { describe, expect, it, vi } from 'vitest';
import { createDebuggerAttachmentManager } from './attachment-manager';
import type { DebuggerLike, DebuggerTarget } from './chrome-api';
import {
  DEFAULT_PREVIEW_EMULATION_STATE,
  createPreviewEmulationService,
} from './preview-emulation';
import { FEATURE_MESSAGE_TYPES } from '../messages/types';

type DetachListener = (source: { readonly tabId?: number }, reason: string) => void;

const createHarness = (options: { readonly attachError?: unknown } = {}) => {
  const attached: Array<{ readonly tabId: number; readonly version: string }> = [];
  const detached: number[] = [];
  const commands: Array<{
    readonly tabId: number;
    readonly method: string;
    readonly params?: unknown;
  }> = [];
  const listeners = new Set<DetachListener>();
  const control: { failOn: string | null } = { failOn: null };

  const api: DebuggerLike = {
    async attach(target: DebuggerTarget, version: string) {
      if (options.attachError !== undefined) {
        throw options.attachError;
      }
      attached.push({ tabId: target.tabId, version });
    },
    async detach(target: DebuggerTarget) {
      detached.push(target.tabId);
    },
    async sendCommand(target: DebuggerTarget, method: string, params?: unknown) {
      commands.push({ tabId: target.tabId, method, ...(params === undefined ? {} : { params }) });
      if (control.failOn === method) {
        throw new Error(`${method} failed`);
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

  const attachments = createDebuggerAttachmentManager({ debugger: api });
  const broadcast = vi.fn(async () => undefined);
  const service = createPreviewEmulationService({ attachments, broadcast });

  return {
    attachments,
    broadcast,
    commands,
    control,
    detached,
    service,
    emitDetach(tabId: number, reason: string) {
      for (const listener of listeners) {
        listener({ tabId }, reason);
      }
    },
    methods: () => commands.map((command) => command.method),
  };
};

describe('createPreviewEmulationService', () => {
  it('forces prefers-color-scheme dark with a single setEmulatedMedia command', async () => {
    const harness = createHarness();

    const result = await harness.service.apply(7, { colorScheme: 'dark', viewport: 'desktop' });

    expect(result).toEqual({ tabId: 7, colorScheme: 'dark', viewport: 'desktop' });
    const media = harness.commands.filter(
      (command) => command.method === 'Emulation.setEmulatedMedia',
    );
    expect(media).toHaveLength(1);
    expect(media[0]?.params).toEqual({
      features: [{ name: 'prefers-color-scheme', value: 'dark' }],
    });
  });

  it('clears the media override with empty features when the color scheme is null', async () => {
    const harness = createHarness();

    await harness.service.apply(7, { colorScheme: null, viewport: 'mobile-390' });

    const media = harness.commands.find(
      (command) => command.method === 'Emulation.setEmulatedMedia',
    );
    expect(media?.params).toEqual({ features: [] });
  });

  it('applies the Mobile 390 device metrics override (Q-05)', async () => {
    const harness = createHarness();

    await harness.service.apply(7, { colorScheme: null, viewport: 'mobile-390' });

    const metrics = harness.commands.find(
      (command) => command.method === 'Emulation.setDeviceMetricsOverride',
    );
    expect(metrics?.params).toEqual({ width: 390, height: 0, deviceScaleFactor: 0, mobile: true });
  });

  it('clears the device metrics override for the desktop viewport', async () => {
    const harness = createHarness();

    await harness.service.apply(7, { colorScheme: 'light', viewport: 'desktop' });

    expect(harness.methods()).toEqual([
      'Emulation.setEmulatedMedia',
      'Emulation.clearDeviceMetricsOverride',
    ]);
  });

  it('releases the preview-emulation attachment when every override is cleared', async () => {
    const harness = createHarness();
    await harness.service.apply(7, { colorScheme: 'dark', viewport: 'mobile-390' });
    expect(harness.attachments.holds(7, 'preview-emulation')).toBe(true);

    const result = await harness.service.apply(7, DEFAULT_PREVIEW_EMULATION_STATE);

    expect(result).toEqual({ tabId: 7, ...DEFAULT_PREVIEW_EMULATION_STATE });
    expect(harness.attachments.holds(7, 'preview-emulation')).toBe(false);
    expect(harness.detached).toEqual([7]);
    expect(harness.methods().slice(-2)).toEqual([
      'Emulation.setEmulatedMedia',
      'Emulation.clearDeviceMetricsOverride',
    ]);
  });

  it('reports a cdp-conflict without sending any command when the attach fails (E-01)', async () => {
    const harness = createHarness({
      attachError: new Error('Another debugger is already attached to the tab'),
    });

    const result = await harness.service.apply(7, { colorScheme: 'dark', viewport: 'desktop' });

    expect(result).toEqual({
      tabId: 7,
      colorScheme: null,
      viewport: 'desktop',
      error: 'cdp-conflict',
    });
    expect(harness.commands).toHaveLength(0);
  });

  it('serializes rapid applies per tab and keeps the last state (E-10)', async () => {
    const harness = createHarness();

    await Promise.all([
      harness.service.apply(7, { colorScheme: 'dark', viewport: 'desktop' }),
      harness.service.apply(7, { colorScheme: 'light', viewport: 'desktop' }),
    ]);

    const mediaValues = harness.commands
      .filter((command) => command.method === 'Emulation.setEmulatedMedia')
      .map((command) => (command.params as { features: { value?: string }[] }).features[0]?.value);
    expect(mediaValues).toEqual(['dark', 'light']);
    expect(harness.service.stateOf(7)).toEqual({ colorScheme: 'light', viewport: 'desktop' });
  });

  it('broadcasts detached and resets the state on an external detach (FR-07)', async () => {
    const harness = createHarness();
    await harness.service.apply(7, { colorScheme: 'dark', viewport: 'desktop' });
    harness.broadcast.mockClear();

    harness.emitDetach(7, 'canceled_by_user');

    expect(harness.broadcast).toHaveBeenCalledWith({
      type: FEATURE_MESSAGE_TYPES.PREVIEW_EMULATION_RESULT,
      payload: { tabId: 7, ...DEFAULT_PREVIEW_EMULATION_STATE, error: 'detached' },
      tabId: 7,
      frameId: 0,
    });
    expect(harness.service.stateOf(7)).toEqual(DEFAULT_PREVIEW_EMULATION_STATE);
  });

  it('releases the attachment and drops the state on tab removal (FR-07)', async () => {
    const harness = createHarness();
    await harness.service.apply(7, { colorScheme: null, viewport: 'mobile-390' });

    harness.service.onTabRemoved(7);

    expect(harness.attachments.holds(7, 'preview-emulation')).toBe(false);
    expect(harness.detached).toEqual([7]);
    expect(harness.service.stateOf(7)).toEqual(DEFAULT_PREVIEW_EMULATION_STATE);
  });

  it('re-applies the two emulation commands on navigation without detaching (FR-08)', async () => {
    const harness = createHarness();
    await harness.service.apply(7, { colorScheme: 'dark', viewport: 'mobile-390' });
    harness.commands.length = 0;

    await harness.service.onTabNavigated(7);

    expect(harness.methods()).toEqual([
      'Emulation.setEmulatedMedia',
      'Emulation.setDeviceMetricsOverride',
    ]);
    expect(harness.detached).toEqual([]);
    expect(harness.service.stateOf(7)).toEqual({ colorScheme: 'dark', viewport: 'mobile-390' });
  });
});
