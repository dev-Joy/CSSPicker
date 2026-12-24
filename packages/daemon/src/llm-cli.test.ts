import { EventEmitter } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LLM_PROVIDER_IDS } from '@csspicker/shared';
import { nodeFsDeps } from './fs-deps.js';
import { readHiddenLine, runLlmCli } from './llm-cli.js';
import { ensureRuntimeDir } from './runtime-file.js';
import { LLM_PROVIDER_ADAPTERS } from './style-preview/provider.js';
import { createTempHome, removeTempHome } from './testing/daemon-harness.js';

const KEYS = {
  anthropic: 'fake-anthropic-key-0001',
  google: 'fake-google-key-000002',
  openai: 'fake-openai-key-000003',
} as const;

let home = '';
beforeEach(async () => {
  home = await createTempHome();
});
afterEach(() => removeTempHome(home));

const file = (): string => join(home, '.csspicker', 'llm-config.json');

const run = async (
  args: readonly string[],
  options: { answers?: Array<string | null>; key?: string | null; tty?: boolean } = {},
): Promise<{ code: number; output: string; hiddenPrompts: number }> => {
  const answers = [...(options.answers ?? [])];
  let output = '';
  let hiddenPrompts = 0;
  const append = (text: string): void => {
    output += text;
  };
  const code = await runLlmCli({
    args,
    homeDir: home,
    stdinIsTTY: options.tty ?? true,
    stdoutIsTTY: true,
    write: append,
    writeErr: append,
    prompt: async (question) => {
      append(question);
      return answers.shift() ?? null;
    },
    promptHidden: async (question) => {
      append(question);
      hiddenPrompts += 1;
      return options.key ?? null;
    },
  });
  return { code, output, hiddenPrompts };
};

const expectNoKeys = (text: string): void => {
  for (const key of Object.values(KEYS)) {
    expect(text).not.toContain(key);
  }
};

describe('runLlmCli', () => {
  it.each(LLM_PROVIDER_IDS)(
    'llm set %s shows the transfer notice, saves after consent and never prints the key (AC-13, AC-14)',
    async (provider) => {
      const result = await run(['set', provider], { answers: ['y'], key: ` ${KEYS[provider]} ` });
      expect(result.code).toBe(0);
      expect(result.output).toContain(LLM_PROVIDER_ADAPTERS[provider].displayName);
      expect(result.output).toContain('자체 정책에 따라');
      expect(result.output).toContain('화면 텍스트');
      for (const sent of ['요청 문장', '이미 적용한 CSS 선언', '화면 크기', '직계 자식 수']) {
        expect(result.output).toContain(sent);
      }
      expect(result.output).toContain('요금');
      expect(result.output.includes('워크스페이스 범위 키만')).toBe(provider === 'anthropic');
      expectNoKeys(result.output);
      expect(JSON.parse(await readFile(file(), 'utf8'))).toMatchObject({
        activeProvider: provider,
        providers: { [provider]: { apiKey: KEYS[provider], consentedAt: expect.any(String) } },
      });
    },
  );

  it.each([['n'], [''], [null]])(
    'does not ask for or save the key without consent (answer %j) (AC-14)',
    async (answer) => {
      const result = await run(['set', 'openai'], { answers: [answer], key: KEYS.openai });
      expect(result.code).toBe(1);
      expect(result.hiddenPrompts).toBe(0);
      expect(await nodeFsDeps.exists(file())).toBe(false);
    },
  );

  it('refuses llm set without a TTY and saves nothing (AC-13)', async () => {
    const result = await run(['set', 'openai'], { answers: ['y'], key: KEYS.openai, tty: false });
    expect(result.code).not.toBe(0);
    expect(result.hiddenPrompts).toBe(0);
    expect(await nodeFsDeps.exists(file())).toBe(false);
  });

  it('lets the user choose the provider when it is omitted', async () => {
    expect((await run(['set'], { answers: ['2', 'y'], key: KEYS.google })).code).toBe(0);
    expect((await run(['status'])).output).toContain('Google: 등록됨 (사용 중');
    expect((await run(['set'], { answers: ['9'], key: KEYS.openai })).code).toBe(1);
  });

  it('does not save when the key input is aborted or malformed', async () => {
    expect((await run(['set', 'openai'], { answers: ['y'], key: null })).code).toBe(1);
    const malformed = await run(['set', 'openai'], { answers: ['y'], key: 'bad key with spaces' });
    expect(malformed.code).toBe(1);
    expect(malformed.output).not.toContain('bad key with spaces');
    expect(await nodeFsDeps.exists(file())).toBe(false);
  });

  it('rejects a key passed as an argument without echoing it (AC-13)', async () => {
    for (const args of [
      ['set', KEYS.openai],
      ['set', 'openai', KEYS.openai],
      [KEYS.openai],
      ['status', KEYS.openai],
    ]) {
      const result = await run(args, { answers: ['y'], key: KEYS.openai });
      expect(result.code).toBe(1);
      expect(result.output).toContain('사용법');
      expectNoKeys(result.output);
    }
    expect(await nodeFsDeps.exists(file())).toBe(false);
  });

  it('switches with use, rejects unregistered providers and never auto-switches on clear (AC-24)', async () => {
    await run(['set', 'anthropic'], { answers: ['y'], key: KEYS.anthropic });
    await run(['set', 'google'], { answers: ['y'], key: KEYS.google });
    expect((await run(['status'])).output).toContain('Google: 등록됨 (사용 중');
    expect((await run(['use', 'anthropic'])).code).toBe(0);
    const before = await readFile(file(), 'utf8');
    expect((await run(['use', 'openai'])).code).toBe(1);
    expect(await readFile(file(), 'utf8')).toBe(before);
    expect((await run(['clear', 'anthropic'])).code).toBe(0);
    const status = await run(['status']);
    expect(status.output).toContain('Anthropic: 미등록');
    expect(status.output).toContain('Google: 등록됨\n');
    expect(status.output).toContain('사용 중인 회사가 없습니다');
    expectNoKeys(status.output);
  });

  it('confirms before clearing every key', async () => {
    await run(['set', 'anthropic'], { answers: ['y'], key: KEYS.anthropic });
    expect((await run(['clear'], { answers: ['n'] })).code).toBe(1);
    expect((await run(['clear'], { answers: ['y'], tty: false })).code).toBe(1);
    expect(await readFile(file(), 'utf8')).toContain(KEYS.anthropic);
    expect((await run(['clear'], { answers: ['y'] })).code).toBe(0);
    expect(await readFile(file(), 'utf8')).not.toContain(KEYS.anthropic);
  });

  it('asks before replacing a corrupted file and never prints its content (AC-13)', async () => {
    await ensureRuntimeDir(home);
    const broken = `{"apiKey": ${KEYS.google}`;
    await writeFile(file(), broken);
    const declined = await run(['set', 'openai'], { answers: ['n'], key: KEYS.openai });
    expect(declined.code).toBe(1);
    expect(declined.output).toContain('다른 키가 사라집니다');
    expect(await readFile(file(), 'utf8')).toBe(broken);
    expect((await run(['clear', 'google'])).code).toBe(1);
    const accepted = await run(['set', 'openai'], { answers: ['y', 'y'], key: KEYS.openai });
    expect(accepted.code).toBe(0);
    expectNoKeys(declined.output + accepted.output);
  });
});

describe('readHiddenLine', () => {
  const createTerminal = () => {
    const modes: boolean[] = [];
    let output = '';
    const input = Object.assign(new EventEmitter(), {
      isRaw: false,
      setRawMode(mode: boolean) {
        modes.push(mode);
        return input;
      },
      resume: () => input,
      pause: () => input,
    });
    return {
      modes,
      input,
      text: () => output,
      read: () =>
        readHiddenLine('key: ', input as never, {
          write: ((text: string) => {
            output += text;
            return true;
          }) as never,
        }),
    };
  };

  it('reads a line without echoing it and restores the terminal mode', async () => {
    const terminal = createTerminal();
    const pending = terminal.read();
    terminal.input.emit('data', Buffer.from('secrex'));
    terminal.input.emit('data', Buffer.from('\u007ft\r'));
    expect(await pending).toBe('secret');
    expect(terminal.text()).toBe('key: \n');
    expect(terminal.modes).toEqual([true, false]);
    expect(terminal.input.listenerCount('data')).toBe(0);
  });

  it.each([
    ['Ctrl+C', (input: EventEmitter) => input.emit('data', Buffer.from('abc\u0003'))],
    ['end of input', (input: EventEmitter) => input.emit('end')],
  ])('returns null and restores the terminal mode on %s', async (_name, interrupt) => {
    const terminal = createTerminal();
    const pending = terminal.read();
    interrupt(terminal.input);
    expect(await pending).toBeNull();
    expect(terminal.modes).toEqual([true, false]);
  });
});
