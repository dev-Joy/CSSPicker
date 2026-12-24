import assert from 'node:assert/strict';
import { join } from 'node:path';
import { HealthResponseSchema, TOKEN_HEADER, type HealthResponse } from '@csspicker/shared';
import { isWindows, repoRoot } from '../support/paths';
import { waitForHttp } from './ports';
import { spawnManaged, type ManagedProcess } from './process-group';
import {
  assertPrivateMode,
  pairingTokenFilePath,
  readPairingToken,
  readRuntimeFile,
  runtimeFilePath,
} from './temp-home';

export type TestDaemon = {
  readonly port: number;
  readonly token: string;
  readonly process: ManagedProcess;
  health(): Promise<HealthResponse>;
  stop(): Promise<void>;
};

export type StartDaemonOptions = {
  readonly home: string;
  readonly port: number;
  readonly claimTimeoutMs?: number;
  /** 데몬에 명시적으로 넘길 환경변수. 상속분에서 LLM 관련 변수를 지운 뒤 적용한다. */
  readonly env?: Readonly<Record<string, string>>;
};

const LLM_ENV_NAME_RE =
  /^(?:ANTHROPIC_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|OPENAI_API_KEY|CSSPICKER_LLM_.*)$/i;

/** 개발자의 API 키·LLM 설정이 테스트 프로세스로 넘어가지 않게 한다(INT-20261224-123630 AC-18). */
export const withoutLlmEnv = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv =>
  Object.fromEntries(Object.entries(env).filter(([name]) => !LLM_ENV_NAME_RE.test(name)));

const daemonUrl = (port: number): string => `http://127.0.0.1:${port}`;

export const startDaemon = async (options: StartDaemonOptions): Promise<TestDaemon> => {
  // Windows: 임시 USERPROFILE 이 PowerShell 5.1 모듈 분석 캐시 경로를 바꿔 캐시가 무효화되고
  // powershell.exe 호출마다 +1s 지연된다 → 실제 LOCALAPPDATA 캐시 경로를 고정한다(INT-20261217-193005).
  const localAppData = process.env.LOCALAPPDATA;
  const psModuleCacheEnv: NodeJS.ProcessEnv =
    isWindows() && localAppData !== undefined
      ? {
          PSModuleAnalysisCachePath:
            process.env.PSModuleAnalysisCachePath ??
            join(localAppData, 'Microsoft', 'Windows', 'PowerShell', 'ModuleAnalysisCache'),
        }
      : {};
  const env: NodeJS.ProcessEnv = {
    ...withoutLlmEnv(process.env),
    HOME: options.home,
    USERPROFILE: options.home,
    CSSPICKER_PORT: String(options.port),
    ...(options.claimTimeoutMs === undefined
      ? {}
      : { CSSPICKER_CLAIM_TIMEOUT_MS: String(options.claimTimeoutMs) }),
    ...psModuleCacheEnv,
    ...options.env,
  };
  assert.deepEqual(
    Object.keys(env).filter((name) => LLM_ENV_NAME_RE.test(name)),
    Object.keys(options.env ?? {}).filter((name) => LLM_ENV_NAME_RE.test(name)),
    'daemon env must contain only explicitly passed LLM variables (AC-18)',
  );

  const managed = spawnManaged({
    command: process.execPath,
    args: [join(repoRoot, 'packages/daemon/dist/bin.js')],
    cwd: repoRoot,
    env,
    label: 'daemon',
  });

  try {
    const token = await readPairingToken(options.home);
    const runtime = await readRuntimeFile(options.home);
    assert.equal(runtime.port, options.port, 'runtime.json port must equal CSSPICKER_PORT');
    assert.equal(runtime.pid, managed.pid, 'runtime.json pid must be the spawned daemon pid');
    await assertPrivateMode(runtimeFilePath(options.home));
    await assertPrivateMode(pairingTokenFilePath(options.home));

    const health = await waitForHttp(`${daemonUrl(options.port)}/health`, {
      timeoutMs: 15_000,
      init: { headers: { [TOKEN_HEADER]: token } },
      predicate: async (response) => {
        if (response.status !== 200) {
          return false;
        }
        const parsed = HealthResponseSchema.safeParse(await response.json());
        return parsed.success && parsed.data.service === 'csspicker-daemon';
      },
    });
    const body = HealthResponseSchema.parse(await health.json());
    assert.equal(body.ok, true);
    assert.equal(body.service, 'csspicker-daemon');

    return {
      port: options.port,
      token,
      process: managed,
      health: async () => {
        const response = await waitForHttp(`${daemonUrl(options.port)}/health`, {
          timeoutMs: 5_000,
          init: { headers: { [TOKEN_HEADER]: token } },
        });
        return HealthResponseSchema.parse(await response.json());
      },
      stop: async () => {
        await managed.stop();
      },
    };
  } catch (error) {
    await managed.stop();
    throw new Error(
      `test daemon failed to start (${managed.label}): ${error instanceof Error ? error.message : String(error)}\n${managed.output().slice(-2_000)}`,
    );
  }
};
