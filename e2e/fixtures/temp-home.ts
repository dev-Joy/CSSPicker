import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  LLM_CONFIG_FILE_NAME,
  PAIRING_TOKEN_FILE_NAME,
  RUNTIME_DIR_NAME,
  RUNTIME_FILE_NAME,
  RuntimeFileSchema,
  type LlmProviderId,
  type RuntimeFile,
} from '@csspicker/shared';
import { isPosixLike } from '../support/paths';

export type TempHome = {
  readonly dir: string;
  remove(): Promise<void>;
};

/** OS 임시 디렉터리(저장소 밖)에 격리 HOME 을 만든다(spec §6.2.3-1). */
export const createTempHome = async (): Promise<TempHome> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-e2e-home-'));
  return {
    dir,
    remove: () => rm(dir, { recursive: true, force: true }),
  };
};

export const runtimeFilePath = (home: string): string =>
  join(home, RUNTIME_DIR_NAME, RUNTIME_FILE_NAME);
export const pairingTokenFilePath = (home: string): string =>
  join(home, RUNTIME_DIR_NAME, PAIRING_TOKEN_FILE_NAME);

/** 테스트 전용 가짜 키(실제 키 아님). */
export const FAKE_LLM_KEYS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: 'fake-anthropic-key-000001',
  google: 'fake-google-key-000002',
  openai: 'fake-openai-key-000003',
};

/** 세 회사의 가짜 키를 모두 등록하고 활성 회사를 정한다. 데몬이 요청마다 다시 읽으므로 전환에도 쓴다. */
export const writeLlmConfig = async (
  home: string,
  activeProvider: LlmProviderId,
): Promise<void> => {
  const dir = join(home, RUNTIME_DIR_NAME);
  const path = join(dir, LLM_CONFIG_FILE_NAME);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const providers = Object.fromEntries(
    Object.entries(FAKE_LLM_KEYS).map(([id, apiKey]) => [
      id,
      { apiKey, consentedAt: '2026-12-24T00:00:00.000Z' },
    ]),
  );
  await writeFile(path, JSON.stringify({ activeProvider, providers }), { mode: 0o600 });
  await chmod(path, 0o600);
};

const waitForFile = async (
  path: string,
  timeoutMs: number,
  intervalMs = 100,
): Promise<string> => {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'file not created yet';
  while (Date.now() < deadline) {
    try {
      return await readFile(path, 'utf8');
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => {
      setTimeout(resolve, intervalMs);
    });
  }
  throw new Error(`timed out waiting for ${path}: ${lastError}`);
};

export const readPairingToken = async (home: string, timeoutMs = 15_000): Promise<string> => {
  const raw = await waitForFile(pairingTokenFilePath(home), timeoutMs);
  const token = raw.trim();
  assert.match(token, /^[0-9a-f]{64}$/, 'pairing token must be a 64-char lowercase hex value');
  return token;
};

export const readRuntimeFile = async (home: string, timeoutMs = 15_000): Promise<RuntimeFile> => {
  const raw = await waitForFile(runtimeFilePath(home), timeoutMs);
  const json: unknown = JSON.parse(raw);
  assert.ok(typeof json === 'object' && json !== null, 'runtime.json must be an object');
  assert.deepEqual(
    Object.keys(json as Record<string, unknown>).sort(),
    ['pid', 'port', 'version'],
    'runtime.json must contain only { pid, port, version } (no token)',
  );
  const parsed = RuntimeFileSchema.safeParse(json);
  assert.ok(parsed.success, `runtime.json did not match RuntimeFileSchema: ${raw}`);
  return parsed.data;
};

/** POSIX 에서 파일 권한이 정확히 0600 인지 확인한다. Windows ACL 검증은 범위 밖(실행 미검증). */
export const assertPrivateMode = async (path: string): Promise<void> => {
  if (!isPosixLike()) {
    return;
  }
  const info = await stat(path);
  assert.equal(info.mode & 0o777, 0o600, `${path} must be mode 0600`);
};
