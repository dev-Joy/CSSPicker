import { describe, expect, it } from 'vitest';
import {
  AgentConfigFileSchema,
  DetectedAgentSchema,
  GetAgentsQuerySchema,
  GetAgentsResponseSchema,
  PostRunRequestSchema,
  RunErrorSchema,
  RunLogEntrySchema,
  RunSummarySchema,
} from './runner.js';
import { WsServerEventSchema } from './ws-events.js';

const NOW = '2026-12-16T00:00:00.000Z';

const run = {
  runId: 'run-1',
  agentId: 'claude',
  status: 'running',
  projectRoot: '/work/app',
  changeIds: ['c1'],
  startedAt: NOW,
  finishedAt: null,
  exitCode: null,
  errorMessage: null,
} as const;

describe('runner schemas', () => {
  it('parses a detected agent and the GET /agents response', () => {
    const agent = {
      id: 'gemini',
      displayName: 'Gemini CLI',
      available: false,
      version: null,
      binaryPath: null,
      reason: 'not-found',
    };
    expect(DetectedAgentSchema.parse(agent)).toEqual(agent);
    expect(
      GetAgentsResponseSchema.safeParse({
        agents: [agent],
        preference: 'auto',
        activeAgentId: null,
      }).success,
    ).toBe(true);
    expect(DetectedAgentSchema.safeParse({ ...agent, id: 'aider' }).success).toBe(false);
  });

  it('accepts only 1/true for refresh query', () => {
    expect(GetAgentsQuerySchema.safeParse({ refresh: '1' }).success).toBe(true);
    expect(GetAgentsQuerySchema.safeParse({}).success).toBe(true);
    expect(GetAgentsQuerySchema.safeParse({ refresh: 'yes' }).success).toBe(false);
  });

  it('validates run summary datetime and non-empty changeIds', () => {
    expect(RunSummarySchema.safeParse(run).success).toBe(true);
    expect(RunSummarySchema.safeParse({ ...run, changeIds: [] }).success).toBe(false);
    expect(RunSummarySchema.safeParse({ ...run, startedAt: 'now' }).success).toBe(false);
  });

  it('keeps truncated optional on log entries', () => {
    const entry = { seq: 0, stream: 'stdout', text: 'hi', timestamp: NOW };
    expect(RunLogEntrySchema.safeParse(entry).success).toBe(true);
    expect(RunLogEntrySchema.safeParse({ ...entry, truncated: true }).success).toBe(true);
    expect(RunLogEntrySchema.safeParse({ ...entry, seq: -1 }).success).toBe(false);
  });

  it('rejects injected keys and out-of-range changeIds on POST /runs', () => {
    expect(PostRunRequestSchema.safeParse({ changeIds: ['a'] }).success).toBe(true);
    expect(
      PostRunRequestSchema.safeParse({ changeIds: ['a'], binary: '/bin/sh', args: ['-c'] }).success,
    ).toBe(false);
    expect(PostRunRequestSchema.safeParse({ changeIds: [] }).success).toBe(false);
    const tooMany = Array.from({ length: 101 }, (_, index) => `c${index}`);
    expect(PostRunRequestSchema.safeParse({ changeIds: tooMany }).success).toBe(false);
    expect(PostRunRequestSchema.safeParse({ changeIds: ['a'], agentId: 'sh' }).success).toBe(false);
  });

  it('parses agent config file and run errors', () => {
    expect(AgentConfigFileSchema.safeParse({ preference: 'codex', updatedAt: NOW }).success).toBe(
      true,
    );
    expect(AgentConfigFileSchema.safeParse({ preference: 'x', updatedAt: NOW }).success).toBe(
      false,
    );
    expect(
      RunErrorSchema.safeParse({ error: 'run-already-active', message: 'busy', activeRunId: 'r' })
        .success,
    ).toBe(true);
    expect(RunErrorSchema.safeParse({ error: 'other', message: 'x' }).success).toBe(false);
  });
});

describe('WsServerEventSchema run events', () => {
  it('accepts run:* events alongside existing change:* events', () => {
    const events = [
      { type: 'run:started', payload: { run } },
      {
        type: 'run:log',
        payload: { runId: 'run-1', entry: { seq: 1, stream: 'stderr', text: 'x', timestamp: NOW } },
      },
      { type: 'run:completed', payload: { run: { ...run, status: 'completed' } } },
      { type: 'run:failed', payload: { run: { ...run, status: 'failed' } } },
      { type: 'run:cancelled', payload: { run: { ...run, status: 'cancelled' } } },
      { type: 'change:claimed', payload: { ids: ['c1'] } },
      { type: 'change:released', payload: { ids: ['c1'] } },
    ];
    for (const event of events) {
      expect(WsServerEventSchema.safeParse(event).success).toBe(true);
    }
    expect(WsServerEventSchema.safeParse({ type: 'run:started', run }).success).toBe(false);
  });
});
