import { describe, expect, it } from 'vitest';
import { DaemonConfigError, resolveDaemonConfig } from './config.js';

const HOME = '/tmp/csspicker-home';

describe('resolveDaemonConfig', () => {
  it('uses defaults when env is empty', () => {
    expect(resolveDaemonConfig({}, HOME)).toEqual({
      startPort: 49152,
      portRangeEnd: 49161,
      claimTimeoutMs: 7_200_000,
      extensionIds: null,
      homeDir: HOME,
      runTimeoutMs: 120_000,
      inspectorBundlePath: null,
      llmBaseUrl: null,
    });
  });

  it('keeps the 49152..49161 window when CSSPICKER_PORT is inside it', () => {
    const config = resolveDaemonConfig({ CSSPICKER_PORT: '49157' }, HOME);
    expect(config.startPort).toBe(49157);
    expect(config.portRangeEnd).toBe(49161);
  });

  it('tries only the given port when CSSPICKER_PORT is outside the default window', () => {
    const config = resolveDaemonConfig({ CSSPICKER_PORT: '4000' }, HOME);
    expect(config.startPort).toBe(4000);
    expect(config.portRangeEnd).toBe(4000);
  });

  it.each(['0', '65536', 'abc', '12.5', '-1', '1e3'])('rejects CSSPICKER_PORT=%s', (value) => {
    expect(() => resolveDaemonConfig({ CSSPICKER_PORT: value }, HOME)).toThrow(DaemonConfigError);
  });

  it('parses CSSPICKER_CLAIM_TIMEOUT_MS and rejects invalid values', () => {
    expect(resolveDaemonConfig({ CSSPICKER_CLAIM_TIMEOUT_MS: '5000' }, HOME).claimTimeoutMs).toBe(
      5000,
    );
    expect(() => resolveDaemonConfig({ CSSPICKER_CLAIM_TIMEOUT_MS: '0' }, HOME)).toThrow(
      DaemonConfigError,
    );
    expect(() => resolveDaemonConfig({ CSSPICKER_CLAIM_TIMEOUT_MS: 'soon' }, HOME)).toThrow(
      DaemonConfigError,
    );
  });

  it('parses CSSPICKER_RUN_TIMEOUT_MS within 10000..600000 and rejects others', () => {
    expect(resolveDaemonConfig({ CSSPICKER_RUN_TIMEOUT_MS: '10000' }, HOME).runTimeoutMs).toBe(
      10_000,
    );
    expect(resolveDaemonConfig({ CSSPICKER_RUN_TIMEOUT_MS: '600000' }, HOME).runTimeoutMs).toBe(
      600_000,
    );
    expect(resolveDaemonConfig({ CSSPICKER_RUN_TIMEOUT_MS: ' ' }, HOME).runTimeoutMs).toBe(120_000);
    for (const value of ['9999', '600001', 'abc']) {
      expect(() => resolveDaemonConfig({ CSSPICKER_RUN_TIMEOUT_MS: value }, HOME)).toThrow(
        DaemonConfigError,
      );
    }
  });

  it('trims CSSPICKER_INSPECTOR_BUNDLE and maps empty values to null', () => {
    expect(
      resolveDaemonConfig(
        { CSSPICKER_INSPECTOR_BUNDLE: ' /opt/csspicker/inspector.iife.js ' },
        HOME,
      ).inspectorBundlePath,
    ).toBe('/opt/csspicker/inspector.iife.js');
    expect(
      resolveDaemonConfig({ CSSPICKER_INSPECTOR_BUNDLE: '   ' }, HOME).inspectorBundlePath,
    ).toBeNull();
  });

  it.each([
    [' http://127.0.0.1:4010/ ', 'http://127.0.0.1:4010'],
    ['http://localhost:4010', 'http://localhost:4010'],
    ['http://[::1]:4010/mock/', 'http://[::1]:4010/mock'],
    ['  ', null],
  ])('accepts loopback CSSPICKER_LLM_BASE_URL=%s (AC-18)', (value, expected) => {
    expect(resolveDaemonConfig({ CSSPICKER_LLM_BASE_URL: value }, HOME).llmBaseUrl).toBe(expected);
  });

  it.each([
    'https://127.0.0.1:4010',
    'http://api.example.com',
    'http://127.0.0.1.example.com',
    'http://0.0.0.0:4010',
    'http://user:pass@127.0.0.1:4010',
    'http://127.0.0.1:4010/?a=1',
    'ftp://127.0.0.1',
    'not-a-url',
  ])('rejects CSSPICKER_LLM_BASE_URL=%s without echoing it (AC-18)', (value) => {
    let caught: unknown;
    try {
      resolveDaemonConfig({ CSSPICKER_LLM_BASE_URL: value }, HOME);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(DaemonConfigError);
    expect((caught as Error).message).not.toContain(value);
  });

  it('parses comma separated CSSPICKER_EXTENSION_IDS', () => {
    const a = 'a'.repeat(32);
    const b = 'p'.repeat(32);
    expect(
      resolveDaemonConfig({ CSSPICKER_EXTENSION_IDS: ` ${a}, ${b},${a}, ` }, HOME).extensionIds,
    ).toEqual([a, b]);
    expect(resolveDaemonConfig({ CSSPICKER_EXTENSION_IDS: ' , ' }, HOME).extensionIds).toBeNull();
    expect(() => resolveDaemonConfig({ CSSPICKER_EXTENSION_IDS: 'z'.repeat(32) }, HOME)).toThrow(
      DaemonConfigError,
    );
  });
});
