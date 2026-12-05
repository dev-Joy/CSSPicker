import assert from 'node:assert/strict';
import { join } from 'node:path';
import { HealthResponseSchema, TOKEN_HEADER, type HealthResponse } from '@csspicker/shared';
import { repoRoot } from '../support/paths';
import { waitForHttp } from './ports';
import { spawnManaged, type ManagedProcess } from './process-group';
import {
  assertPrivateMode,
  pairingTokenFilePath,
  readPairingToken,
  readRuntimeFile,
  runtimeFilePath,
} from './temp-home';

export type TestDaemon = {
  readonly port: number;
  readonly token: string;
  readonly process: ManagedProcess;
  health(): Promise<HealthResponse>;
  stop(): Promise<void>;
};

export type StartDaemonOptions = {
  readonly home: string;
  readonly port: number;
  readonly extensionId: string;
  readonly claimTimeoutMs?: number;
};

const daemonUrl = (port: number): string => `http://127.0.0.1:${port}`;

export const startDaemon = async (options: StartDaemonOptions): Promise<TestDaemon> => {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: options.home,
    USERPROFILE: options.home,
    CSSPICKER_PORT: String(options.port),
    CSSPICKER_EXTENSION_IDS: options.extensionId,
    ...(options.claimTimeoutMs === undefined
      ? {}
      : { CSSPICKER_CLAIM_TIMEOUT_MS: String(options.claimTimeoutMs) }),
  };

  const managed = spawnManaged({
    command: process.execPath,
    args: [join(repoRoot, 'packages/daemon/dist/bin.js')],
    cwd: repoRoot,
    env,
    label: 'daemon',
  });

  try {
    const token = await readPairingToken(options.home);
    const runtime = await readRuntimeFile(options.home);
    assert.equal(runtime.port, options.port, 'runtime.json port must equal CSSPICKER_PORT');
    assert.equal(runtime.pid, managed.pid, 'runtime.json pid must be the spawned daemon pid');
    await assertPrivateMode(runtimeFilePath(options.home));
    await assertPrivateMode(pairingTokenFilePath(options.home));

    const health = await waitForHttp(`${daemonUrl(options.port)}/health`, {
      timeoutMs: 15_000,
      init: { headers: { [TOKEN_HEADER]: token } },
      predicate: async (response) => {
        if (response.status !== 200) {
          return false;
        }
        const parsed = HealthResponseSchema.safeParse(await response.json());
        return parsed.success && parsed.data.service === 'csspicker-daemon';
      },
    });
    const body = HealthResponseSchema.parse(await health.json());
    assert.equal(body.ok, true);
    assert.equal(body.service, 'csspicker-daemon');

    return {
      port: options.port,
      token,
      process: managed,
      health: async () => {
        const response = await waitForHttp(`${daemonUrl(options.port)}/health`, {
          timeoutMs: 5_000,
          init: { headers: { [TOKEN_HEADER]: token } },
        });
        return HealthResponseSchema.parse(await response.json());
      },
      stop: async () => {
        await managed.stop();
      },
    };
  } catch (error) {
    await managed.stop();
    throw new Error(
      `test daemon failed to start (${managed.label}): ${error instanceof Error ? error.message : String(error)}\n${managed.output().slice(-2_000)}`,
    );
  }
};
