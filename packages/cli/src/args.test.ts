import { describe, expect, it } from 'vitest';
import { DEFAULT_PORT } from '@csspicker/shared';
import { CliUsageError, parseCliArgs } from './args.js';

const baseDev = {
  kind: 'dev',
  daemonPort: DEFAULT_PORT,
  noOpen: false,
  noMcp: false,
  yes: false,
  dryRun: false,
  devCommand: [],
};

describe('parseCliArgs', () => {
  it('defaults to a one-step dev run from cwd with the shared default daemon port', () => {
    expect(parseCliArgs([])).toEqual({
      ...baseDev,
      patchConfig: true,
    });
    expect(parseCliArgs(['--yes'])).toEqual({
      ...baseDev,
      yes: true,
      patchConfig: true,
    });
    expect(parseCliArgs(['--dry-run', '--no-open'])).toEqual({
      ...baseDev,
      dryRun: true,
      noOpen: true,
      patchConfig: true,
    });
    expect(parseCliArgs(['dev'])).toEqual({
      ...baseDev,
      patchConfig: false,
    });
  });

  it('parses dev options, inline values and a custom command after --', () => {
    expect(
      parseCliArgs([
        'dev',
        '--port',
        '4000',
        '--daemon-port=49153',
        '--target-port',
        '5000',
        '--no-open',
        '--yes',
        '--dry-run',
        '--',
        'npm',
        'run',
        'dev',
      ]),
    ).toEqual({
      kind: 'dev',
      port: 4000,
      daemonPort: 49153,
      targetPort: 5000,
      noOpen: true,
      noMcp: false,
      yes: true,
      dryRun: true,
      patchConfig: false,
      devCommand: ['npm', 'run', 'dev'],
    });
    expect(parseCliArgs(['dev', '../app', '--yes'])).toEqual({
      ...baseDev,
      projectDir: '../app',
      yes: true,
      patchConfig: true,
    });
  });

  it('parses init flags, project dir and help/version', () => {
    expect(parseCliArgs(['init'])).toEqual({
      kind: 'init',
      dryRun: false,
      yes: false,
    });
    expect(parseCliArgs(['init', '--yes', '--dry-run', '--mode', 'vite'])).toEqual({
      kind: 'init',
      dryRun: true,
      yes: true,
      mode: 'vite',
    });
    expect(parseCliArgs(['init', '--mode=html', '../site'])).toEqual({
      kind: 'init',
      projectDir: '../site',
      dryRun: false,
      yes: false,
      mode: 'html',
    });
    expect(parseCliArgs(['--help'])).toEqual({ kind: 'help' });
    expect(parseCliArgs(['-h'])).toEqual({ kind: 'help' });
    expect(parseCliArgs(['--version'])).toEqual({ kind: 'version' });
    expect(parseCliArgs(['-v'])).toEqual({ kind: 'version' });
    expect(parseCliArgs(['dev', '--help'])).toEqual({ kind: 'help' });
    expect(parseCliArgs(['init', '--version'])).toEqual({ kind: 'version' });
  });

  it('parses uninstall, mcp and daemon commands', () => {
    expect(parseCliArgs(['uninstall'])).toEqual({
      kind: 'uninstall',
      dryRun: false,
      yes: false,
    });
    expect(parseCliArgs(['uninstall', '../app', '--yes', '--dry-run'])).toEqual({
      kind: 'uninstall',
      projectDir: '../app',
      dryRun: true,
      yes: true,
    });
    expect(parseCliArgs(['mcp'])).toEqual({ kind: 'mcp' });
    expect(parseCliArgs(['daemon'])).toEqual({ kind: 'daemon', daemonArgs: [] });
    expect(parseCliArgs(['daemon', 'pair', '--rotate-token'])).toEqual({
      kind: 'daemon',
      daemonArgs: ['pair', '--rotate-token'],
    });
  });

  it('rejects invalid ports, missing values, unknown options and unknown commands', () => {
    const cases: string[][] = [
      ['--port', '0'],
      ['--port', '65536'],
      ['--port', 'abc'],
      ['--port'],
      ['--daemon-port', '-1'],
      ['--target-port', '0'],
      ['--unknown'],
      ['--force'],
      ['--target-port'],
      ['init', '--mode', 'next'],
      ['init', '--unknown'],
      ['uninstall', '--force'],
      ['dev', '--force'],
      ['mcp', '--help'],
      ['mcp', 'extra'],
    ];
    for (const argv of cases) {
      expect(() => parseCliArgs(argv), argv.join(' ')).toThrow(CliUsageError);
    }
  });

  it('parses a positional project directory with dev options and -- command', () => {
    expect(parseCliArgs(['../teraplan'])).toEqual({
      ...baseDev,
      projectDir: '../teraplan',
      patchConfig: true,
    });
    expect(parseCliArgs(['build'])).toEqual({
      ...baseDev,
      projectDir: 'build',
      patchConfig: true,
    });
    expect(
      parseCliArgs([
        '../teraplan',
        '--port',
        '4000',
        '--daemon-port=49153',
        '--no-open',
        '--yes',
        '--',
        'npm',
        'run',
        'dev',
      ]),
    ).toEqual({
      kind: 'dev',
      projectDir: '../teraplan',
      port: 4000,
      daemonPort: 49153,
      noOpen: true,
      noMcp: false,
      yes: true,
      dryRun: false,
      patchConfig: true,
      devCommand: ['npm', 'run', 'dev'],
    });
  });

  it('parses --no-mcp for dev and one-step paths without conflicting with passthrough', () => {
    expect(parseCliArgs(['--no-mcp'])).toEqual({
      ...baseDev,
      noMcp: true,
      patchConfig: true,
    });
    expect(parseCliArgs(['dev', '--no-mcp'])).toEqual({
      ...baseDev,
      noMcp: true,
      patchConfig: false,
    });
    expect(parseCliArgs(['dev', '../app', '--no-mcp', '--dry-run'])).toEqual({
      ...baseDev,
      projectDir: '../app',
      noMcp: true,
      dryRun: true,
      patchConfig: true,
    });
    expect(parseCliArgs(['--no-mcp', '--no-mcp'])).toEqual({
      ...baseDev,
      noMcp: true,
      patchConfig: true,
    });
    expect(parseCliArgs(['dev', '--', '--no-mcp'])).toEqual({
      ...baseDev,
      patchConfig: false,
      devCommand: ['--no-mcp'],
    });
    expect(() => parseCliArgs(['--no-mcp=1'])).toThrow(CliUsageError);
  });

  it('ignores the removed onboardingScript option and keeps help/version priority', () => {
    const parseWithLegacyOptions = parseCliArgs as unknown as (
      argv: readonly string[],
      options?: { onboardingScript?: boolean },
    ) => ReturnType<typeof parseCliArgs>;
    expect(parseWithLegacyOptions(['--help'], { onboardingScript: true })).toEqual({
      kind: 'help',
    });
    expect(parseWithLegacyOptions(['--version'], { onboardingScript: false })).toEqual({
      kind: 'version',
    });
    expect(parseWithLegacyOptions([], { onboardingScript: true })).toEqual({
      ...baseDev,
      patchConfig: true,
    });
  });

  it('rejects duplicate positional project directories and empty values', () => {
    expect(() => parseCliArgs(['a', 'b'])).toThrow(CliUsageError);
    expect(() => parseCliArgs(['a', 'b'])).toThrow('unknown argument: b');
    expect(() => parseCliArgs([''])).toThrow(CliUsageError);
    expect(() => parseCliArgs([''])).toThrow('<project-dir> must not be empty');
    expect(() => parseCliArgs(['init', 'a', 'b'])).toThrow('unknown argument: b');
    expect(() => parseCliArgs(['uninstall', ''])).toThrow('<project-dir> must not be empty');
  });
});
