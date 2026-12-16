import type { RunLogEntry, RunSummary, WsServerEvent } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import {
  AGENT_RUN_LOG_LIMIT,
  INITIAL_AGENT_RUN_STATE,
  MCP_QUEUE_MODE,
  actionOfWsEvent,
  canRunHeadless,
  isRunActive,
  modeOf,
  reduceAgentRun,
  type AgentRunState,
} from './agent-run-state';

const run = (overrides: Partial<RunSummary> = {}): RunSummary => ({
  runId: 'run-1',
  agentId: 'claude',
  status: 'running',
  projectRoot: '/work/app',
  changeIds: ['c1'],
  startedAt: '2026-12-16T00:00:00.000Z',
  finishedAt: null,
  exitCode: null,
  errorMessage: null,
  ...overrides,
});

const log = (seq: number, overrides: Partial<RunLogEntry> = {}): RunLogEntry => ({
  seq,
  stream: 'stdout',
  text: `line ${seq}\n`,
  timestamp: '2026-12-16T00:00:01.000Z',
  ...overrides,
});

const loaded: AgentRunState = reduceAgentRun(INITIAL_AGENT_RUN_STATE, {
  type: 'agents/loaded',
  agents: [
    {
      id: 'claude',
      displayName: 'Claude Code',
      available: true,
      version: '2.0.0',
      binaryPath: '~/bin/claude',
      reason: null,
    },
  ],
  preference: 'auto',
  activeAgentId: 'claude',
});

const apply = (state: AgentRunState, event: WsServerEvent): AgentRunState => {
  const action = actionOfWsEvent(event);
  return action === null ? state : reduceAgentRun(state, action);
};

describe('agent run state', () => {
  it('enables headless only after agents load with an active agent and not in MCP queue mode', () => {
    expect(canRunHeadless(INITIAL_AGENT_RUN_STATE)).toBe(false);
    expect(canRunHeadless(loaded)).toBe(true);
    const mcp = reduceAgentRun(loaded, { type: 'mode/mcpQueue', enabled: true });
    expect(canRunHeadless(mcp)).toBe(false);
    expect(modeOf(mcp)).toBe(MCP_QUEUE_MODE);
    const none = reduceAgentRun(loaded, {
      type: 'config/updated',
      preference: 'codex',
      activeAgentId: null,
    });
    expect(canRunHeadless(none)).toBe(false);
    expect(modeOf(none)).toBe('codex');
  });

  it('follows run:* events through started → log → completed', () => {
    let state = apply(loaded, { type: 'run:started', payload: { run: run() } });
    expect(isRunActive(state)).toBe(true);
    state = apply(state, { type: 'run:log', payload: { runId: 'run-1', entry: log(0) } });
    state = apply(state, { type: 'run:log', payload: { runId: 'run-1', entry: log(0) } });
    expect(state.logs).toHaveLength(1);
    state = apply(state, {
      type: 'run:completed',
      payload: { run: run({ status: 'completed', exitCode: 0 }) },
    });
    expect(state.run?.status).toBe('completed');
    expect(isRunActive(state)).toBe(false);
  });

  it('keeps logs when the HTTP start response arrives after WS run:started', () => {
    let state = apply(loaded, { type: 'run:started', payload: { run: run() } });
    state = apply(state, { type: 'run:log', payload: { runId: 'run-1', entry: log(0) } });
    state = reduceAgentRun(state, { type: 'run/started', run: run() });
    expect(state.logs).toHaveLength(1);
  });

  it('keeps cancelled when a stale running cancel response arrives after run:cancelled', () => {
    const cancelled = run({
      status: 'cancelled',
      finishedAt: '2026-12-16T00:00:05.000Z',
      exitCode: null,
      errorMessage: 'cancelled by user',
    });
    let state = apply(loaded, { type: 'run:started', payload: { run: run() } });
    state = apply(state, { type: 'run:cancelled', payload: { run: cancelled } });
    state = reduceAgentRun(state, { type: 'run/updated', run: run() });
    expect(state.run).toEqual(cancelled);
    expect(isRunActive(state)).toBe(false);
  });

  it('keeps failed when run:failed arrives before the HTTP start response', () => {
    const failed = run({
      status: 'failed',
      finishedAt: '2026-12-16T00:00:02.000Z',
      exitCode: 1,
      errorMessage: 'exit code 1',
    });
    let state = apply(loaded, { type: 'run:failed', payload: { run: failed } });
    state = reduceAgentRun(state, { type: 'run/started', run: run() });
    expect(state.run).toEqual(failed);
    expect(isRunActive(state)).toBe(false);
  });

  it('ignores events of a different run id', () => {
    const state = reduceAgentRun(loaded, { type: 'run/started', run: run() });
    const otherLog = apply(state, {
      type: 'run:log',
      payload: { runId: 'run-2', entry: log(5) },
    });
    expect(otherLog.logs).toHaveLength(0);
    const otherDone = apply(state, {
      type: 'run:failed',
      payload: { run: run({ runId: 'run-2', status: 'failed' }) },
    });
    expect(otherDone.run?.status).toBe('running');
  });

  it('caps client logs and tracks truncation', () => {
    let state = reduceAgentRun(loaded, { type: 'run/started', run: run() });
    for (let seq = 0; seq < AGENT_RUN_LOG_LIMIT + 10; seq += 1) {
      state = reduceAgentRun(state, { type: 'run/log', runId: 'run-1', entry: log(seq) });
    }
    expect(state.logs).toHaveLength(AGENT_RUN_LOG_LIMIT);
    expect(state.logs[0]?.seq).toBe(10);
    expect(state.truncated).toBe(false);
    state = reduceAgentRun(state, {
      type: 'run/log',
      runId: 'run-1',
      entry: log(9_999, { text: '[log truncated]', truncated: true }),
    });
    expect(state.truncated).toBe(true);
  });

  it('replaces run and logs on resync', () => {
    const state = reduceAgentRun(loaded, {
      type: 'run/synced',
      run: run({ status: 'failed', errorMessage: 'Execution timed out' }),
      logs: [log(0), log(1, { truncated: true })],
    });
    expect(state.logs).toHaveLength(2);
    expect(state.truncated).toBe(true);
    expect(state.run?.errorMessage).toBe('Execution timed out');
  });

  it('keeps completed when a stale running resync arrives after run:completed', () => {
    let state = apply(loaded, { type: 'run:started', payload: { run: run() } });
    state = apply(state, {
      type: 'run:completed',
      payload: {
        run: run({ status: 'completed', exitCode: 0, finishedAt: '2026-12-16T00:01:00.000Z' }),
      },
    });
    state = reduceAgentRun(state, { type: 'run/synced', run: run(), logs: [log(0)] });
    expect(state.run?.status).toBe('completed');
    expect(state.run?.exitCode).toBe(0);
    expect(state.run?.finishedAt).toBe('2026-12-16T00:01:00.000Z');
  });

  it('ignores a resync of a different run id', () => {
    const state = apply(loaded, { type: 'run:started', payload: { run: run() } });
    const next = reduceAgentRun(state, {
      type: 'run/synced',
      run: run({ runId: 'run-2', status: 'completed' }),
      logs: [log(0)],
    });
    expect(next).toBe(state);
  });

  it('marks the running run failed when the daemon lost it', () => {
    const state = apply(loaded, { type: 'run:started', payload: { run: run() } });
    expect(reduceAgentRun(state, { type: 'run/lost', runId: 'run-2', message: 'lost' })).toBe(
      state,
    );
    const next = reduceAgentRun(state, { type: 'run/lost', runId: 'run-1', message: 'lost' });
    expect(next.run?.status).toBe('failed');
    expect(next.run?.errorMessage).toBe('lost');
  });

  it('ignores non-run WS events', () => {
    expect(
      actionOfWsEvent({ type: 'change:released', payload: { ids: ['c1'] } } as WsServerEvent),
    ).toBeNull();
  });
});
