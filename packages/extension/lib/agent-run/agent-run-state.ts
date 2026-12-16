import type {
  AgentAdapterId,
  AgentPreference,
  DetectedAgent,
  RunLogEntry,
  RunSummary,
  WsServerEvent,
} from '@csspicker/shared';

// INT-20261215-140846 FR-08 — SidePanel Headless 실행 상태(순수 리듀서). EditState 와 분리해
// run:* WS 이벤트·HTTP 응답을 한곳에서 수렴시킨다(runId 불일치 이벤트는 무시).

/** 클라이언트 로그 보관 상한(최근 N개). */
export const AGENT_RUN_LOG_LIMIT = 500;

/** 사용자가 Headless 대신 기존 MCP 큐 수동 흐름을 고른 상태. */
export const MCP_QUEUE_MODE = 'mcp-queue' as const;
export type AgentRunMode = AgentPreference | typeof MCP_QUEUE_MODE;

export type AgentRunState = {
  readonly agents: readonly DetectedAgent[];
  readonly preference: AgentPreference;
  readonly activeAgentId: AgentAdapterId | null;
  /** 에이전트 목록을 한 번이라도 받았는지(미수신이면 MCP 폴백 유지). */
  readonly loaded: boolean;
  readonly mcpQueueMode: boolean;
  readonly run: RunSummary | null;
  readonly logs: readonly RunLogEntry[];
  readonly truncated: boolean;
  readonly error: string | null;
};

export const INITIAL_AGENT_RUN_STATE: AgentRunState = {
  agents: [],
  preference: 'auto',
  activeAgentId: null,
  loaded: false,
  mcpQueueMode: false,
  run: null,
  logs: [],
  truncated: false,
  error: null,
};

export type AgentRunAction =
  | {
      readonly type: 'agents/loaded';
      readonly agents: readonly DetectedAgent[];
      readonly preference: AgentPreference;
      readonly activeAgentId: AgentAdapterId | null;
    }
  | {
      readonly type: 'config/updated';
      readonly preference: AgentPreference;
      readonly activeAgentId: AgentAdapterId | null;
    }
  | { readonly type: 'mode/mcpQueue'; readonly enabled: boolean }
  | { readonly type: 'run/started'; readonly run: RunSummary }
  | { readonly type: 'run/synced'; readonly run: RunSummary; readonly logs: readonly RunLogEntry[] }
  | { readonly type: 'run/updated'; readonly run: RunSummary }
  | { readonly type: 'run/log'; readonly runId: string; readonly entry: RunLogEntry }
  /** 데몬이 run 을 더는 알지 못함(404 run-not-found, 데몬 재시작 등) — 진행 중 run 을 종료 처리. */
  | { readonly type: 'run/lost'; readonly runId: string; readonly message: string }
  | { readonly type: 'error'; readonly message: string | null };

const appendLog = (logs: readonly RunLogEntry[], entry: RunLogEntry): readonly RunLogEntry[] => {
  if (logs.some((existing) => existing.seq === entry.seq)) {
    return logs;
  }
  const next = [...logs, entry];
  return next.length > AGENT_RUN_LOG_LIMIT ? next.slice(next.length - AGENT_RUN_LOG_LIMIT) : next;
};

const limitLogs = (logs: readonly RunLogEntry[]): readonly RunLogEntry[] =>
  logs.length > AGENT_RUN_LOG_LIMIT ? logs.slice(logs.length - AGENT_RUN_LOG_LIMIT) : logs;

/**
 * 같은 run 의 status 단조성 — 종료 상태(completed/failed/cancelled)를 받은 뒤 늦게 도착한 'running'
 * 스냅샷(start/cancel HTTP 응답)은 무시하고 종료 필드(finishedAt/exitCode/errorMessage)를 보존한다.
 */
const mergeSameRun = (current: RunSummary, incoming: RunSummary): RunSummary =>
  current.status !== 'running' && incoming.status === 'running' ? current : incoming;

export const reduceAgentRun = (state: AgentRunState, action: AgentRunAction): AgentRunState => {
  switch (action.type) {
    case 'agents/loaded':
      return {
        ...state,
        agents: action.agents,
        preference: action.preference,
        activeAgentId: action.activeAgentId,
        loaded: true,
      };
    case 'config/updated':
      return { ...state, preference: action.preference, activeAgentId: action.activeAgentId };
    case 'mode/mcpQueue':
      return { ...state, mcpQueueMode: action.enabled };
    case 'run/started':
      // 같은 run 의 WS run:started 가 먼저 도착했으면 로그를 보존한다.
      if (state.run?.runId === action.run.runId) {
        return { ...state, run: mergeSameRun(state.run, action.run), error: null };
      }
      return { ...state, run: action.run, logs: [], truncated: false, error: null };
    case 'run/synced': {
      // 재연결 GET 응답이 다른 run 의 것이면 무시하고, 같은 run 이면 종료 상태를 보존한다.
      if (state.run !== null && state.run.runId !== action.run.runId) {
        return state;
      }
      const logs = limitLogs(action.logs);
      return {
        ...state,
        run: state.run === null ? action.run : mergeSameRun(state.run, action.run),
        logs,
        truncated: logs.some((entry) => entry.truncated === true),
      };
    }
    case 'run/updated':
      if (state.run !== null && state.run.runId !== action.run.runId) {
        return state;
      }
      return {
        ...state,
        run: state.run === null ? action.run : mergeSameRun(state.run, action.run),
      };
    case 'run/log':
      if (state.run === null || state.run.runId !== action.runId) {
        return state;
      }
      return {
        ...state,
        logs: appendLog(state.logs, action.entry),
        truncated: state.truncated || action.entry.truncated === true,
      };
    case 'run/lost':
      if (
        state.run === null ||
        state.run.runId !== action.runId ||
        state.run.status !== 'running'
      ) {
        return state;
      }
      return { ...state, run: { ...state.run, status: 'failed', errorMessage: action.message } };
    case 'error':
      return { ...state, error: action.message };
    default:
      return state;
  }
};

/** run:* WS 이벤트 → 리듀서 액션(그 외 이벤트는 null). */
export const actionOfWsEvent = (event: WsServerEvent): AgentRunAction | null => {
  switch (event.type) {
    case 'run:started':
      return { type: 'run/started', run: event.payload.run };
    case 'run:completed':
    case 'run:failed':
    case 'run:cancelled':
      return { type: 'run/updated', run: event.payload.run };
    case 'run:log':
      return { type: 'run/log', runId: event.payload.runId, entry: event.payload.entry };
    default:
      return null;
  }
};

export const isRunActive = (state: AgentRunState): boolean => state.run?.status === 'running';

/** Headless 실행 가능 여부 — 목록 수신 완료 + 활성 에이전트 존재 + MCP 큐 모드 아님. */
export const canRunHeadless = (state: AgentRunState): boolean =>
  state.loaded && !state.mcpQueueMode && state.activeAgentId !== null;

export const modeOf = (state: AgentRunState): AgentRunMode =>
  state.mcpQueueMode ? MCP_QUEUE_MODE : state.preference;
