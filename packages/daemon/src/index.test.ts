import { describe, expect, it } from 'vitest';
import { DAEMON_HOST } from '@csspicker/shared';
import * as daemon from './index.js';

describe('@csspicker/daemon public API', () => {
  it('exports its package name and resolves @csspicker/shared', () => {
    expect(daemon.DAEMON_PACKAGE_NAME).toBe('@csspicker/daemon');
    expect(DAEMON_HOST).toBe('127.0.0.1');
  });

  it('exports startDaemon, resolveDaemonConfig and error types', () => {
    expect(typeof daemon.startDaemon).toBe('function');
    expect(typeof daemon.resolveDaemonConfig).toBe('function');
    expect(typeof daemon.formatStartupBanner).toBe('function');
    expect(new daemon.PortRangeExhaustedError(1, 2)).toBeInstanceOf(Error);
    expect(new daemon.DaemonAlreadyRunningError(1, 2)).toBeInstanceOf(Error);
  });
});
