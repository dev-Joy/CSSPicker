import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmbedAuthMode, resolveEmbedConfig } from './config';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('resolveEmbedConfig', () => {
  it('resolves same-origin proxy mode from /__csspicker/inspector.js', () => {
    const config = resolveEmbedConfig({
      scriptSrc: '/__csspicker/inspector.js',
      location: { origin: 'http://localhost:5173', host: 'localhost:5173', protocol: 'http:' },
    });
    expect(config).toEqual({
      authMode: EmbedAuthMode.PROXY,
      apiBase: '/__csspicker/api',
      wsUrl: 'ws://localhost:5173/__csspicker/ws',
      defaultDock: 'floating',
    });
  });

  it('uses wss for an https proxy dev server', () => {
    const config = resolveEmbedConfig({
      scriptSrc: 'https://app.example.test/__csspicker/inspector.js',
      location: {
        origin: 'https://app.example.test',
        host: 'app.example.test',
        protocol: 'https:',
      },
    });
    expect(config).toMatchObject({
      authMode: EmbedAuthMode.PROXY,
      wsUrl: 'wss://app.example.test/__csspicker/ws',
    });
  });

  it('resolves bootstrap mode for a loopback /inspector.js URL', () => {
    expect(resolveEmbedConfig({ scriptSrc: 'http://127.0.0.1:49152/inspector.js' })).toEqual({
      authMode: EmbedAuthMode.BOOTSTRAP,
      apiBase: 'http://127.0.0.1:49152',
      wsUrl: 'ws://127.0.0.1:49152/ws',
      defaultDock: 'floating',
    });
    expect(
      resolveEmbedConfig({
        scriptSrc: 'https://localhost/inspector.js',
        location: { origin: 'https://localhost', host: 'localhost', protocol: 'https:' },
      }),
    ).toMatchObject({
      authMode: EmbedAuthMode.BOOTSTRAP,
      apiBase: 'https://localhost',
      wsUrl: 'wss://localhost/ws',
    });
    expect(resolveEmbedConfig({ scriptSrc: 'http://[::1]:49152/inspector.js' })).toMatchObject({
      authMode: EmbedAuthMode.BOOTSTRAP,
      apiBase: 'http://[::1]:49152',
    });
  });

  it('returns null for foreign origins, unrelated paths and non-loopback script hosts', () => {
    expect(
      resolveEmbedConfig({
        scriptSrc: 'https://evil.example/inspector.js',
        location: { origin: 'https://evil.example', host: 'evil.example', protocol: 'https:' },
      }),
    ).toBeNull();
    expect(
      resolveEmbedConfig({
        scriptSrc: 'https://cdn.example.test/inspector.js',
        location: { origin: 'http://localhost:5173', host: 'localhost:5173', protocol: 'http:' },
      }),
    ).toBeNull();
    expect(
      resolveEmbedConfig({
        scriptSrc: '/assets/app.js',
        location: { origin: 'http://localhost:5173', host: 'localhost:5173', protocol: 'http:' },
      }),
    ).toBeNull();
    expect(
      resolveEmbedConfig({
        scriptSrc: 'https://evil.example/__csspicker/inspector.js',
        location: { origin: 'http://localhost:5173', host: 'localhost:5173', protocol: 'http:' },
      }),
    ).toBeNull();
    expect(resolveEmbedConfig({ scriptSrc: 'not a url' })).toBeNull();
  });

  it('resolves bootstrap for a localhost script on an [::1] page and skips non-loopback pages', () => {
    expect(
      resolveEmbedConfig({
        scriptSrc: 'http://localhost:49152/inspector.js',
        location: { origin: 'http://[::1]:5173', host: '[::1]:5173', protocol: 'http:' },
      }),
    ).toEqual({
      authMode: EmbedAuthMode.BOOTSTRAP,
      apiBase: 'http://localhost:49152',
      wsUrl: 'ws://localhost:49152/ws',
      defaultDock: 'floating',
    });
    expect(
      resolveEmbedConfig({
        scriptSrc: 'http://127.0.0.1:49152/inspector.js',
        location: {
          origin: 'https://app.example.com',
          host: 'app.example.com',
          protocol: 'https:',
        },
      }),
    ).toBeNull();
  });

  it('falls back to scanning document scripts in reverse for /inspector.js', () => {
    vi.spyOn(document, 'currentScript', 'get').mockReturnValue(null);
    vi.spyOn(document, 'scripts', 'get').mockReturnValue([
      { src: '/assets/app.js' },
      { src: 'http://127.0.0.1:49152/inspector.js' },
    ] as unknown as HTMLCollectionOf<HTMLScriptElement>);
    expect(resolveEmbedConfig()).toMatchObject({
      authMode: EmbedAuthMode.BOOTSTRAP,
      apiBase: 'http://127.0.0.1:49152',
    });
  });

  it('uses document.currentScript when present and prefers explicit scriptSrc', () => {
    vi.spyOn(document, 'currentScript', 'get').mockReturnValue({
      src: 'http://127.0.0.1:49152/inspector.js',
    } as HTMLScriptElement);
    expect(resolveEmbedConfig()).toMatchObject({ authMode: EmbedAuthMode.BOOTSTRAP });
    expect(
      resolveEmbedConfig({
        scriptSrc: '/__csspicker/inspector.js',
        location: { origin: 'http://localhost:3000', host: 'localhost:3000', protocol: 'http:' },
      }),
    ).toMatchObject({ authMode: EmbedAuthMode.PROXY });
  });

  it('returns null when no script source is discoverable', () => {
    expect(resolveEmbedConfig()).toBeNull();
  });
});
