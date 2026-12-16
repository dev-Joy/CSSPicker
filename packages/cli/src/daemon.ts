import { spawn, type ChildProcess } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  DAEMON_HOST,
  HealthResponseSchema,
  PAIRING_TOKEN_FILE_NAME,
  RUNTIME_DIR_NAME,
  RUNTIME_FILE_NAME,
  RuntimeFileSchema,
  TOKEN_HEADER,
} from '@csspicker/shared';
import type { CliEnv } from './dev-types.js';
import { redactTokenShapes } from './redact.js';

export type DaemonEndpoint = {
  readonly port: number;
  readonly token: string;
  readonly reused: boolean;
};

export type LocalDaemonReadOptions = {
  readonly fetchFn?: typeof fetch;
  readonly timeoutMs?: number;
};

export type EnsureDaemonOptions = {
  readonly homeDir: string;
  readonly daemonPort: number;
  readonly env: CliEnv;
  readonly bundlePath: string;
  readonly inspectorBundlePath?: string;
  readonly spawnFn?: typeof spawn;
  readonly fetchFn?: typeof fetch;
  readonly timeoutMs?: number;
  readonly pollIntervalMs?: number;
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
};

const DEFAULT_HEALTH_TIMEOUT_MS = 1_500;
const DEFAULT_START_TIMEOUT_MS = 10_000;
const DEFAULT_POLL_INTERVAL_MS = 120;
const MAX_STDERR_SUMMARY = 1_000;

const isPidAlive = (pid: number): boolean => {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException | undefined)?.code === 'EPERM';
  }
};

const fileExists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const resolveFirstExisting = async (
  baseUrl: URL,
  candidates: readonly string[],
): Promise<string | null> => {
  for (const candidate of candidates) {
    const url = new URL(candidate, baseUrl);
    if (await fileExists(fileURLToPath(url))) {
      return fileURLToPath(url);
    }
  }
  return null;
};

export const resolveDaemonBundlePath = async (
  options: { readonly execUrl?: string; readonly env?: CliEnv } = {},
): Promise<string> => {
  const override = options.env?.CSSPICKER_DAEMON_BUNDLE?.trim();
  if (override !== undefined && override.length > 0) {
    if (await fileExists(override)) {
      return override;
    }
    throw new Error(`CSSPICKER_DAEMON_BUNDLE does not exist: ${override}`);
  }
  const baseUrl =
    options.execUrl === undefined
      ? new URL(import.meta.url)
      : options.execUrl.startsWith('file:')
        ? new URL(options.execUrl)
        : pathToFileURL(options.execUrl);
  const found = await resolveFirstExisting(baseUrl, ['./daemon.js', '../../daemon/dist/bin.js']);
  if (found === null) {
    throw new Error(
      'CSSPicker daemon bundle was not found. Build the workspace with "pnpm --filter csspicker build".',
    );
  }
  return found;
};

export const resolveInspectorBundlePath = async (
  options: { readonly execUrl?: string; readonly env?: CliEnv } = {},
): Promise<string> => {
  const override = options.env?.CSSPICKER_INSPECTOR_BUNDLE?.trim();
  if (override !== undefined && override.length > 0) {
    if (await fileExists(override)) {
      return override;
    }
    throw new Error(`CSSPICKER_INSPECTOR_BUNDLE does not exist: ${override}`);
  }
  const baseUrl =
    options.execUrl === undefined
      ? new URL(import.meta.url)
      : options.execUrl.startsWith('file:')
        ? new URL(options.execUrl)
        : pathToFileURL(options.execUrl);
  const found = await resolveFirstExisting(baseUrl, [
    './inspector.iife.js',
    '../../embed/dist/inspector.iife.js',
  ]);
  if (found === null) {
    throw new Error(
      'CSSPicker inspector bundle was not found. Build the workspace with "pnpm --filter csspicker build".',
    );
  }
  return found;
};

export const resolveMcpBundlePath = async (
  options: { readonly execUrl?: string; readonly env?: CliEnv } = {},
): Promise<string> => {
  const override = options.env?.CSSPICKER_MCP_BUNDLE?.trim();
  if (override !== undefined && override.length > 0) {
    if (await fileExists(override)) {
      return override;
    }
    throw new Error(`CSSPICKER_MCP_BUNDLE does not exist: ${override}`);
  }
  const baseUrl =
    options.execUrl === undefined
      ? new URL(import.meta.url)
      : options.execUrl.startsWith('file:')
        ? new URL(options.execUrl)
        : pathToFileURL(options.execUrl);
  const found = await resolveFirstExisting(baseUrl, [
    './mcp.js',
    '../../mcp-server/dist/index.js',
  ]);
  if (found === null) {
    throw new Error(
      'CSSPicker MCP server bundle was not found. Build the workspace with "pnpm --filter csspicker build".',
    );
  }
  return found;
};

/** ~/.csspicker/runtime.json·pairing-token을 읽고 살아 있는 데몬 `/health`를 확인한다. */
export const readLocalDaemon = async (
  homeDir: string,
  options: LocalDaemonReadOptions = {},
): Promise<DaemonEndpoint | null> => {
  if (!isAbsolute(homeDir)) {
    return null;
  }
  const runtimeDir = join(homeDir, RUNTIME_DIR_NAME);
  let rawRuntime: string;
  let token: string;
  try {
    const [runtimeText, tokenText] = await Promise.all([
      readFile(join(runtimeDir, RUNTIME_FILE_NAME), 'utf8'),
      readFile(join(runtimeDir, PAIRING_TOKEN_FILE_NAME), 'utf8'),
    ]);
    rawRuntime = runtimeText;
    token = tokenText.trim();
  } catch {
    return null;
  }
  if (token.length === 0) {
    return null;
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawRuntime);
  } catch {
    return null;
  }
  const parsed = RuntimeFileSchema.safeParse(parsedJson);
  if (!parsed.success || !isPidAlive(parsed.data.pid)) {
    return null;
  }
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  timer.unref?.();
  try {
    const response = await fetchFn(`http://${DAEMON_HOST}:${parsed.data.port}/health`, {
      headers: { [TOKEN_HEADER]: token },
      signal: controller.signal,
    });
    if (!response.ok) {
      return null;
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return null;
    }
    const health = HealthResponseSchema.safeParse(body);
    if (!health.success) {
      return null;
    }
    return { port: parsed.data.port, token, reused: true };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

const summarizeStderr = (text: string): string => {
  const trimmed = redactTokenShapes(text).trim();
  if (trimmed.length === 0) {
    return '';
  }
  return trimmed.length > MAX_STDERR_SUMMARY ? trimmed.slice(-MAX_STDERR_SUMMARY) : trimmed;
};

const detachChild = (child: ChildProcess): void => {
  try {
    child.unref();
  } catch {
    // ignore
  }
  const stderr = child.stderr as
    | (NodeJS.ReadableStream & { unref?: () => void; removeAllListeners?: (event: string) => void })
    | null;
  if (stderr !== null) {
    stderr.removeAllListeners?.('data');
    stderr.on('data', () => {});
    stderr.on('error', () => {});
    stderr.unref?.();
  }
  child.on('error', () => {});
};

/** 살아 있는 데몬을 재사용하거나 새로 기동한 뒤 종료하지 않고 백그라운드로 둔다. */
export const ensureDaemon = async (options: EnsureDaemonOptions): Promise<DaemonEndpoint> => {
  const fetchFn = options.fetchFn ?? fetch;
  const existing = await readLocalDaemon(options.homeDir, { fetchFn });
  if (existing !== null) {
    return existing;
  }
  if (!(await fileExists(options.bundlePath))) {
    throw new Error(`CSSPicker daemon bundle not found: ${options.bundlePath}`);
  }
  const spawnFn = options.spawnFn ?? spawn;
  const childEnv: Record<string, string | undefined> = {
    ...options.env,
    CSSPICKER_PORT: String(options.daemonPort),
    ...(options.inspectorBundlePath === undefined
      ? {}
      : { CSSPICKER_INSPECTOR_BUNDLE: options.inspectorBundlePath }),
  };
  let child: ChildProcess;
  try {
    child = spawnFn(process.execPath, [options.bundlePath], {
      env: childEnv,
      stdio: ['ignore', 'ignore', 'pipe'],
      detached: process.platform !== 'win32',
      windowsHide: true,
    });
  } catch (error) {
    throw new Error(
      `Failed to start CSSPicker daemon: ${error instanceof Error ? error.message : 'spawn failed'}`,
    );
  }

  let stderrText = '';
  const stderrStream = child.stderr;
  if (stderrStream !== null) {
    stderrStream.setEncoding?.('utf8');
    stderrStream.on('data', (chunk: string | Buffer) => {
      if (stderrText.length < MAX_STDERR_SUMMARY * 2) {
        stderrText += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      }
    });
    stderrStream.on('error', () => {});
  }

  let exitInfo: { readonly code: number | null; readonly signal: NodeJS.Signals | null } | null =
    null;
  let spawnError: Error | null = null;
  const onExit = (code: number | null, signal: NodeJS.Signals | null): void => {
    exitInfo = { code, signal };
  };
  const onError = (error: Error): void => {
    spawnError = error;
  };
  child.once('exit', onExit);
  child.once('error', onError);

  const now = options.now ?? Date.now;
  const sleep =
    options.sleep ??
    ((ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      }));
  const timeoutMs = options.timeoutMs ?? DEFAULT_START_TIMEOUT_MS;
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const deadline = now() + timeoutMs;

  const failOnExit = (): Error => {
    const info = exitInfo;
    const summary = summarizeStderr(stderrText);
    if (spawnError !== null) {
      return new Error(
        `Failed to start CSSPicker daemon: ${spawnError.message}${summary.length > 0 ? ` (${summary})` : ''}`,
      );
    }
    const reason =
      info === null
        ? 'unknown reason'
        : info.signal !== null
          ? `signal ${info.signal}`
          : `code ${info.code ?? 'unknown'}`;
    return new Error(
      `CSSPicker daemon exited before becoming ready (${reason})${summary.length > 0 ? `: ${summary}` : ''}`,
    );
  };

  for (;;) {
    if (spawnError !== null || exitInfo !== null) {
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
      throw failOnExit();
    }
    const endpoint = await readLocalDaemon(options.homeDir, { fetchFn });
    if (endpoint !== null) {
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
      detachChild(child);
      return { ...endpoint, reused: false };
    }
    if (spawnError !== null || exitInfo !== null) {
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
      throw failOnExit();
    }
    if (now() >= deadline) {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      child.removeListener('exit', onExit);
      child.removeListener('error', onError);
      detachChild(child);
      throw new Error(
        `Timed out waiting for the CSSPicker daemon to start on port ${options.daemonPort}.`,
      );
    }
    await sleep(pollIntervalMs);
  }
};
