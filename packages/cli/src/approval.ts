import { createInterface } from 'node:readline/promises';
import type { CliStream } from './dev-types.js';
import { formatEnvironmentFailure } from './environment.js';
import { formatMcpChangePath } from './mcp-clients.js';

export type PlannedChange = {
  readonly file: string;
  readonly action: 'patch' | 'remove' | 'none';
  readonly detail?: string;
};

export type ConditionResult = {
  readonly id: 'dev-host' | 'node-env' | 'vite-serve';
  readonly label: string;
  readonly passed: boolean;
  readonly detail: string;
};

export type ChangeSummary = {
  readonly targetDir: string;
  readonly homeDir?: string;
  readonly changes: readonly PlannedChange[];
  readonly environment: readonly { readonly label: string; readonly value: string }[];
  readonly conditions: readonly ConditionResult[];
};

export type ApprovalPrompt = (question: string) => Promise<string>;

const formatChanges = (summary: ChangeSummary): string => {
  if (summary.changes.length === 0) {
    return 'no file changes';
  }
  return summary.changes
    .map((change) => {
      const displayFile = formatMcpChangePath(change.file, summary.targetDir, summary.homeDir);
      return `${displayFile} (${change.action})${change.detail === undefined ? '' : ` - ${change.detail}`}`;
    })
    .join(', ');
};

export const formatChangeSummary = (summary: ChangeSummary): string => {
  const environment =
    summary.environment.length === 0
      ? 'n/a'
      : summary.environment.map((entry) => `${entry.label}=${entry.value}`).join(', ');
  const conditions =
    summary.conditions.length === 0
      ? 'n/a (not a dev path)'
      : summary.conditions
          .map(
            (condition) =>
              `${condition.id}: ${condition.passed ? 'pass' : 'fail'} (${condition.detail})`,
          )
          .join('; ');
  return [
    `[csspicker] target: ${summary.targetDir}`,
    `[csspicker] changes: ${formatChanges(summary)}`,
    `[csspicker] environment: ${environment}`,
    `[csspicker] conditions: ${conditions}`,
    '',
  ].join('\n');
};

const defaultPrompt: ApprovalPrompt = async (question) => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question(question);
  } finally {
    rl.close();
  }
};

export const requestApproval = async (options: {
  readonly summary: ChangeSummary;
  readonly yes: boolean;
  readonly dryRun: boolean;
  readonly isTTY: boolean;
  readonly stdout: CliStream;
  readonly stderr: CliStream;
  readonly prompt?: ApprovalPrompt;
}): Promise<{ proceed: boolean; exitCode: number }> => {
  const { summary, yes, dryRun, isTTY, stdout, stderr } = options;
  stdout.write(formatChangeSummary(summary));

  const failedConditions = summary.conditions.filter((condition) => !condition.passed);
  if (failedConditions.length > 0) {
    stderr.write(formatEnvironmentFailure(summary.conditions));
    return { proceed: false, exitCode: 1 };
  }

  if (dryRun) {
    stdout.write('[csspicker] dry-run: no files changed.\n');
    return { proceed: false, exitCode: 0 };
  }

  const hasChanges = summary.changes.some((change) => change.action !== 'none');
  if (!hasChanges) {
    return { proceed: true, exitCode: 0 };
  }

  if (yes) {
    return { proceed: true, exitCode: 0 };
  }

  if (!isTTY) {
    stderr.write(
      'Refusing to modify files without approval in non-interactive mode. Re-run with --yes or --dry-run.\n',
    );
    return { proceed: false, exitCode: 1 };
  }

  const prompt = options.prompt ?? defaultPrompt;
  const answer = await prompt('Apply these changes? [y/N] ');
  if (answer.trim().toLowerCase() === 'y') {
    return { proceed: true, exitCode: 0 };
  }
  stderr.write('Cancelled. No files were changed.\n');
  return { proceed: false, exitCode: 1 };
};
