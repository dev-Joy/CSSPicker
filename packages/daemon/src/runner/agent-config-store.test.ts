import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DetectedAgent } from '@csspicker/shared';
import { nodeFsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { writePrivateFileAtomic } from '../runtime-file.js';
import { createTempHome, removeTempHome } from '../testing/daemon-harness.js';
import { createAgentConfigStore, selectActiveAgent } from './agent-config-store.js';

const homes: string[] = [];
const newHome = async (): Promise<string> => {
  const home = await createTempHome();
  homes.push(home);
  return home;
};

afterEach(async () => {
  await Promise.all(homes.splice(0).map((home) => removeTempHome(home)));
});

const logs: string[] = [];
const options = (homeDir: string) => ({
  homeDir,
  fs: nodeFsDeps,
  logger: createLogger({ sink: (line) => logs.push(line) }),
  restrictAcl: () => undefined,
});

const agent = (id: DetectedAgent['id'], available: boolean): DetectedAgent => ({
  id,
  displayName: id,
  available,
  version: null,
  binaryPath: null,
  reason: null,
});

describe('createAgentConfigStore', () => {
  it('resolves set only after the pending restrictAcl completes (INT-20261225-003527 E-3)', async () => {
    const events: string[] = [];
    const store = await createAgentConfigStore({
      ...options(await newHome()),
      restrictAcl: async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        events.push(`acl:end:${store.get()}`);
      },
    });
    await store.set('gemini');
    events.push(`set:${store.get()}`);
    expect(events).toEqual(['acl:end:auto', 'set:gemini']);
  });

  it('persists the preference with 0600 permissions across restarts', async () => {
    const home = await newHome();
    const store = await createAgentConfigStore(options(home));
    expect(store.get()).toBe('auto');
    await store.set('gemini');
    const file = join(home, '.csspicker', 'agent-config.json');
    if (process.platform !== 'win32') {
      expect((await stat(file)).mode & 0o777).toBe(0o600);
    }
    const reloaded = await createAgentConfigStore(options(home));
    expect(reloaded.get()).toBe('gemini');
  });

  it('falls back to auto on a corrupted file', async () => {
    const home = await newHome();
    await writePrivateFileAtomic(home, 'agent-config.json', '{not json', nodeFsDeps);
    expect((await createAgentConfigStore(options(home))).get()).toBe('auto');
    await writePrivateFileAtomic(home, 'agent-config.json', '{"preference":"vim"}', nodeFsDeps);
    expect((await createAgentConfigStore(options(home))).get()).toBe('auto');
  });

  it('keeps the in-memory preference when the disk write fails', async () => {
    const home = await newHome();
    const store = await createAgentConfigStore({
      ...options(home),
      fs: { ...nodeFsDeps, rename: () => Promise.reject(new Error('disk full')) },
    });
    await expect(store.set('gemini')).rejects.toThrow('disk full');
    expect(store.get()).toBe('auto');
  });
});

describe('selectActiveAgent', () => {
  const agents = [
    agent('claude', false),
    agent('codex', false),
    agent('opencode', true),
    agent('gemini', true),
  ];

  it('picks the first available agent by priority for auto', () => {
    expect(selectActiveAgent('auto', agents)).toBe('opencode');
    expect(selectActiveAgent('auto', [agent('claude', false)])).toBeNull();
  });

  it('does not fall back when the explicit preference is unavailable', () => {
    expect(selectActiveAgent('gemini', agents)).toBe('gemini');
    expect(selectActiveAgent('claude', agents)).toBeNull();
  });
});
