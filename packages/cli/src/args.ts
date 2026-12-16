import { DEFAULT_PORT } from '@csspicker/shared';

export type DevCommand = {
  readonly kind: 'dev';
  readonly projectDir?: string;
  readonly port?: number;
  readonly targetPort?: number;
  readonly daemonPort: number;
  readonly noOpen: boolean;
  readonly devCommand: string[];
};

export type ParseCliArgsOptions = {
  readonly onboardingScript?: boolean;
};

export type InitCommand = {
  readonly kind: 'init';
  readonly dryRun: boolean;
  readonly mode?: 'vite' | 'html';
};

export type CliCommand =
  | DevCommand
  | InitCommand
  | { readonly kind: 'help' }
  | { readonly kind: 'version' };

export class CliUsageError extends Error {
  override name = 'CliUsageError';
}

const PORT_PATTERN = /^\d+$/;

const parsePort = (flag: string, raw: string | undefined): number => {
  const value = raw === undefined ? Number.NaN : PORT_PATTERN.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isSafeInteger(value) || value < 1 || value > 65535) {
    throw new CliUsageError(`${flag} expects a port in 1..65535`);
  }
  return value;
};

const takeValue = (args: readonly string[], index: number, flag: string): [string, number] => {
  const raw = args[index];
  if (raw === undefined) {
    throw new CliUsageError(`${flag} requires a value`);
  }
  const equals = raw.indexOf('=');
  if (equals !== -1) {
    if (raw.slice(0, equals) !== flag) {
      throw new CliUsageError(`unknown option: ${raw}`);
    }
    return [raw.slice(equals + 1), index + 1];
  }
  if (raw !== flag) {
    throw new CliUsageError(`unknown option: ${raw}`);
  }
  const next = args[index + 1];
  if (next === undefined) {
    throw new CliUsageError(`${flag} requires a value`);
  }
  return [next, index + 2];
};

const isFlag = (raw: string, flag: string): boolean => raw === flag || raw.startsWith(`${flag}=`);

const parseDev = (
  args: readonly string[],
  options: { readonly allowProjectDir?: boolean; readonly requireProjectDir?: boolean } = {},
): CliCommand => {
  let projectDir: string | undefined;
  let port: number | undefined;
  let targetPort: number | undefined;
  let daemonPort: number = DEFAULT_PORT;
  let noOpen = false;
  let devCommand: string[] = [];

  for (let i = 0; i < args.length;) {
    const arg = args[i];
    if (arg === undefined) {
      break;
    }
    if (arg === '--') {
      devCommand = args.slice(i + 1);
      i = args.length;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      return { kind: 'help' };
    }
    if (arg === '--version' || arg === '-v') {
      return { kind: 'version' };
    }
    if (arg === '--no-open') {
      noOpen = true;
      i += 1;
      continue;
    }
    if (isFlag(arg, '--port')) {
      const [value, next] = takeValue(args, i, '--port');
      port = parsePort('--port', value);
      i = next;
      continue;
    }
    if (isFlag(arg, '--daemon-port')) {
      const [value, next] = takeValue(args, i, '--daemon-port');
      daemonPort = parsePort('--daemon-port', value);
      i = next;
      continue;
    }
    if (isFlag(arg, '--target-port')) {
      const [value, next] = takeValue(args, i, '--target-port');
      targetPort = parsePort('--target-port', value);
      i = next;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new CliUsageError(`unknown option: ${arg}`);
    }
    if (options.allowProjectDir !== true) {
      throw new CliUsageError(`unknown command: ${arg}`);
    }
    if (projectDir !== undefined) {
      throw new CliUsageError(`unknown argument: ${arg}`);
    }
    if (arg === '') {
      throw new CliUsageError('<project-dir> must not be empty');
    }
    projectDir = arg;
    i += 1;
  }

  if (options.requireProjectDir === true && projectDir === undefined) {
    throw new CliUsageError('<project-dir> is required. Usage: csspicker <project-dir> [options]');
  }

  return {
    kind: 'dev',
    ...(projectDir === undefined ? {} : { projectDir }),
    ...(port === undefined ? {} : { port }),
    ...(targetPort === undefined ? {} : { targetPort }),
    daemonPort,
    noOpen,
    devCommand,
  };
};

const parseInit = (args: readonly string[]): CliCommand => {
  let dryRun = false;
  let mode: 'vite' | 'html' | undefined;
  for (let i = 0; i < args.length;) {
    const arg = args[i];
    if (arg === undefined) {
      break;
    }
    if (arg === '--dry-run') {
      dryRun = true;
      i += 1;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      return { kind: 'help' };
    }
    if (isFlag(arg, '--mode')) {
      const [value, next] = takeValue(args, i, '--mode');
      if (value !== 'vite' && value !== 'html') {
        throw new CliUsageError('--mode expects "vite" or "html"');
      }
      mode = value;
      i = next;
      continue;
    }
    throw new CliUsageError(
      arg.startsWith('-') ? `unknown option: ${arg}` : `unknown argument: ${arg}`,
    );
  }
  return { kind: 'init', dryRun, ...(mode === undefined ? {} : { mode }) };
};

export const parseCliArgs = (
  argv: readonly string[],
  options: ParseCliArgsOptions = {},
): CliCommand => {
  const first = argv[0];
  if (first === undefined) {
    if (options.onboardingScript === true) {
      throw new CliUsageError(
        '<project-dir> is required. Usage: csspicker <project-dir> [options]',
      );
    }
    return { kind: 'dev', daemonPort: DEFAULT_PORT, noOpen: false, devCommand: [] };
  }
  if (first === 'dev') {
    return parseDev(argv.slice(1));
  }
  if (first === 'init') {
    return parseInit(argv.slice(1));
  }
  if (first === '--help' || first === '-h') {
    return { kind: 'help' };
  }
  if (first === '--version' || first === '-v') {
    return { kind: 'version' };
  }
  if (options.onboardingScript === true) {
    return parseDev(argv, { allowProjectDir: true, requireProjectDir: true });
  }
  if (first.startsWith('-')) {
    return parseDev(argv);
  }
  return parseDev(argv, { allowProjectDir: true });
};
