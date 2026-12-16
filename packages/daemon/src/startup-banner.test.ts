import { describe, expect, it } from 'vitest';
import {
  DAEMON_START_COMMAND,
  formatAlreadyRunningNotice,
  formatScriptSnippet,
  formatStartupBanner,
} from './startup-banner.js';

const token = 'T0ken-Value_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';

describe('formatStartupBanner (NFR-02 · AC-04)', () => {
  it('prints only the one-time /pair?code= URL once to stdout on a TTY', () => {
    const banner = formatStartupBanner({ isTTY: true, port: 19520, pairCode: 'one-time-code' });
    expect(banner.stream).toBe('stdout');
    expect(banner.text).toContain('http://127.0.0.1:19520/pair?code=one-time-code');
    expect(banner.text.split('/pair?code=')).toHaveLength(2);
    expect(banner.text).toContain('<script src="http://127.0.0.1:19520/inspector.js"></script>');
    expect(banner.text).not.toContain(token);
  });

  it('prints only the base URL and the pair CLI hint to stderr when stdout is not a TTY', () => {
    const banner = formatStartupBanner({ isTTY: false, port: 19521, pairCode: 'hidden-code' });
    expect(banner.stream).toBe('stderr');
    expect(banner.text).not.toContain(token);
    expect(banner.text).not.toContain('hidden-code');
    expect(banner.text).not.toContain('/pair?code=');
    expect(banner.text).toContain('http://127.0.0.1:19521');
    expect(banner.text).toContain('<script src="http://127.0.0.1:19521/inspector.js"></script>');
    expect(banner.text).toContain('csspicker-daemon pair');
    for (const line of banner.text.trimEnd().split('\n')) {
      expect(line.startsWith('[csspicker-daemon] ')).toBe(true);
    }
  });
});

describe('script snippet banner (T-07)', () => {
  const snippet = formatScriptSnippet(49152);

  it('formats the one-line script snippet and the start command', () => {
    expect(snippet).toBe('<script src="http://127.0.0.1:49152/inspector.js"></script>');
    expect(DAEMON_START_COMMAND).toBe('pnpm daemon');
  });

  it('puts the snippet before the optional pairing URL and never prints a token', () => {
    const banner = formatStartupBanner({ isTTY: true, port: 49152, pairCode: 'code-1' });
    expect(banner.text).toContain(snippet);
    expect(banner.text.indexOf(snippet)).toBeLessThan(banner.text.indexOf('/pair?code='));
    expect(banner.text).not.toContain(token);
    expect(banner.text).not.toContain('Note: default port');
    expect(banner.text).not.toContain('Warning: inspector bundle not found');
  });

  it('keeps pair codes out of the non-TTY banner', () => {
    const banner = formatStartupBanner({ isTTY: false, port: 49152, pairCode: 'code-2' });
    expect(banner.text).toContain(snippet);
    expect(banner.text).not.toContain('code-2');
  });

  it('notes a non-default port and a missing inspector bundle', () => {
    for (const isTTY of [true, false]) {
      const banner = formatStartupBanner({ isTTY, port: 49153, inspectorBundleMissing: true });
      expect(banner.text).toContain(formatScriptSnippet(49153));
      expect(banner.text).toContain('Note: default port 49152 is busy');
      expect(banner.text).toContain('Warning: inspector bundle not found');
    }
  });

  it('re-prints the snippet when a daemon is already running', () => {
    expect(formatAlreadyRunningNotice(49152)).toContain(snippet);
  });
});
