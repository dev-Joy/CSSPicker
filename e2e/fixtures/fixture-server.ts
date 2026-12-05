import { DEFAULT_PORT } from '@csspicker/shared';
import { FIXTURES, type FixtureName, type NextMode } from './fixture-registry';
import { waitForHttp } from './ports';
import { spawnManaged, type ManagedProcess } from './process-group';
import { isWindows } from '../support/paths';

export type FixtureServer = {
  readonly name: FixtureName;
  readonly url: string;
  readonly port: number;
  readonly process: ManagedProcess;
  stop(): Promise<void>;
};

export type StartFixtureServerOptions = {
  readonly name: FixtureName;
  readonly port: number;
  readonly nextMode?: NextMode;
  readonly home?: string;
};

const fixtureUrl = (port: number): string => `http://127.0.0.1:${port}/`;

export const startFixtureServer = async (
  options: StartFixtureServerOptions,
): Promise<FixtureServer> => {
  if (options.port === DEFAULT_PORT) {
    throw new Error('fixtures must not use the default CSSPicker daemon port');
  }
  const entry = FIXTURES[options.name];
  const managed = spawnManaged({
    command: entry.program,
    args: entry.args(options.port, options.nextMode ?? 'turbopack'),
    cwd: entry.cwd,
    env: {
      ...process.env,
      ...(isWindows() ? {} : { BROWSER: 'none' }),
      ...(options.home === undefined
        ? {}
        : {
            HOME: options.home,
            USERPROFILE: options.home,
            XDG_CONFIG_HOME: `${options.home}/.config`,
            XDG_CACHE_HOME: `${options.home}/.cache`,
          }),
    },
    label: `fixture:${options.name}`,
  });

  try {
    await waitForHttp(fixtureUrl(options.port), {
      timeoutMs: entry.readyTimeoutMs,
      init: { headers: { accept: 'text/html' } },
    });
  } catch (error) {
    await managed.stop();
    throw new Error(
      `fixture server ${options.name} failed to become ready on port ${options.port}: ${
        error instanceof Error ? error.message : String(error)
      }\n${managed.output().slice(-3_000)}`,
    );
  }

  return {
    name: options.name,
    url: fixtureUrl(options.port),
    port: options.port,
    process: managed,
    stop: async () => {
      await managed.stop();
    },
  };
};
