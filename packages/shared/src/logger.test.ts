import { describe, expect, it } from 'vitest';
import { LOG_LEVELS, createSharedLogger } from './logger.js';

const setup = (secrets?: readonly string[]) => {
  const lines: string[] = [];
  const logger = createSharedLogger({
    prefix: '[test]',
    sink: (line) => lines.push(line),
    ...(secrets === undefined ? {} : { secrets }),
  });
  return { lines, logger };
};

describe('createSharedLogger', () => {
  it('formats every level with the prefix and optional meta', () => {
    const { lines, logger } = setup();
    for (const level of LOG_LEVELS) {
      logger[level]('hello');
    }
    logger.info('with meta', { port: 1, error: new TypeError('bad') });
    expect(lines).toEqual([
      '[test] debug: hello',
      '[test] info: hello',
      '[test] warn: hello',
      '[test] error: hello',
      '[test] info: with meta {"port":1,"error":{"name":"TypeError","message":"bad"}}',
    ]);
  });

  it('redacts initial and later-added secrets in message and meta', () => {
    const { lines, logger } = setup(['', 'first']);
    logger.info('first second');
    logger.addSecret('');
    logger.addSecret('second');
    logger.warn('first', { nested: { value: 'x-second' } });
    expect(lines).toEqual([
      '[test] info: [REDACTED] second',
      '[test] warn: [REDACTED] {"nested":{"value":"x-[REDACTED]"}}',
    ]);
  });

  it('does not throw on circular meta', () => {
    const { lines, logger } = setup();
    const meta: Record<string, unknown> = {};
    meta.self = meta;
    logger.error('oops', meta);
    expect(lines).toEqual(['[test] error: oops "[unserializable meta]"']);
  });
});
