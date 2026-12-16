import type { ConditionResult } from './approval.js';
import type { CliEnv } from './dev-types.js';
import { patchViteConfigSource } from './init.js';

export const LOOPBACK_DEV_HOSTS = ['localhost', '127.0.0.1', '[::1]'] as const;

export const isLoopbackDevHost = (hostname: string): boolean => {
  const normalized = hostname.trim().toLowerCase();
  return (LOOPBACK_DEV_HOSTS as readonly string[]).includes(normalized);
};

export type DevEnvironmentInput = {
  readonly env: CliEnv;
  readonly targetDir: string;
  readonly hasViteConfig: boolean;
  readonly viteSource?: string;
  readonly plannedUrl: string;
};

export type DevEnvironmentResult = {
  readonly ok: boolean;
  readonly conditions: readonly ConditionResult[];
  readonly environment: readonly { readonly label: string; readonly value: string }[];
};

const MARKER_SERVE_PATTERN = /apply\s*:\s*['"]serve['"]/;

export const checkDevEnvironment = (input: DevEnvironmentInput): DevEnvironmentResult => {
  let hostname = '';
  let hostPassed = false;
  let hostDetail: string;
  try {
    const parsed = new URL(input.plannedUrl);
    hostname = parsed.hostname;
    hostPassed = isLoopbackDevHost(hostname);
    hostDetail = hostPassed
      ? `dev URL host is ${hostname}`
      : `dev URL host must be localhost, 127.0.0.1, or [::1] (got ${hostname || input.plannedUrl})`;
  } catch {
    hostDetail = `invalid planned dev URL: ${input.plannedUrl}`;
  }

  const nodeEnv = input.env.NODE_ENV;
  const nodeEnvPassed = nodeEnv !== 'production';
  const nodeEnvDetail = nodeEnvPassed
    ? `NODE_ENV=${nodeEnv ?? 'undefined'} is not production`
    : 'NODE_ENV must not be production';

  let vitePassed = true;
  let viteDetail: string;
  if (!input.hasViteConfig) {
    viteDetail = 'n/a (generic dev)';
  } else if (input.viteSource === undefined) {
    vitePassed = false;
    viteDetail = 'Vite config source could not be read';
  } else {
    const patch = patchViteConfigSource(input.viteSource);
    const markerServe =
      input.viteSource.includes('csspicker:init') &&
      MARKER_SERVE_PATTERN.test(input.viteSource);
    if (patch.unsupported && !markerServe) {
      vitePassed = false;
      viteDetail =
        'Vite config is not a supported serve target (could not detect or patch an apply: "serve" plugin)';
    } else {
      viteDetail =
        patch.alreadyApplied || markerServe
          ? "Vite config already exposes csspicker:init with apply: 'serve'"
          : "Vite config can be patched with an apply: 'serve' plugin";
    }
  }

  const conditions: readonly ConditionResult[] = [
    { id: 'dev-host', label: 'Dev URL host', passed: hostPassed, detail: hostDetail },
    { id: 'node-env', label: 'NODE_ENV', passed: nodeEnvPassed, detail: nodeEnvDetail },
    { id: 'vite-serve', label: 'Vite serve target', passed: vitePassed, detail: viteDetail },
  ];
  const environment: readonly { readonly label: string; readonly value: string }[] = [
    { label: 'NODE_ENV', value: nodeEnv ?? 'unset' },
    { label: 'host', value: hostname || 'unknown' },
    { label: 'vite', value: input.hasViteConfig ? 'vite config' : 'generic dev' },
  ];
  return {
    ok: conditions.every((condition) => condition.passed),
    conditions,
    environment,
  };
};

export const formatEnvironmentFailure = (conditions: readonly ConditionResult[]): string => {
  const failed = conditions.filter((condition) => !condition.passed);
  const lines = failed.map((condition) => `- ${condition.id}: ${condition.detail}`);
  return `[csspicker] Environment check failed:\n${lines.join('\n')}\n`;
};
