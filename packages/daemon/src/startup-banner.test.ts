import { describe, expect, it } from 'vitest';
import { formatStartupBanner } from './startup-banner.js';

const token = 'T0ken-Value_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';

describe('formatStartupBanner', () => {
  it('prints the token and /pair URL once to stdout on a TTY', () => {
    const banner = formatStartupBanner({ isTTY: true, port: 19520, token });
    expect(banner.stream).toBe('stdout');
    expect(banner.text.split(token)).toHaveLength(2);
    expect(banner.text).toContain('http://127.0.0.1:19520/pair');
  });

  it('never includes the token when stdout is not a TTY and writes to stderr', () => {
    const banner = formatStartupBanner({ isTTY: false, port: 19521, token });
    expect(banner.stream).toBe('stderr');
    expect(banner.text).not.toContain(token);
    expect(banner.text).toContain('http://127.0.0.1:19521/pair');
  });
});
