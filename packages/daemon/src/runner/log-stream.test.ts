import { describe, expect, it, vi } from 'vitest';
import type { RunLogEntry } from '@csspicker/shared';
import { createRunLogStream, stripAnsi } from './log-stream.js';

const TOKEN = 'a'.repeat(64);

const setup = (overrides: { chunkBytes?: number; maxBytes?: number; secrets?: string[] } = {}) => {
  const entries: RunLogEntry[] = [];
  const stream = createRunLogStream({
    secrets: () => overrides.secrets ?? [TOKEN],
    sink: (entry) => entries.push(entry),
    now: () => 0,
    ...(overrides.chunkBytes === undefined ? {} : { chunkBytes: overrides.chunkBytes }),
    ...(overrides.maxBytes === undefined ? {} : { maxBytes: overrides.maxBytes }),
  });
  return { entries, stream };
};

describe('createRunLogStream', () => {
  it('batches output for 100ms', () => {
    vi.useFakeTimers();
    try {
      const { entries, stream } = setup({ secrets: [] });
      stream.write('stdout', Buffer.from('hello '));
      stream.write('stdout', Buffer.from('world'));
      expect(entries).toHaveLength(0);
      vi.advanceTimersByTime(100);
      expect(entries.map((entry) => entry.text)).toEqual(['hello world']);
      expect(entries[0]?.seq).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('splits chunks by byte size without breaking multibyte characters', () => {
    const { entries, stream } = setup({ chunkBytes: 4, secrets: [] });
    const korean = Buffer.from('가나다', 'utf8');
    stream.write('stderr', korean.subarray(0, 4));
    stream.write('stderr', korean.subarray(4));
    stream.flush(true);
    expect(entries.map((entry) => entry.text)).toEqual(['가', '나', '다']);
    expect(entries.every((entry) => entry.stream === 'stderr')).toBe(true);
  });

  it('redacts a token split across flushes', () => {
    const { entries, stream } = setup();
    stream.write('stdout', `token=${TOKEN.slice(0, 30)}`);
    stream.flush(false);
    stream.write('stdout', `${TOKEN.slice(30)} done`);
    stream.flush(true);
    const text = entries.map((entry) => entry.text).join('');
    expect(text).not.toContain(TOKEN.slice(0, 20));
    expect(text).toContain('token=[REDACTED] done');
  });

  it('strips ANSI escape sequences', () => {
    expect(stripAnsi('\u001b[31mred\u001b[0m \u001b]0;title\u0007ok')).toBe('red ok');
    const { entries, stream } = setup({ secrets: [] });
    stream.write('stdout', '\u001b[1mbold\u001b[22m');
    stream.flush(true);
    expect(entries[0]?.text).toBe('bold');
  });

  it('emits a single truncated marker after the byte limit and drops the rest', () => {
    const { entries, stream } = setup({ maxBytes: 10, chunkBytes: 4, secrets: [] });
    stream.write('stdout', '0123456789ABCDEF');
    stream.flush(false);
    stream.write('stdout', 'more');
    stream.flush(true);
    const marker = entries.filter((entry) => entry.truncated === true);
    expect(marker).toHaveLength(1);
    expect(entries.at(-1)?.truncated).toBe(true);
    expect(entries.map((entry) => entry.text).join('')).toBe('01234567[log truncated]');
  });
});

describe('partialSecretSuffixLength', () => {
  it('only holds back a tail that could start a secret', async () => {
    const { partialSecretSuffixLength } = await import('./log-stream.js');
    expect(partialSecretSuffixLength('hello', [TOKEN])).toBe(0);
    expect(partialSecretSuffixLength('id=aaa', [TOKEN])).toBe(3);
    expect(partialSecretSuffixLength(TOKEN, [TOKEN])).toBe(63);
  });
});
