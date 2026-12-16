import { useCallback, useEffect, useReducer, useRef } from 'react';
import type { AgentPreference, RunError, WsServerEvent } from '@csspicker/shared';
import type { DaemonAdapter, RunRouteOutcome } from '../edit-store/daemon-adapter';
import {
  INITIAL_AGENT_RUN_STATE,
  MCP_QUEUE_MODE,
  actionOfWsEvent,
  canRunHeadless,
  reduceAgentRun,
  type AgentRunMode,
  type AgentRunState,
} from './agent-run-state';

// INT-20261215-140846 FR-08 — SidePanel Headless 실행 훅. use-agent-previews 패턴과 동일하게
// WS 이벤트는 handleWsEvent 로 받고, 재연결 시 진행 중 run 을 GET /runs/:runId 로 복구한다.

export type AgentRunDaemonClient = Pick<
  DaemonAdapter,
  'getAgents' | 'updateAgentConfig' | 'startRun' | 'getRun' | 'cancelRun'
>;

export type UseAgentRunOptions = {
  readonly daemon: AgentRunDaemonClient;
  /** 401 응답 시 재페어링 안내를 띄우는 콜백(선택). */
  readonly onPairingRequired?: () => void;
};

export type StartRunResult = 'started' | 'failed';

export type AgentRunController = {
  readonly state: AgentRunState;
  readonly canRunHeadless: boolean;
  refreshAgents(refresh?: boolean): Promise<void>;
  setMode(mode: AgentRunMode): Promise<void>;
  start(changeIds: readonly string[]): Promise<StartRunResult>;
  cancel(): Promise<void>;
  handleWsEvent(event: WsServerEvent): void;
  handleReconnect(): void;
};

const RUN_ERROR_MESSAGES: Readonly<Record<RunError['error'], string>> = {
  'project-root-unresolved':
    '프로젝트 루트를 확정하지 못했습니다 — 대상 변경의 프로젝트를 확인하세요.',
  'no-available-agent': '사용 가능한 코딩 에이전트 CLI가 없습니다.',
  'changes-not-found': '데몬에서 대상 변경을 찾지 못했습니다.',
  'run-already-active': '이미 실행 중인 에이전트 작업이 있습니다.',
  'changes-already-claimed': '다른 에이전트가 이미 선점한 변경이 있습니다.',
  'run-not-found': '실행 기록을 찾지 못했습니다.',
  'run-not-active': '이미 종료된 실행입니다.',
};

/** start 경로의 run-not-active 는 데몬 종료 중 거부(409 'runner is shutting down')다. */
const START_SHUTTING_DOWN_MESSAGE = '데몬이 종료 중입니다. 잠시 후 다시 시도하세요.';

/** 데몬 재시작 등으로 run 을 찾지 못한(404 run-not-found) 진행 중 run 의 종료 안내. */
const RUN_LOST_MESSAGE = '데몬 재시작으로 실행 정보를 찾을 수 없습니다.';

const isRunNotFound = <T>(outcome: RunRouteOutcome<T>): boolean =>
  outcome.kind === 'run-error' && outcome.error.error === 'run-not-found';

const messageOf = <T>(outcome: Exclude<RunRouteOutcome<T>, { kind: 'ok' }>): string => {
  switch (outcome.kind) {
    case 'run-error':
      return RUN_ERROR_MESSAGES[outcome.error.error];
    case 'invalid':
      return outcome.issues.length > 0
        ? `요청이 거부되었습니다: ${outcome.issues.join(', ')}`
        : '요청이 거부되었습니다.';
    case 'pairing-required':
      return '데몬 재페어링이 필요합니다.';
    default:
      return '데몬과 통신하지 못했습니다.';
  }
};

export const useAgentRun = (options: UseAgentRunOptions): AgentRunController => {
  const [state, dispatch] = useReducer(reduceAgentRun, INITIAL_AGENT_RUN_STATE);
  const stateRef = useRef(state);
  const optionsRef = useRef(options);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const fail = useCallback(<T>(outcome: Exclude<RunRouteOutcome<T>, { kind: 'ok' }>): void => {
    if (outcome.kind === 'pairing-required') {
      optionsRef.current.onPairingRequired?.();
    }
    dispatch({ type: 'error', message: messageOf(outcome) });
  }, []);

  const refreshAgents = useCallback(
    async (refresh?: boolean): Promise<void> => {
      const outcome = await optionsRef.current.daemon.getAgents(refresh);
      if (outcome.kind !== 'ok') {
        // 목록 미수신은 조용히 MCP 폴백(초기 연결 전 호출 등) — 명시 새로고침만 오류로 알린다.
        if (refresh === true) {
          fail(outcome);
        }
        return;
      }
      dispatch({
        type: 'agents/loaded',
        agents: outcome.response.agents,
        preference: outcome.response.preference,
        activeAgentId: outcome.response.activeAgentId,
      });
    },
    [fail],
  );

  const setMode = useCallback(
    async (mode: AgentRunMode): Promise<void> => {
      if (mode === MCP_QUEUE_MODE) {
        dispatch({ type: 'mode/mcpQueue', enabled: true });
        return;
      }
      dispatch({ type: 'mode/mcpQueue', enabled: false });
      const preference: AgentPreference = mode;
      const outcome = await optionsRef.current.daemon.updateAgentConfig(preference);
      if (outcome.kind !== 'ok') {
        fail(outcome);
        return;
      }
      dispatch({
        type: 'config/updated',
        preference: outcome.response.preference,
        activeAgentId: outcome.response.activeAgentId,
      });
    },
    [fail],
  );

  const start = useCallback(
    async (changeIds: readonly string[]): Promise<StartRunResult> => {
      const ids = [...new Set(changeIds)];
      if (ids.length === 0) {
        return 'failed';
      }
      const outcome = await optionsRef.current.daemon.startRun({ changeIds: ids });
      if (outcome.kind !== 'ok') {
        if (outcome.kind === 'run-error' && outcome.error.error === 'run-not-active') {
          dispatch({ type: 'error', message: START_SHUTTING_DOWN_MESSAGE });
          return 'failed';
        }
        fail(outcome);
        return 'failed';
      }
      dispatch({ type: 'run/started', run: outcome.run });
      return 'started';
    },
    [fail],
  );

  const cancel = useCallback(async (): Promise<void> => {
    const run = stateRef.current.run;
    if (run === null || run.status !== 'running') {
      return;
    }
    const outcome = await optionsRef.current.daemon.cancelRun(run.runId);
    if (outcome.kind !== 'ok') {
      if (isRunNotFound(outcome)) {
        dispatch({ type: 'run/lost', runId: run.runId, message: RUN_LOST_MESSAGE });
        return;
      }
      fail(outcome);
      return;
    }
    dispatch({ type: 'run/updated', run: outcome.run });
  }, [fail]);

  const handleWsEvent = useCallback((event: WsServerEvent): void => {
    const action = actionOfWsEvent(event);
    if (action !== null) {
      dispatch(action);
    }
  }, []);

  const handleReconnect = useCallback((): void => {
    void refreshAgents();
    const run = stateRef.current.run;
    if (run === null || run.status !== 'running') {
      return;
    }
    void optionsRef.current.daemon.getRun(run.runId).then((outcome) => {
      if (outcome.kind === 'ok') {
        dispatch({ type: 'run/synced', run: outcome.response.run, logs: outcome.response.logs });
      } else if (isRunNotFound(outcome)) {
        dispatch({ type: 'run/lost', runId: run.runId, message: RUN_LOST_MESSAGE });
      }
      // 네트워크·페어링 오류는 다음 재연결에서 다시 시도한다.
    });
  }, [refreshAgents]);

  return {
    state,
    canRunHeadless: canRunHeadless(state),
    refreshAgents,
    setMode,
    start,
    cancel,
    handleWsEvent,
    handleReconnect,
  };
};
