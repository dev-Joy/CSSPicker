import { act } from 'react';
import type { RunStatus, RunSummary } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { INITIAL_AGENT_RUN_STATE, type AgentRunState } from '../lib/agent-run/agent-run-state';
import { AgentRunStatus } from './AgentRunStatus';

afterEach(() => {
  cleanupDom();
});

const run = (status: RunStatus, overrides: Partial<RunSummary> = {}): RunSummary => ({
  runId: 'run-1',
  agentId: 'claude',
  status,
  projectRoot: '/work/app',
  changeIds: ['c1'],
  startedAt: '2026-12-16T00:00:00.000Z',
  finishedAt: null,
  exitCode: null,
  errorMessage: null,
  ...overrides,
});

const loadedState = (overrides: Partial<AgentRunState> = {}): AgentRunState => ({
  ...INITIAL_AGENT_RUN_STATE,
  loaded: true,
  agents: [
    {
      id: 'claude',
      displayName: 'Claude Code',
      available: true,
      version: '2.0.0',
      binaryPath: '~/bin/claude',
      reason: null,
    },
    {
      id: 'codex',
      displayName: 'Codex',
      available: false,
      version: null,
      binaryPath: null,
      reason: 'not-found',
    },
  ],
  activeAgentId: 'claude',
  ...overrides,
});

const handlers = {
  onSelectMode: () => undefined,
  onCancel: () => undefined,
  onRefresh: () => undefined,
};

describe('AgentRunStatus', () => {
  it.each([
    [null, '대기'],
    ['running', '실행 중'],
    ['completed', '적용 완료'],
    ['failed', '실패'],
    ['cancelled', '취소됨'],
  ] as const)('renders the %s badge as %s', (status, label) => {
    const { container } = render(
      <AgentRunStatus
        {...handlers}
        state={loadedState({ run: status === null ? null : run(status) })}
      />,
    );
    const badge = container.querySelector('[data-run-status]');
    expect(badge?.textContent).toBe(label);
  });

  it('shows a cancel button only while running and streams logs as text', () => {
    const onCancel = vi.fn();
    const { container } = render(
      <AgentRunStatus
        {...handlers}
        onCancel={onCancel}
        state={loadedState({
          run: run('running'),
          logs: [
            {
              seq: 0,
              stream: 'stdout',
              text: '<b>edit</b>\n',
              timestamp: '2026-12-16T00:00:01.000Z',
            },
          ],
        })}
      />,
    );
    const pre = container.querySelector('[data-run-log]') as HTMLElement;
    expect(pre.textContent).toBe('<b>edit</b>\n');
    expect(pre.querySelector('b')).toBeNull();
    const cancel = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === '취소',
    ) as HTMLButtonElement;
    act(() => cancel.click());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows the install guide when no CLI is available', () => {
    const { container } = render(
      <AgentRunStatus
        {...handlers}
        state={loadedState({
          agents: loadedState().agents.map((agent) => ({ ...agent, available: false })),
          activeAgentId: null,
        })}
      />,
    );
    expect(container.querySelector('[data-no-agent]')).not.toBeNull();
    expect(
      Array.from(container.querySelectorAll('button')).some((b) => b.textContent === '취소'),
    ).toBe(false);
  });

  it('forwards mode selection including MCP queue mode and disables unavailable CLIs', () => {
    const onSelectMode = vi.fn();
    const { container } = render(
      <AgentRunStatus {...handlers} onSelectMode={onSelectMode} state={loadedState()} />,
    );
    const select = container.querySelector('select[aria-label="실행 방식"]') as HTMLSelectElement;
    const codex = select.querySelector('option[value="codex"]') as HTMLOptionElement;
    expect(codex.disabled).toBe(true);
    act(() => {
      select.value = 'mcp-queue';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onSelectMode).toHaveBeenCalledWith('mcp-queue');
  });

  it('renders the run error message', () => {
    const { container } = render(
      <AgentRunStatus
        {...handlers}
        state={loadedState({ run: run('failed', { errorMessage: 'Execution timed out' }) })}
      />,
    );
    expect(container.querySelector('[data-run-error]')?.textContent).toBe('Execution timed out');
  });
});
