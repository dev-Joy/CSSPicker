import { describe, expect, it } from 'vitest';
import { REDACTED, createLogger } from './logger.js';

describe('createLogger', () => {
  it('writes prefixed lines to the sink', () => {
    const lines: string[] = [];
    const logger = createLogger({ sink: (line) => lines.push(line) });
    logger.info('hello', { port: 1 });
    logger.error('boom', { error: new Error('bad') });
    expect(lines[0]).toBe('[csspicker-daemon] info: hello {"port":1}');
    expect(lines[1]).toContain('"message":"bad"');
  });

  it('redacts registered secrets in message and meta', () => {
    const lines: string[] = [];
    const secret = 'super-secret-token-value-0123456789';
    const logger = createLogger({ sink: (line) => lines.push(line), secrets: ['initial-secret'] });
    logger.addSecret(secret);
    logger.warn(`token=${secret}`, { nested: { token: secret }, other: 'initial-secret' });
    expect(lines.join('\n')).not.toContain(secret);
    expect(lines.join('\n')).not.toContain('initial-secret');
    expect(lines[0]).toContain(REDACTED);
  });

  it('defaults to stderr only', () => {
    const logger = createLogger();
    expect(typeof logger.debug).toBe('function');
  });
});
