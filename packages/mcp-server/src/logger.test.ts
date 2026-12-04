import { afterEach, describe, expect, it, vi } from 'vitest';
import { REDACTED, createLogger } from './logger.js';

describe('createLogger (stderr only, FR-13)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes to stderr by default and never to stdout', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const stdout = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    createLogger().info('hello', { a: 1 });
    expect(stderr).toHaveBeenCalledWith('[csspicker-mcp] info: hello {"a":1}\n');
    expect(stdout).not.toHaveBeenCalled();
  });

  it('redacts registered secrets in messages and meta', () => {
    const lines: string[] = [];
    const logger = createLogger({ sink: (line) => lines.push(line) });
    const secret = 's'.repeat(43);
    logger.addSecret(secret);
    logger.addSecret('');
    logger.warn(`token ${secret}`, { token: secret, error: new Error(secret) });
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain(secret);
    expect(lines[0]).toContain(REDACTED);
  });
});
