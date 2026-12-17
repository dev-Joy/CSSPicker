import { DEFAULT_PORT } from '@csspicker/shared';

export type DevCommand = {
  readonly kind: 'dev';
  readonly projectDir?: string;
  readonly port?: number;
  readonly targetPort?: number;
  readonly daemonPort: number;
  readonly noOpen: boolean;
  readonly noMcp: boolean;
  readonly yes: boolean;
  readonly dryRun: boolean;
  readonly patchConfig: boolean;
  readonly devCommand: string[];
};

export type InitCommand = {
  readonly kind: 'init';
  readonly projectDir?: string;
  readonly dryRun: boolean;
  readonly yes: boolean;
  readonly mode?: 'vite' | 'html';
};

export type UninstallCommand = {
  readonly kind: 'uninstall';
  readonly projectDir?: string;
  readonly dryRun: boolean;
  readonly yes: boolean;
};

export type McpCommand = {
  readonly kind: 'mcp';
};

export type DaemonCommand = {
  readonly kind: 'daemon';
  readonly daemonArgs: readonly string[];
};

export type CliCommand =
  | DevCommand
  | InitCommand
  | UninstallCommand
  | McpCommand
  | DaemonCommand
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

const takeProjectDir = (
  current: string | undefined,
  raw: string,
  options: { readonly allowProjectDir: boolean; readonly unknownCommand: boolean },
): string => {
  if (!options.allowProjectDir) {
    throw new CliUsageError(
      options.unknownCommand ? `unknown command: ${raw}` : `unknown argument: ${raw}`,
    );
  }
  if (current !== undefined) {
    throw new CliUsageError(`unknown argument: ${raw}`);
  }
  if (raw === '') {
    throw new CliUsageError('<project-dir> must not be empty');
  }
  return raw;
};

const parseDev = (
  args: readonly string[],
  options: { readonly allowProjectDir: boolean; readonly patchConfigWhenNoProjectDir: boolean },
): CliCommand => {
  let projectDir: string | undefined;
  let port: number | undefined;
  let targetPort: number | undefined;
  let daemonPort: number = DEFAULT_PORT;
  let noOpen = false;
  let noMcp = false;
  let yes = false;
  let dryRun = false;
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
    if (arg === '--no-mcp') {
      noMcp = true;
      i += 1;
      continue;
    }
    if (arg === '--yes') {
      yes = true;
      i += 1;
      continue;
    }
    if (arg === '--dry-run') {
      dryRun = true;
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
    projectDir = takeProjectDir(projectDir, arg, {
      allowProjectDir: options.allowProjectDir,
      unknownCommand: true,
    });
    i += 1;
  }

  return {
    kind: 'dev',
    ...(projectDir === undefined ? {} : { projectDir }),
    ...(port === undefined ? {} : { port }),
    ...(targetPort === undefined ? {} : { targetPort }),
    daemonPort,
    noOpen,
    noMcp,
    yes,
    dryRun,
    patchConfig: projectDir !== undefined || options.patchConfigWhenNoProjectDir,
    devCommand,
  };
};

const parseInit = (args: readonly string[]): CliCommand => {
  let projectDir: string | undefined;
  let dryRun = false;
  let yes = false;
  let mode: 'vite' | 'html' | undefined;
  for (let i = 0; i < args.length;) {
    const arg = args[i];
    if (arg === undefined) {
      break;
    }
    if (arg === '--yes') {
      yes = true;
      i += 1;
      continue;
    }
    if (arg === '--dry-run') {
      dryRun = true;
      i += 1;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      return { kind: 'help' };
    }
    if (arg === '--version' || arg === '-v') {
      return { kind: 'version' };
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
    if (arg.startsWith('-')) {
      throw new CliUsageError(`unknown option: ${arg}`);
    }
    projectDir = takeProjectDir(projectDir, arg, { allowProjectDir: true, unknownCommand: false });
    i += 1;
  }
  return {
    kind: 'init',
    ...(projectDir === undefined ? {} : { projectDir }),
    dryRun,
    yes,
    ...(mode === undefined ? {} : { mode }),
  };
};

const parseUninstall = (args: readonly string[]): CliCommand => {
  let projectDir: string | undefined;
  let dryRun = false;
  let yes = false;
  for (let i = 0; i < args.length;) {
    const arg = args[i];
    if (arg === undefined) {
      break;
    }
    if (arg === '--yes') {
      yes = true;
      i += 1;
      continue;
    }
    if (arg === '--dry-run') {
      dryRun = true;
      i += 1;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      return { kind: 'help' };
    }
    if (arg === '--version' || arg === '-v') {
      return { kind: 'version' };
    }
    if (arg.startsWith('-')) {
      throw new CliUsageError(`unknown option: ${arg}`);
    }
    projectDir = takeProjectDir(projectDir, arg, { allowProjectDir: true, unknownCommand: false });
    i += 1;
  }
  return {
    kind: 'uninstall',
    ...(projectDir === undefined ? {} : { projectDir }),
    dryRun,
    yes,
  };
};

export const parseCliArgs = (argv: readonly string[]): CliCommand => {
  const first = argv[0];
  if (first === undefined) {
    return {
      kind: 'dev',
      daemonPort: DEFAULT_PORT,
      noOpen: false,
      noMcp: false,
      yes: false,
      dryRun: false,
      patchConfig: true,
      devCommand: [],
    };
  }
  if (first === '--help' || first === '-h') {
    return { kind: 'help' };
  }
  if (first === '--version' || first === '-v') {
    return { kind: 'version' };
  }
  if (first === 'dev') {
    return parseDev(argv.slice(1), {
      allowProjectDir: true,
      patchConfigWhenNoProjectDir: false,
    });
  }
  if (first === 'init') {
    return parseInit(argv.slice(1));
  }
  if (first === 'uninstall') {
    return parseUninstall(argv.slice(1));
  }
  if (first === 'mcp') {
    if (argv.length > 1) {
      throw new CliUsageError(`unknown argument for mcp: ${argv[1] ?? ''}`);
    }
    return { kind: 'mcp' };
  }
  if (first === 'daemon') {
    return { kind: 'daemon', daemonArgs: argv.slice(1) };
  }
  return parseDev(argv, { allowProjectDir: true, patchConfigWhenNoProjectDir: true });
};
