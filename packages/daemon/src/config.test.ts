import { describe, expect, it } from 'vitest';
import { DaemonConfigError, resolveDaemonConfig } from './config.js';

const HOME = '/tmp/csspicker-home';

describe('resolveDaemonConfig', () => {
  it('uses defaults when env is empty', () => {
    expect(resolveDaemonConfig({}, HOME)).toEqual({
      startPort: 19520,
      portRangeEnd: 19529,
      claimTimeoutMs: 7_200_000,
      extensionIds: null,
      homeDir: HOME,
      runTimeoutMs: 120_000,
    });
  });

  it('keeps the 19520..19529 window when CSSPICKER_PORT is inside it', () => {
    const config = resolveDaemonConfig({ CSSPICKER_PORT: '19525' }, HOME);
    expect(config.startPort).toBe(19525);
    expect(config.portRangeEnd).toBe(19529);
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
