// spec §6.2·§6.3·§6.4.3~§6.4.6·§6.6·NFR-05 수치 상수
export const DAEMON_HOST = '127.0.0.1' as const;
// INT-20261215-140847 §6.1 — 고정 스크립트 URL용 기본 포트·범위, 전환기 레거시 상수 유지.
export const DEFAULT_PORT = 49152 as const;
export const PORT_RANGE_END = 49161 as const;
export const LEGACY_DEFAULT_PORT = 19520 as const;
export const LEGACY_PORT_RANGE_END = 19529 as const;
export const EMBED_PROXY_PREFIX = '/__csspicker' as const;
export const EMBED_SCRIPT_PATH = '/inspector.js' as const;
export const AUTH_BOOTSTRAP_PATH = '/auth/bootstrap' as const;
export const BOOTSTRAP_TOKEN_TTL_MS = 15 * 60 * 1000;
export const TOKEN_HEADER = 'x-csspicker-token' as const;
export const WS_PATH = '/ws' as const;
export const WS_PROTOCOL = 'csspicker' as const;
export const WS_TOKEN_PROTOCOL_PREFIX = 'csspicker.token.' as const;
export const RUNTIME_DIR_NAME = '.csspicker' as const;
export const RUNTIME_FILE_NAME = 'runtime.json' as const;
export const PROJECT_ROOTS_FILE_NAME = 'project-roots.json' as const;
export const PAIRING_TOKEN_FILE_NAME = 'pairing-token' as const;
export const CLAIM_TIMEOUT_MS_DEFAULT = 7_200_000 as const;
export const PAIR_CODE_TTL_MS = 60_000 as const;
export const PAIRING_TOKEN_BYTES = 32 as const;
// INT-20261206-185959 — claimToken 바이트 수(64자 hex).
export const CLAIM_TOKEN_BYTES = 32 as const;
export const PAIR_CODE_BYTES = 24 as const;
export const TERMINAL_RETENTION_MS = 3_600_000 as const;
export const OS_QUERY_TIMEOUT_MS = 2_000 as const;
export const ORIGIN_CACHE_TTL_MS = 10_000 as const;
export const ANCHOR_WINDOW = 5 as const;
export const ANCHOR_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const BACKOFF = {
  initialMs: 500,
  factor: 2,
  maxMs: 30_000,
  jitter: 0.2,
} as const;
export const PREVIEW_STYLE_ID = '__csspicker_preview__' as const;
export const STYLE_REQUEST_MAX_LENGTH = 500 as const;
// INT-20261206-130548 §6.1 — 요청 경로 입력·큐 상한(400 vs 429 분류 공통 기준).
export const MAX_ITEMS_PER_REQUEST = 100 as const;
export const MAX_CHANGES_PER_ITEM = 100 as const;
export const MAX_NOTE_LENGTH = 65_536 as const;
export const MAX_RAW_CSS_LENGTH = 65_536 as const;
export const MAX_PENDING_QUEUE_SIZE = 1_000 as const;
export const OUTSIDE_ROOT_TTL_MS = 600_000 as const;
// INT-20261217-182318 §6.1.5 — 페이지 관측 원시 소스 경로 힌트 입력 상한.
export const MAX_SOURCE_PATH_HINTS = 16 as const;
export const MAX_SOURCE_PATH_HINT_LENGTH = 1_024 as const;
// INT-20261215-143721 §6.1 — 에이전트 라이브 프리뷰 키 격리·상한·TTL 상수.
export const AGENT_PREVIEW_KEY_PREFIX = '__agent-preview__:' as const;
export const MAX_PREVIEW_SESSIONS = 20 as const;
export const MAX_PREVIEW_VARIANTS = 5 as const;
export const MAX_PREVIEW_PATCHES_PER_VARIANT = 20 as const;
export const MAX_PREVIEW_DECLARATIONS_PER_PATCH = 50 as const;
export const MAX_PREVIEW_SELECTOR_LENGTH = 500 as const;
export const MAX_PREVIEW_SELECTOR_MATCHES = 50 as const;
export const MAX_PREVIEW_TITLE_LENGTH = 120 as const;
export const MAX_PREVIEW_FEEDBACK_LENGTH = 1_000 as const;
export const PREVIEW_SESSION_TTL_MS = 1_800_000 as const;
// INT-20261215-140844 §6.1.13 — 드래그 기반 DOM 이동(reorder) 상한·히스토리 상수.
export const MAX_DOM_MOVE_SELECTOR_LENGTH = 2_048 as const;
export const MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH = 256 as const;
export const MAX_DOM_MOVE_HISTORY = 50 as const;
// INT-20261215-140846 §6.1.10 — Headless 코딩 에이전트 CLI 실행기 상수.
export const AGENT_CONFIG_FILE_NAME = 'agent-config.json' as const;
export const DEFAULT_RUN_TIMEOUT_MS = 120_000 as const;
export const MIN_RUN_TIMEOUT_MS = 10_000 as const;
export const MAX_RUN_TIMEOUT_MS = 600_000 as const;
export const AGENT_PROBE_TIMEOUT_MS = 5_000 as const;
export const RUN_KILL_GRACE_MS = 5_000 as const;
export const RUN_LOG_FLUSH_MS = 100 as const;
export const RUN_LOG_CHUNK_BYTES = 4_096 as const;
export const RUN_LOG_MAX_BYTES = 262_144 as const;
export const MAX_RUN_CHANGE_IDS = MAX_ITEMS_PER_REQUEST;
// INT-20261224-123630 §6.1 — LLM 기반 스타일 미리보기 생성 상한·설정 파일 상수.
export const LLM_CONFIG_FILE_NAME = 'llm-config.json' as const;
export const STYLE_PREVIEW_UPSTREAM_TIMEOUT_MS = 8_000 as const;
export const STYLE_PREVIEW_CLIENT_TIMEOUT_MS = 10_000 as const;
export const STYLE_PREVIEW_MAX_CONCURRENT = 2 as const;
export const STYLE_PREVIEW_MAX_PER_MINUTE = 20 as const;
export const MAX_STYLE_PREVIEW_CONTEXT_CHILDREN = 12 as const;
export const MAX_STYLE_PREVIEW_DECLARATIONS_PER_PATCH = 20 as const;
export const MAX_STYLE_PREVIEW_VALUE_LENGTH = 200 as const;
// INT-20261225-011034 §6.1.19 — 항목 하나의 조건·위치 요청 상한.
export const MAX_STRUCTURED_REQUESTS = 8 as const;
export const MAX_STRUCTURED_REQUEST_DECLARATIONS = 16 as const;
// INT-20261225-011036 §6.1 — 해석 못 한 요청 로컬 기록 파일·상한.
export const UNPARSED_REQUESTS_FILE_NAME = 'unparsed-requests.json' as const;
export const MAX_UNPARSED_REQUESTS = 200 as const;
export const MAX_UNPARSED_REQUESTS_PER_POST = 20 as const;
