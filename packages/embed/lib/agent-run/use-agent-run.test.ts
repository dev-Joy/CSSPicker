import { act, createElement, useEffect } from 'react';
import type { RunSummary } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../testing/render';
import {
  useAgentRun,
  type AgentRunController,
  type AgentRunDaemonClient,
  type UseAgentRunOptions,
} from './use-agent-run';

const RUN: RunSummary = {
  runId: 'run-1',
  agentId: 'claude',
  status: 'running',
  projectRoot: '/work/app',
  changeIds: ['c1', 'c2'],
  startedAt: '2026-12-16T00:00:00.000Z',
  finishedAt: null,
  exitCode: null,
  errorMessage: null,
};

const AGENTS = {
  kind: 'ok' as const,
  response: {
    agents: [
      {
        id: 'claude' as const,
        displayName: 'Claude Code',
        available: true,
        version: '2.0.0',
        binaryPath: '~/bin/claude',
        reason: null,
      },
    ],
    preference: 'auto' as const,
    activeAgentId: 'claude' as const,
  },
};

const makeDaemon = (overrides: Partial<AgentRunDaemonClient> = {}): AgentRunDaemonClient => ({
  getAgents: vi.fn(async () => AGENTS),
  updateAgentConfig: vi.fn(async () => ({
    kind: 'ok' as const,
    response: { preference: 'auto' as const, activeAgentId: 'claude' as const },
  })),
  startRun: vi.fn(async () => ({ kind: 'ok' as const, run: RUN })),
  getRun: vi.fn(async () => ({ kind: 'ok' as const, response: { run: RUN, logs: [] } })),
  cancelRun: vi.fn(async () => ({
    kind: 'ok' as const,
    run: { ...RUN, status: 'cancelled' as const },
  })),
  ...overrides,
});

const mountHook = (options: UseAgentRunOptions): (() => AgentRunController) => {
  let latest: AgentRunController | null = null;
  function Harness() {
    const controller = useAgentRun(options);
    useEffect(() => {
      latest = controller;
    });
    return null;
  }
  render(createElement(Harness));
  return () => {
    if (latest === null) {
      throw new Error('hook not mounted');
    }
    return latest;
  };
};

afterEach(() => {
  cleanupDom();
});

describe('useAgentRun', () => {
  it('loads agents on reconnect and starts a deduplicated run', async () => {
    const daemon = makeDaemon();
    const hook = mountHook({ daemon });
    expect(hook().canRunHeadless).toBe(false);

    await act(async () => {
      hook().handleReconnect();
    });
    expect(hook().canRunHeadless).toBe(true);

    let result: string | undefined;
    await act(async () => {
      result = await hook().start(['c1', 'c2', 'c1']);
    });
    expect(result).toBe('started');
    expect(daemon.startRun).toHaveBeenCalledWith({ changeIds: ['c1', 'c2'] });
    expect(hook().state.run?.runId).toBe('run-1');
  });

  it('reports a structured conflict without starting', async () => {
    const daemon = makeDaemon({
      startRun: vi.fn(async () => ({
        kind: 'run-error' as const,
        error: { error: 'run-already-active' as const, message: 'busy', activeRunId: 'run-0' },
      })),
    });
    const hook = mountHook({ daemon });
    let result: string | undefined;
    await act(async () => {
      result = await hook().start(['c1']);
    });
    expect(result).toBe('failed');
    expect(hook().state.error).toBe('이미 실행 중인 에이전트 작업이 있습니다.');
    expect(hook().state.run).toBeNull();
  });

  it('invokes onPairingRequired on 401 outcomes', async () => {
    const onPairingRequired = vi.fn();
    const daemon = makeDaemon({
      startRun: vi.fn(async () => ({ kind: 'pairing-required' as const })),
    });
    const hook = mountHook({ daemon, onPairingRequired });
    await act(async () => {
      await hook().start(['c1']);
    });
    expect(onPairingRequired).toHaveBeenCalledTimes(1);
  });

  it('applies WS run events and cancels the active run', async () => {
    const daemon = makeDaemon();
    const hook = mountHook({ daemon });
    act(() => {
      hook().handleWsEvent({ type: 'run:started', payload: { run: RUN } });
      hook().handleWsEvent({
        type: 'run:log',
        payload: {
          runId: 'run-1',
          entry: { seq: 0, stream: 'stdout', text: 'editing', timestamp: RUN.startedAt },
        },
      });
    });
    expect(hook().state.logs).toHaveLength(1);

    await act(async () => {
      await hook().cancel();
    });
    expect(daemon.cancelRun).toHaveBeenCalledWith('run-1');
    expect(hook().state.run?.status).toBe('cancelled');
  });

  it('recovers a running run via GET /runs/:runId on reconnect', async () => {
    const daemon = makeDaemon({
      getRun: vi.fn(async () => ({
        kind: 'ok' as const,
        response: {
          run: { ...RUN, status: 'completed' as const, exitCode: 0 },
          logs: [{ seq: 0, stream: 'stdout' as const, text: 'done', timestamp: RUN.startedAt }],
        },
      })),
    });
    const hook = mountHook({ daemon });
    act(() => {
      hook().handleWsEvent({ type: 'run:started', payload: { run: RUN } });
    });
    await act(async () => {
      hook().handleReconnect();
    });
    expect(daemon.getRun).toHaveBeenCalledWith('run-1');
    expect(hook().state.run?.status).toBe('completed');
    expect(hook().state.logs).toHaveLength(1);
  });

  it('marks the run failed when GET /runs/:runId returns run-not-found on reconnect', async () => {
    const daemon = makeDaemon({
      getRun: vi.fn(async () => ({
        kind: 'run-error' as const,
        error: { error: 'run-not-found' as const, message: 'run not found' },
      })),
    });
    const hook = mountHook({ daemon });
    act(() => {
      hook().handleWsEvent({ type: 'run:started', payload: { run: RUN } });
    });
    await act(async () => {
      hook().handleReconnect();
    });
    expect(hook().state.run?.status).toBe('failed');
    expect(hook().state.run?.errorMessage).toBe('데몬 재시작으로 실행 정보를 찾을 수 없습니다.');
  });

  it('keeps the run running when reconnect GET fails on the network', async () => {
    const daemon = makeDaemon({ getRun: vi.fn(async () => ({ kind: 'network' as const })) });
    const hook = mountHook({ daemon });
    act(() => {
      hook().handleWsEvent({ type: 'run:started', payload: { run: RUN } });
    });
    await act(async () => {
      hook().handleReconnect();
    });
    expect(hook().state.run?.status).toBe('running');
  });

  it('marks the run failed when cancel returns run-not-found', async () => {
    const daemon = makeDaemon({
      cancelRun: vi.fn(async () => ({
        kind: 'run-error' as const,
        error: { error: 'run-not-found' as const, message: 'run not found' },
      })),
    });
    const hook = mountHook({ daemon });
    act(() => {
      hook().handleWsEvent({ type: 'run:started', payload: { run: RUN } });
    });
    await act(async () => {
      await hook().cancel();
    });
    expect(hook().state.run?.status).toBe('failed');
    expect(hook().state.run?.errorMessage).toBe('데몬 재시작으로 실행 정보를 찾을 수 없습니다.');
  });

  it('reports daemon shutdown when start is rejected with run-not-active', async () => {
    const daemon = makeDaemon({
      startRun: vi.fn(async () => ({
        kind: 'run-error' as const,
        error: { error: 'run-not-active' as const, message: 'runner is shutting down' },
      })),
    });
    const hook = mountHook({ daemon });
    let result: string | undefined;
    await act(async () => {
      result = await hook().start(['c1']);
    });
    expect(result).toBe('failed');
    expect(hook().state.error).toBe('데몬이 종료 중입니다. 잠시 후 다시 시도하세요.');
  });

  it('switches to MCP queue mode without calling the daemon', async () => {
    const daemon = makeDaemon();
    const hook = mountHook({ daemon });
    await act(async () => {
      hook().handleReconnect();
    });
    await act(async () => {
      await hook().setMode('mcp-queue');
    });
    expect(hook().canRunHeadless).toBe(false);
    expect(daemon.updateAgentConfig).not.toHaveBeenCalled();

    await act(async () => {
      await hook().setMode('claude');
    });
    expect(daemon.updateAgentConfig).toHaveBeenCalledWith('claude');
    expect(hook().canRunHeadless).toBe(true);
  });
});
