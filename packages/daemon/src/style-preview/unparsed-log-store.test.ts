import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_UNPARSED_REQUESTS, type UnparsedRequestInput } from '@csspicker/shared';
import { nodeFsDeps, type FsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { createTempHome, removeTempHome } from '../testing/daemon-harness.js';
import { createUnparsedLogStore, type UnparsedLogStore } from './unparsed-log-store.js';

const MARKER = '비밀구절';

let home = '';
let logs: string[] = [];

const file = (): string => join(home, '.csspicker', 'unparsed-requests.json');
const createStore = (fs: FsDeps = nodeFsDeps): UnparsedLogStore =>
  createUnparsedLogStore({
    homeDir: home,
    fs,
    logger: createLogger({ sink: (line) => logs.push(line) }),
  });
const entry = (
  text: string,
  reason: UnparsedRequestInput['reason'] = 'unresolved-value',
): UnparsedRequestInput => ({ text, reason });
const writeRaw = async (content: string): Promise<void> => {
  await mkdir(join(home, '.csspicker'), { recursive: true });
  await writeFile(file(), content);
};
const enabledStore = async (...texts: string[]): Promise<UnparsedLogStore> => {
  const store = createStore();
  await store.setEnabled(true);
  for (const text of texts) {
    await store.append([entry(text)]);
  }
  return store;
};
const listOf = async (store: UnparsedLogStore): Promise<Array<[string, number]>> =>
  (await store.read()).entries.map(({ text, count }) => [text, count]);

beforeEach(async () => {
  home = await createTempHome();
  logs = [];
});

afterEach(() => removeTempHome(home));

describe('createUnparsedLogStore', () => {
  it('is off by default and never creates a file while off (AC-1)', async () => {
    const store = createStore();
    expect(await store.read()).toEqual({ enabled: false, entries: [] });
    expect(await store.append([entry(MARKER)])).toBe(0);
    await store.setEnabled(false);
    await store.clear();
    await expect(stat(file())).rejects.toThrow();
    expect(logs).toEqual([]);
  });

  it('stores only text, reason and count with 0600 permissions (AC-7, AC-12)', async () => {
    const store = await enabledStore();
    expect(await store.append([entry('예쁘게 해줘', 'relative-or-ambiguous')])).toBe(1);
    expect(JSON.parse(await readFile(file(), 'utf8'))).toEqual({
      enabled: true,
      entries: [{ text: '예쁘게 해줘', reason: 'relative-or-ambiguous', count: 1 }],
    });
    if (process.platform !== 'win32') {
      expect((await stat(file())).mode & 0o777).toBe(0o600);
      expect((await stat(join(home, '.csspicker'))).mode & 0o777).toBe(0o700);
    }
    expect(await readdir(join(home, '.csspicker'))).toEqual(['unparsed-requests.json']);
  });

  it('counts a repeated phrase, keeps the newest reason and moves it last (AC-4)', async () => {
    const store = await enabledStore('가나', '다라');
    await store.append([entry('가나', 'invalid-value')]);
    expect((await store.read()).entries).toEqual([
      { text: '다라', reason: 'unresolved-value', count: 1 },
      { text: '가나', reason: 'invalid-value', count: 2 },
    ]);
  });

  it('replaces the previous last phrase when it is a prefix of the new one (AC-3)', async () => {
    const store = await enabledStore('예쁘', '예쁘게 해줘');
    expect(await listOf(store)).toEqual([['예쁘게 해줘', 1]]);
    // 마지막이 아닌 앞부분은 그대로 둔다.
    await store.append([entry('모서리')]);
    await store.append([entry('예쁘게 해줘요')]);
    expect(await listOf(store)).toEqual([
      ['예쁘게 해줘', 1],
      ['모서리', 1],
      ['예쁘게 해줘요', 1],
    ]);
  });

  it('does not merge phrases of the same request', async () => {
    const store = await enabledStore('글자');
    await store.append([entry('글자'), entry('글자 멋지게')]);
    expect(await listOf(store)).toEqual([
      ['글자', 2],
      ['글자 멋지게', 1],
    ]);
  });

  it('counts a phrase once per request', async () => {
    const store = await enabledStore();
    expect(await store.append([entry('가나'), entry('가나')])).toBe(1);
    expect(await listOf(store)).toEqual([['가나', 1]]);
  });

  it('removes control characters and drops phrases that become empty', async () => {
    const store = await enabledStore();
    expect(await store.append([entry('가\u0000나'), entry('\u0001\u0002')])).toBe(1);
    expect(await listOf(store)).toEqual([['가나', 1]]);
  });

  it('keeps the newest 200 phrases (AC-10)', async () => {
    const entries = Array.from({ length: MAX_UNPARSED_REQUESTS }, (_, index) => ({
      ...entry(`구절-${index}번`),
      count: 1,
    }));
    await writeRaw(JSON.stringify({ enabled: true, entries }));
    const store = createStore();
    await store.append([entry('새 구절')]);
    const list = await listOf(store);
    expect(list).toHaveLength(MAX_UNPARSED_REQUESTS);
    expect(list[0]?.[0]).toBe('구절-1번');
    expect(list.at(-1)?.[0]).toBe('새 구절');
  });

  it('keeps the list when turned off and keeps the setting when cleared (AC-8, AC-9)', async () => {
    const store = await enabledStore('가나');
    expect(await store.setEnabled(false)).toMatchObject({ enabled: false, entries: [{}] });
    expect(await store.append([entry('다라')])).toBe(0);
    expect(await listOf(store)).toEqual([['가나', 1]]);
    await store.setEnabled(true);
    expect(await store.clear()).toEqual({ enabled: true, entries: [] });
    expect(await createStore().read()).toEqual({ enabled: true, entries: [] });
    expect(await readFile(file(), 'utf8')).not.toContain('가나');
  });

  it('keeps every phrase of concurrent requests', async () => {
    const store = await enabledStore();
    await Promise.all(
      Array.from({ length: 10 }, (_, index) => store.append([entry(`${index}번 구절`)])),
    );
    expect(await listOf(store)).toHaveLength(10);
  });

  it.each([
    ['broken JSON', `{"enabled": true, "entries": [${MARKER}`],
    [
      'unknown keys',
      JSON.stringify({ enabled: true, entries: [{ ...entry(MARKER), count: 1, url: 'x' }] }),
    ],
  ])('treats %s as off without logging its content (AC-12)', async (_name, content) => {
    await writeRaw(content);
    const store = createStore();
    expect(await store.read()).toEqual({ enabled: false, entries: [] });
    expect(await store.append([entry('가나')])).toBe(0);
    expect(await readFile(file(), 'utf8')).toBe(content);
    expect(logs.join('\n')).toContain('unparsed-requests.json');
    expect(logs.join('\n')).not.toContain(MARKER);
    expect(await store.setEnabled(true)).toEqual({ enabled: true, entries: [] });
    expect(await store.read()).toEqual({ enabled: true, entries: [] });
  });

  it('clears an unreadable file so that no phrase stays on disk', async () => {
    await writeRaw(`{"entries": [${MARKER}`);
    expect(await createStore().clear()).toEqual({ enabled: false, entries: [] });
    expect(await readFile(file(), 'utf8')).not.toContain(MARKER);
  });

  it('hides the cause of a write failure and keeps the file and the queue usable (AC-11, AC-12)', async () => {
    await enabledStore('가나');
    const writeFileMock = vi
      .fn(nodeFsDeps.writeFile)
      .mockRejectedValueOnce(new Error(`ENOSPC ${MARKER}`));
    const store = createStore({ ...nodeFsDeps, writeFile: writeFileMock });
    const failed = store.append([entry(MARKER)]);
    const next = store.append([entry('다라')]);
    const error: unknown = await failed.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(Error);
    expect(`${String(error)} ${String((error as Error).cause)}`).not.toContain(MARKER);
    expect(await next).toBe(1);
    expect(await listOf(store)).toEqual([
      ['가나', 1],
      ['다라', 1],
    ]);
    expect(logs.join('\n')).not.toContain(MARKER);
  });
});
