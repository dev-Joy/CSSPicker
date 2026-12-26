import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeFsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { ensureRuntimeDir } from '../runtime-file.js';
import { createTempHome, removeTempHome } from '../testing/daemon-harness.js';
import { createLlmConfigStore, type LlmConfigStore } from './llm-config-store.js';

const ANTHROPIC_KEY = 'fake-anthropic-key-0001';
const GOOGLE_KEY = 'fake-google-key-000002';

let home = '';
let logs: string[] = [];

const file = (): string => join(home, '.csspicker', 'llm-config.json');
const createStore = (logger = createLogger({ sink: (line) => logs.push(line) })): LlmConfigStore =>
  createLlmConfigStore({ homeDir: home, fs: nodeFsDeps, logger, restrictAcl: () => undefined });

beforeEach(async () => {
  home = await createTempHome();
  logs = [];
});

afterEach(() => removeTempHome(home));

describe('createLlmConfigStore', () => {
  it('resolves setKey only after the pending restrictAcl completes (INT-20261225-003527 E-3)', async () => {
    const events: string[] = [];
    const store = createLlmConfigStore({
      homeDir: home,
      fs: nodeFsDeps,
      logger: createLogger({ sink: (line) => logs.push(line) }),
      restrictAcl: async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        events.push('acl:end');
      },
    });
    await store.setKey('anthropic', ANTHROPIC_KEY);
    events.push('setKey');
    expect(events).toEqual(['acl:end', 'setKey']);
  });

  it('reports not configured when the file does not exist', async () => {
    const store = createStore();
    expect(await store.readActive()).toBeNull();
    expect(await store.status()).toEqual({
      activeProvider: null,
      registered: [],
      corrupted: false,
    });
    expect(logs).toEqual([]);
  });

  it('stores keys with 0600 permissions and redacts them from logs (AC-13)', async () => {
    const logger = createLogger({ sink: (line) => logs.push(line) });
    const store = createStore(logger);
    await store.setKey('anthropic', ANTHROPIC_KEY);
    if (process.platform !== 'win32') {
      expect((await stat(file())).mode & 0o777).toBe(0o600);
    }
    logger.info(`value ${ANTHROPIC_KEY}`);
    expect(logs.join('\n')).not.toContain(ANTHROPIC_KEY);
    expect(Object.keys(JSON.parse(await readFile(file(), 'utf8')) as object)).toEqual([
      'activeProvider',
      'providers',
    ]);
  });

  it('activates the last registered provider and keeps earlier keys (AC-24)', async () => {
    const store = createStore();
    await store.setKey('anthropic', ANTHROPIC_KEY);
    await store.setKey('google', GOOGLE_KEY);
    expect(await store.readActive()).toEqual({ provider: 'google', apiKey: GOOGLE_KEY });
    expect((await store.status()).registered).toEqual(['anthropic', 'google']);
    expect(await store.use('anthropic')).toBe(true);
    expect(await store.readActive()).toEqual({ provider: 'anthropic', apiKey: ANTHROPIC_KEY });
  });

  it('picks up changes written by another process without restart (AC-24)', async () => {
    const daemonSide = createStore();
    const cliSide = createStore();
    await cliSide.setKey('anthropic', ANTHROPIC_KEY);
    expect((await daemonSide.readActive())?.provider).toBe('anthropic');
    await cliSide.setKey('google', GOOGLE_KEY);
    expect((await daemonSide.readActive())?.provider).toBe('google');
    expect(daemonSide.knownSecrets()).toEqual([ANTHROPIC_KEY, GOOGLE_KEY]);
  });

  it('rejects use for an unregistered provider without touching the file (AC-24)', async () => {
    const store = createStore();
    await store.setKey('anthropic', ANTHROPIC_KEY);
    const before = await readFile(file(), 'utf8');
    expect(await store.use('openai')).toBe(false);
    expect(await readFile(file(), 'utf8')).toBe(before);
  });

  it('does not switch to another provider when the active one is cleared (AC-24)', async () => {
    const store = createStore();
    await store.setKey('anthropic', ANTHROPIC_KEY);
    await store.setKey('google', GOOGLE_KEY);
    await store.clear('google');
    expect(await store.readActive()).toBeNull();
    expect(await store.status()).toEqual({
      activeProvider: null,
      registered: ['anthropic'],
      corrupted: false,
    });
    expect(await readFile(file(), 'utf8')).not.toContain(GOOGLE_KEY);
    // 삭제한 키도 프로세스가 끝날 때까지 마스킹 대상에 남는다.
    expect(store.knownSecrets()).toContain(GOOGLE_KEY);
    await store.clear();
    expect((await store.status()).registered).toEqual([]);
  });

  it.each([
    ['broken JSON', `{"apiKey": ${ANTHROPIC_KEY}`],
    ['unknown provider', JSON.stringify({ activeProvider: 'other', providers: {} })],
    [
      'key with a line break',
      JSON.stringify({
        activeProvider: 'anthropic',
        providers: { anthropic: { apiKey: `${ANTHROPIC_KEY}\nx`, consentedAt: 'now' } },
      }),
    ],
  ])(
    'treats a corrupted file (%s) as not configured without logging it (AC-13)',
    async (_name, content) => {
      await ensureRuntimeDir(home);
      await writeFile(file(), content);
      const store = createStore();
      expect(await store.readActive()).toBeNull();
      expect((await store.status()).corrupted).toBe(true);
      expect(logs.length).toBeGreaterThan(0);
      expect(logs.join('\n')).not.toContain('fake-anthropic');
    },
  );

  it.each([
    'short',
    `${ANTHROPIC_KEY} x`,
    `${ANTHROPIC_KEY}\n`,
    `${ANTHROPIC_KEY}키`,
    `"${ANTHROPIC_KEY}`,
  ])('rejects malformed keys without saving or echoing them (case %#)', async (key) => {
    const store = createStore();
    const error = await store.setKey('openai', key).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain(key);
    expect(await nodeFsDeps.exists(file())).toBe(false);
  });
});
