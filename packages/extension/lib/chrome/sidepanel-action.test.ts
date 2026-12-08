// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { enableActionOpensSidePanel } from './sidepanel-action';

describe('enableActionOpensSidePanel', () => {
  it('opens the side panel on action click', async () => {
    const setPanelBehavior = vi.fn().mockResolvedValue(undefined);

    await enableActionOpensSidePanel({ setPanelBehavior });

    expect(setPanelBehavior).toHaveBeenCalledTimes(1);
    expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true });
  });

  it('swallows setPanelBehavior rejection without throwing', async () => {
    const setPanelBehavior = vi.fn().mockRejectedValue(new Error('action-not-declared'));

    await expect(enableActionOpensSidePanel({ setPanelBehavior })).resolves.toBeUndefined();
    expect(setPanelBehavior).toHaveBeenCalledTimes(1);
  });

  it('does not throw when the sidePanel API is unavailable', async () => {
    await expect(enableActionOpensSidePanel(undefined)).resolves.toBeUndefined();
  });
});
