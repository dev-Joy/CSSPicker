import {
  CLAIM_TIMEOUT_MS_DEFAULT,
  DEFAULT_PORT,
  DEFAULT_RUN_TIMEOUT_MS,
  MAX_RUN_TIMEOUT_MS,
  MIN_RUN_TIMEOUT_MS,
  PORT_RANGE_END,
} from '@csspicker/shared';

// spec §6.4.3 — 환경변수 CSSPICKER_PORT · CSSPICKER_CLAIM_TIMEOUT_MS · CSSPICKER_EXTENSION_IDS
export type DaemonConfig = {
  readonly startPort: number;
  readonly portRangeEnd: number;
  readonly claimTimeoutMs: number;
  /** 허용 Extension ID 목록. null 이면 `chrome-extension://[a-p]{32}` 형식 + 유효 토큰 허용. */
  readonly extensionIds: readonly string[] | null;
  readonly homeDir: string;
  /** INT-20261215-140846 — Headless CLI 실행 타임아웃(CSSPICKER_RUN_TIMEOUT_MS). */
  readonly runTimeoutMs: number;
  /** INT-20261215-140847 — inspector.iife.js 번들 경로(CSSPICKER_INSPECTOR_BUNDLE, 미설정 시 null). */
  readonly inspectorBundlePath: string | null;
  /** INT-20261224-123630 — 세 LLM 회사 주소를 함께 대체하는 루프백 http 주소(CSSPICKER_LLM_BASE_URL, 테스트용). */
  readonly llmBaseUrl: string | null;
};

export type DaemonEnv = Readonly<Record<string, string | undefined>>;

export class DaemonConfigError extends Error {
  override name = 'DaemonConfigError';
}

const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;
const INTEGER_PATTERN = /^\d+$/;

const parseInteger = (name: string, raw: string, min: number, max: number): number => {
  const trimmed = raw.trim();
  const value = INTEGER_PATTERN.test(trimmed) ? Number(trimmed) : Number.NaN;
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new DaemonConfigError(`${name} must be an integer in ${min}..${max}`);
  }
  return value;
};

const parseExtensionIds = (raw: string | undefined): readonly string[] | null => {
  if (raw === undefined) {
    return null;
  }
  const ids = raw
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id.length > 0);
  if (ids.length === 0) {
    return null;
  }
  const invalid = ids.find((id) => !EXTENSION_ID_PATTERN.test(id));
  if (invalid !== undefined) {
    throw new DaemonConfigError('CSSPICKER_EXTENSION_IDS must be comma-separated [a-p]{32} ids');
  }
  return Object.freeze([...new Set(ids)]);
};

const parseInspectorBundlePath = (raw: string | undefined): string | null => {
  if (raw === undefined) {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length === 0 ? null : trimmed;
};

const LLM_BASE_URL_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];

/** API 키가 외부로 나가지 않도록 루프백 http 주소만 허용한다. 값은 오류 문구에 넣지 않는다. */
const parseLlmBaseUrl = (raw: string | undefined): string | null => {
  const trimmed = raw?.trim() ?? '';
  if (trimmed === '') {
    return null;
  }
  const url = URL.canParse(trimmed) ? new URL(trimmed) : null;
  if (
    url === null ||
    url.protocol !== 'http:' ||
    !LLM_BASE_URL_HOSTS.includes(url.hostname) ||
    url.username !== '' ||
    url.password !== '' ||
    url.search !== '' ||
    url.hash !== ''
  ) {
    throw new DaemonConfigError(
      'CSSPICKER_LLM_BASE_URL must be an http URL on 127.0.0.1, localhost or [::1]',
    );
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
};

/**
 * 환경변수에서 데몬 설정을 산출한다.
 * - 시작 포트가 기본 범위(49152~49161) 안이면 그 범위 끝까지 자동 할당, 범위 밖이면 지정 포트 1개만 시도한다.
 */
export const resolveDaemonConfig = (env: DaemonEnv, homeDir: string): DaemonConfig => {
  const startPort =
    env.CSSPICKER_PORT === undefined || env.CSSPICKER_PORT.trim() === ''
      ? DEFAULT_PORT
      : parseInteger('CSSPICKER_PORT', env.CSSPICKER_PORT, 1, 65535);
  const portRangeEnd =
    startPort >= DEFAULT_PORT && startPort <= PORT_RANGE_END ? PORT_RANGE_END : startPort;
  const claimTimeoutMs =
    env.CSSPICKER_CLAIM_TIMEOUT_MS === undefined || env.CSSPICKER_CLAIM_TIMEOUT_MS.trim() === ''
      ? CLAIM_TIMEOUT_MS_DEFAULT
      : parseInteger(
          'CSSPICKER_CLAIM_TIMEOUT_MS',
          env.CSSPICKER_CLAIM_TIMEOUT_MS,
          1,
          2_147_483_647,
        );
  const runTimeoutMs =
    env.CSSPICKER_RUN_TIMEOUT_MS === undefined || env.CSSPICKER_RUN_TIMEOUT_MS.trim() === ''
      ? DEFAULT_RUN_TIMEOUT_MS
      : parseInteger(
          'CSSPICKER_RUN_TIMEOUT_MS',
          env.CSSPICKER_RUN_TIMEOUT_MS,
          MIN_RUN_TIMEOUT_MS,
          MAX_RUN_TIMEOUT_MS,
        );
  return {
    startPort,
    portRangeEnd,
    claimTimeoutMs,
    extensionIds: parseExtensionIds(env.CSSPICKER_EXTENSION_IDS),
    homeDir,
    runTimeoutMs,
    inspectorBundlePath: parseInspectorBundlePath(env.CSSPICKER_INSPECTOR_BUNDLE),
    llmBaseUrl: parseLlmBaseUrl(env.CSSPICKER_LLM_BASE_URL),
  };
};
