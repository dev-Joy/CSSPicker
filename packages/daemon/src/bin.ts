#!/usr/bin/env node
import { homedir } from 'node:os';
import { DaemonConfigError, resolveDaemonConfig } from './config.js';
import { createLogger } from './logger.js';
import { PortRangeExhaustedError } from './port-allocator.js';
import { DaemonAlreadyRunningError, startDaemon, type DaemonHandle } from './server.js';
import { formatStartupBanner } from './startup-banner.js';

// 데몬 실행 진입점: csspicker-daemon
const main = async (): Promise<void> => {
  const logger = createLogger();
  let handle: DaemonHandle;
  try {
    const config = resolveDaemonConfig(process.env, homedir());
    handle = await startDaemon({ ...config, logger });
  } catch (error) {
    if (error instanceof PortRangeExhaustedError) {
      logger.error(
        `all ports ${error.start}-${error.end} on 127.0.0.1 are in use; stop the process using them or set CSSPICKER_PORT`,
      );
    } else if (error instanceof DaemonAlreadyRunningError || error instanceof DaemonConfigError) {
      logger.error(error.message);
    } else {
      logger.error('failed to start daemon', { error });
    }
    process.exitCode = 1;
    return;
  }

  const banner = formatStartupBanner({
    isTTY: process.stdout.isTTY === true,
    port: handle.port,
    token: handle.token,
  });
  (banner.stream === 'stdout' ? process.stdout : process.stderr).write(banner.text);

  let stopping = false;
  const shutdown = (): void => {
    if (stopping) {
      return;
    }
    stopping = true;
    handle
      .close()
      .catch((error: unknown) => logger.error('failed to stop daemon cleanly', { error }))
      .finally(() => process.exit(0));
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
};

void main();
