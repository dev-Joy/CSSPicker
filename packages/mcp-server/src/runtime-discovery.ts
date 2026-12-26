import { readFile as readFileAsync } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import {
  checkPidAlive,
  parseRuntimeFileContent,
  resolvePairingTokenFilePath,
  resolveRuntimeFilePath,
  type McpToolError,
  type RuntimeFile,
} from '@csspicker/shared';
import { createMcpToolError } from './errors.js';

// spec §6.4.3 · §6.5-5 · E-17 · E-21 — runtime.json 은 { pid, port, version },
// 토큰은 ~/.csspicker/pairing-token 에서 로드한다(모두 임시 홈 자동 탐지, 비밀값 env 불요).
export type RuntimeDiscoveryDeps = {
  readonly readFile: (path: string) => Promise<string>;
  readonly isPidAlive: (pid: number) => boolean;
};

export type RuntimeLoadResult =
  | { readonly ok: true; readonly runtime: RuntimeFile; readonly token: string }
  | { readonly ok: false; readonly error: McpToolError };

/** signal 0 으로 생존 확인. EPERM 은 프로세스가 존재하므로 살아 있음으로 본다. */
export const isPidAlive = (pid: number): boolean =>
  checkPidAlive(pid, (p, s) => process.kill(p, s));

const defaultDeps: RuntimeDiscoveryDeps = {
  readFile: (path) => readFileAsync(path, 'utf8'),
  isPidAlive,
};

const assertAbsoluteHome = (homeDir: string): void => {
  if (!isAbsolute(homeDir)) {
    throw new Error('homeDir must be an absolute path');
  }
};

export const runtimeFilePath = (homeDir: string): string => {
  assertAbsoluteHome(homeDir);
  return resolveRuntimeFilePath(homeDir, join);
};

export const pairingTokenFilePath = (homeDir: string): string => {
  assertAbsoluteHome(homeDir);
  return resolvePairingTokenFilePath(homeDir, join);
};

const notRunning = (message: string): RuntimeLoadResult => ({
  ok: false,
  error: createMcpToolError('daemon-not-running', message),
});

const readPairingToken = async (
  path: string,
  readFile: RuntimeDiscoveryDeps['readFile'],
): Promise<string | null> => {
  try {
    const token = (await readFile(path)).trim();
    return token.length > 0 ? token : null;
  } catch {
    return null;
  }
};

/**
 * runtime.json 과 pairing-token 을 읽어 검증한다. 미존재·손상·스키마 불일치·pid 미생존·
 * 토큰 미존재는 daemon-not-running. 오류 메시지에는 파일 내용(토큰)을 포함하지 않는다.
 */
export const loadRuntime = async (
  homeDir: string,
  deps: Partial<RuntimeDiscoveryDeps> = {},
): Promise<RuntimeLoadResult> => {
  const { readFile, isPidAlive: pidAlive } = { ...defaultDeps, ...deps };
  const path = runtimeFilePath(homeDir);
  let raw: string;
  try {
    raw = await readFile(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    return notRunning(
      code === 'ENOENT'
        ? `CSSPicker daemon is not running: ${path} was not found`
        : `CSSPicker daemon runtime file ${path} could not be read (${code ?? 'unknown error'})`,
    );
  }
  const parsed = parseRuntimeFileContent(raw);
  if (!parsed.ok) {
    return notRunning(
      parsed.reason === 'invalid_json'
        ? `CSSPicker daemon runtime file ${path} is not valid JSON`
        : `CSSPicker daemon runtime file ${path} does not match the expected schema`,
    );
  }
  if (!pidAlive(parsed.data.pid)) {
    return notRunning(
      `CSSPicker daemon is not running: stale ${path} (pid ${parsed.data.pid} is not alive)`,
    );
  }

  const tokenPath = pairingTokenFilePath(homeDir);
  const token = await readPairingToken(tokenPath, readFile);
  if (token === null) {
    return notRunning(
      `CSSPicker daemon pairing token ${tokenPath} was not found; restart the daemon to recreate it`,
    );
  }
  return { ok: true, runtime: parsed.data, token };
};
