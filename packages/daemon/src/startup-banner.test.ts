import { describe, expect, it } from 'vitest';
import { formatStartupBanner } from './startup-banner.js';

const token = 'T0ken-Value_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';

describe('formatStartupBanner (NFR-02 · AC-04)', () => {
  it('prints only the one-time /pair?code= URL once to stdout on a TTY', () => {
    const banner = formatStartupBanner({ isTTY: true, port: 19520, pairCode: 'one-time-code' });
    expect(banner.stream).toBe('stdout');
    expect(banner.text).toContain('http://127.0.0.1:19520/pair?code=one-time-code');
    expect(banner.text.split('/pair?code=')).toHaveLength(2);
    expect(banner.text).toContain('Script mode: http://127.0.0.1:19520/inspector.js');
    expect(banner.text).not.toContain(token);
  });

  it('prints only the base URL and the pair CLI hint to stderr when stdout is not a TTY', () => {
    const banner = formatStartupBanner({ isTTY: false, port: 19521, pairCode: 'hidden-code' });
    expect(banner.stream).toBe('stderr');
    expect(banner.text).not.toContain(token);
    expect(banner.text).not.toContain('hidden-code');
    expect(banner.text).not.toContain('/pair?code=');
    expect(banner.text).toContain('http://127.0.0.1:19521');
    expect(banner.text).toContain('Script mode: http://127.0.0.1:19521/inspector.js');
    expect(banner.text).toContain('csspicker-daemon pair');
  });
});
