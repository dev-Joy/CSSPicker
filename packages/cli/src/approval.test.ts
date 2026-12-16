import { describe, expect, it, vi } from 'vitest';
import {
  formatChangeSummary,
  requestApproval,
  type ChangeSummary,
  type ConditionResult,
} from './approval.js';
import { createCapture } from './testing/helpers.js';

const passingConditions: readonly ConditionResult[] = [
  { id: 'dev-host', label: 'Dev URL host', passed: true, detail: 'dev URL host is localhost' },
  { id: 'node-env', label: 'NODE_ENV', passed: true, detail: 'NODE_ENV=undefined' },
  { id: 'vite-serve', label: 'Vite serve target', passed: true, detail: 'ok' },
];

const makeSummary = (overrides: Partial<ChangeSummary> = {}): ChangeSummary => ({
  targetDir: '/abs/project',
  changes: [{ file: 'vite.config.ts', action: 'patch' }],
  environment: [{ label: 'NODE_ENV', value: 'development' }],
  conditions: passingConditions,
  ...overrides,
});

describe('formatChangeSummary', () => {
  it('prints target, changes, environment and conditions fields', () => {
    const text = formatChangeSummary(makeSummary());
    expect(text).toContain('target: /abs/project');
    expect(text).toContain('changes: vite.config.ts (patch)');
    expect(text).toContain('environment: NODE_ENV=development');
    expect(text).toContain('conditions: dev-host: pass');
  });

  it('prints no file changes and non-dev conditions placeholder', () => {
    const text = formatChangeSummary(makeSummary({ changes: [], conditions: [] }));
    expect(text).toContain('changes: no file changes');
    expect(text).toContain('conditions: n/a (not a dev path)');
  });

  it('shows none actions as planned entries', () => {
    const text = formatChangeSummary(
      makeSummary({ changes: [{ file: 'vite.config.ts', action: 'none', detail: 'applied' }] }),
    );
    expect(text).toContain('vite.config.ts (none) - applied');
  });
});

describe('requestApproval', () => {
  it('fails on a failed condition without prompting even with --yes', async () => {
    const stdout = createCapture();
    const stderr = createCapture();
    const prompt = vi.fn(async () => 'y');
    const conditions: ConditionResult[] = [
      { id: 'dev-host', label: 'Dev URL host', passed: false, detail: 'non-loopback host' },
    ];
    const result = await requestApproval({
      summary: makeSummary({ conditions }),
      yes: true,
      dryRun: false,
      isTTY: true,
      stdout,
      stderr,
      prompt,
    });
    expect(result).toEqual({ proceed: false, exitCode: 1 });
    expect(stderr.text()).toContain('[csspicker] Environment check failed:');
    expect(stderr.text()).toContain('- dev-host: non-loopback host');
    expect(prompt).not.toHaveBeenCalled();
  });

  it('returns proceed=false with exit 0 on --dry-run', async () => {
    const stdout = createCapture();
    const stderr = createCapture();
    const result = await requestApproval({
      summary: makeSummary(),
      yes: true,
      dryRun: true,
      isTTY: false,
      stdout,
      stderr,
    });
    expect(result).toEqual({ proceed: false, exitCode: 0 });
    expect(stdout.text()).toContain('[csspicker] dry-run: no files changed.');
    expect(stdout.text()).toContain('vite.config.ts (patch)');
  });

  it('proceeds without prompting when there are no file changes', async () => {
    const stdout = createCapture();
    const stderr = createCapture();
    const prompt = vi.fn(async () => 'n');
    const result = await requestApproval({
      summary: makeSummary({ changes: [] }),
      yes: false,
      dryRun: false,
      isTTY: true,
      stdout,
      stderr,
      prompt,
    });
    expect(result).toEqual({ proceed: true, exitCode: 0 });
    expect(prompt).not.toHaveBeenCalled();
    expect(stderr.text()).toBe('');
  });

  it('proceeds with --yes in non-interactive mode', async () => {
    const result = await requestApproval({
      summary: makeSummary(),
      yes: true,
      dryRun: false,
      isTTY: false,
      stdout: createCapture(),
      stderr: createCapture(),
    });
    expect(result).toEqual({ proceed: true, exitCode: 0 });
  });

  it('refuses non-interactive changes without --yes', async () => {
    const stderr = createCapture();
    const result = await requestApproval({
      summary: makeSummary(),
      yes: false,
      dryRun: false,
      isTTY: false,
      stdout: createCapture(),
      stderr,
    });
    expect(result).toEqual({ proceed: false, exitCode: 1 });
    expect(stderr.text()).toContain(
      'Refusing to modify files without approval in non-interactive mode. Re-run with --yes or --dry-run.',
    );
  });

  it('prompts in TTY mode and only accepts y', async () => {
    const accepted = await requestApproval({
      summary: makeSummary(),
      yes: false,
      dryRun: false,
      isTTY: true,
      stdout: createCapture(),
      stderr: createCapture(),
      prompt: async () => ' Y \n',
    });
    expect(accepted).toEqual({ proceed: true, exitCode: 0 });

    for (const answer of ['n', '', 'yes', 'no']) {
      const stderr = createCapture();
      const prompt = vi.fn(async (question: string) => {
        expect(question).toBe('Apply these changes? [y/N] ');
        return answer;
      });
      const rejected = await requestApproval({
        summary: makeSummary(),
        yes: false,
        dryRun: false,
        isTTY: true,
        stdout: createCapture(),
        stderr,
        prompt,
      });
      expect(rejected).toEqual({ proceed: false, exitCode: 1 });
      expect(stderr.text()).toContain('Cancelled. No files were changed.');
      expect(prompt).toHaveBeenCalledTimes(1);
    }
  });
});
