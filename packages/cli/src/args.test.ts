import { describe, expect, it } from 'vitest';
import { DEFAULT_PORT } from '@csspicker/shared';
import { CliUsageError, parseCliArgs } from './args.js';

describe('parseCliArgs', () => {
  it('defaults to dev with the shared default daemon port', () => {
    expect(parseCliArgs([])).toEqual({
      kind: 'dev',
      daemonPort: DEFAULT_PORT,
      noOpen: false,
      devCommand: [],
    });
    expect(parseCliArgs(['dev'])).toEqual({
      kind: 'dev',
      daemonPort: DEFAULT_PORT,
      noOpen: false,
      devCommand: [],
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
      devCommand: ['npm', 'run', 'dev'],
    });
  });

  it('parses init flags and help/version', () => {
    expect(parseCliArgs(['init'])).toEqual({ kind: 'init', dryRun: false });
    expect(parseCliArgs(['init', '--dry-run', '--mode', 'vite'])).toEqual({
      kind: 'init',
      dryRun: true,
      mode: 'vite',
    });
    expect(parseCliArgs(['init', '--mode=html'])).toEqual({
      kind: 'init',
      dryRun: false,
      mode: 'html',
    });
    expect(parseCliArgs(['--help'])).toEqual({ kind: 'help' });
    expect(parseCliArgs(['-h'])).toEqual({ kind: 'help' });
    expect(parseCliArgs(['--version'])).toEqual({ kind: 'version' });
    expect(parseCliArgs(['-v'])).toEqual({ kind: 'version' });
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
      ['--target-port'],
      ['init', '--mode', 'next'],
      ['init', '--unknown'],
      ['dev', 'extra'],
    ];
    for (const argv of cases) {
      expect(() => parseCliArgs(argv), argv.join(' ')).toThrow(CliUsageError);
    }
  });

  it('parses a positional project directory with dev options and -- command', () => {
    expect(parseCliArgs(['../teraplan'])).toEqual({
      kind: 'dev',
      projectDir: '../teraplan',
      daemonPort: DEFAULT_PORT,
      noOpen: false,
      devCommand: [],
    });
    expect(parseCliArgs(['build'])).toEqual({
      kind: 'dev',
      projectDir: 'build',
      daemonPort: DEFAULT_PORT,
      noOpen: false,
      devCommand: [],
    });
    expect(
      parseCliArgs([
        '../teraplan',
        '--port',
        '4000',
        '--daemon-port=49153',
        '--no-open',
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
      devCommand: ['npm', 'run', 'dev'],
    });
  });

  it('keeps the no-argument dev default when onboardingScript is not set', () => {
    expect(parseCliArgs([])).toEqual({
      kind: 'dev',
      daemonPort: DEFAULT_PORT,
      noOpen: false,
      devCommand: [],
    });
    expect(parseCliArgs([], { onboardingScript: false })).toEqual({
      kind: 'dev',
      daemonPort: DEFAULT_PORT,
      noOpen: false,
      devCommand: [],
    });
  });

  it('requires a project directory for onboardingScript and keeps help/version priority', () => {
    expect(parseCliArgs(['../teraplan', '--no-open'], { onboardingScript: true })).toEqual({
      kind: 'dev',
      projectDir: '../teraplan',
      daemonPort: DEFAULT_PORT,
      noOpen: true,
      devCommand: [],
    });
    expect(() => parseCliArgs([], { onboardingScript: true })).toThrow('<project-dir> is required');
    expect(() => parseCliArgs(['--no-open'], { onboardingScript: true })).toThrow(
      '<project-dir> is required',
    );
    expect(parseCliArgs(['--help'], { onboardingScript: true })).toEqual({ kind: 'help' });
    expect(parseCliArgs(['--version'], { onboardingScript: true })).toEqual({ kind: 'version' });
  });

  it('rejects duplicate positional project directories and empty values', () => {
    expect(() => parseCliArgs(['a', 'b'])).toThrow(CliUsageError);
    expect(() => parseCliArgs(['a', 'b'])).toThrow('unknown argument: b');
    expect(() => parseCliArgs([''])).toThrow(CliUsageError);
    expect(() => parseCliArgs([''])).toThrow('<project-dir> must not be empty');
    expect(() => parseCliArgs(['', '--no-open'], { onboardingScript: true })).toThrow(
      '<project-dir> must not be empty',
    );
  });
});
