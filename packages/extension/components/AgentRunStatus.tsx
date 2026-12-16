import type { RunStatus } from '@csspicker/shared';
import {
  MCP_QUEUE_MODE,
  isRunActive,
  modeOf,
  type AgentRunMode,
  type AgentRunState,
} from '../lib/agent-run/agent-run-state';
import { Badge, Banner, Button, Panel, Select, type BadgeTone } from './ui';

// INT-20261215-140846 FR-08 — Headless 코딩 에이전트 실행 상태 배지·로그 스트림·취소 UI.
// 로그는 <pre> 텍스트 노드로만 렌더링한다(innerHTML 금지).

export type AgentRunStatusProps = {
  readonly state: AgentRunState;
  readonly onSelectMode: (mode: AgentRunMode) => void;
  readonly onCancel: () => void;
  readonly onRefresh: () => void;
};

type BadgeView = { readonly label: string; readonly tone: BadgeTone };

const RUN_BADGES: Readonly<Record<RunStatus, BadgeView>> = {
  running: { label: '실행 중', tone: 'info' },
  completed: { label: '적용 완료', tone: 'success' },
  failed: { label: '실패', tone: 'danger' },
  cancelled: { label: '취소됨', tone: 'muted' },
};

const IDLE_BADGE: BadgeView = { label: '대기', tone: 'neutral' };

const isAgentRunMode = (value: string, state: AgentRunState): value is AgentRunMode =>
  value === MCP_QUEUE_MODE || value === 'auto' || state.agents.some((agent) => agent.id === value);

export function AgentRunStatus({ state, onSelectMode, onCancel, onRefresh }: AgentRunStatusProps) {
  const available = state.agents.filter((agent) => agent.available);
  const running = isRunActive(state);
  const badge = state.run === null ? IDLE_BADGE : RUN_BADGES[state.run.status];
  const activeAgent = state.agents.find((agent) => agent.id === state.activeAgentId);

  return (
    <Panel as="section" className="space-y-2 text-xs" aria-label="코딩 에이전트 실행">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="font-medium text-slate-700">코딩 에이전트</span>
          <Badge tone={badge.tone} size="sm" data-run-status={state.run?.status ?? 'idle'}>
            {badge.label}
          </Badge>
        </div>
        <div className="flex items-center gap-1">
          <Select
            size="xs"
            aria-label="실행 방식"
            value={modeOf(state)}
            disabled={running}
            onChange={(event) => {
              const value = event.target.value;
              if (isAgentRunMode(value, state)) {
                onSelectMode(value);
              }
            }}
          >
            <option value="auto">자동 선택</option>
            {state.agents.map((agent) => (
              <option key={agent.id} value={agent.id} disabled={!agent.available}>
                {agent.displayName}
                {agent.available ? '' : ' (미설치)'}
              </option>
            ))}
            <option value={MCP_QUEUE_MODE}>MCP 큐 모드</option>
          </Select>
          <Button variant="secondary" size="xs" disabled={running} onClick={onRefresh}>
            다시 탐지
          </Button>
          {running ? (
            <Button variant="danger" size="xs" onClick={onCancel}>
              취소
            </Button>
          ) : null}
        </div>
      </header>

      {state.loaded && available.length === 0 && !state.mcpQueueMode ? (
        <Banner as="p" tone="warning" bordered={false} data-no-agent="">
          설치된 코딩 에이전트 CLI(claude·codex·opencode·gemini)를 찾지 못했습니다. CLI를 설치한 뒤
          [다시 탐지]를 누르거나, MCP 큐 모드로 기존 에이전트 세션에서 반영하세요.
        </Banner>
      ) : null}

      {!state.mcpQueueMode && activeAgent !== undefined ? (
        <p className="text-[11px] text-slate-500">
          [적용] 시 {activeAgent.displayName}
          {activeAgent.version === null ? '' : ` ${activeAgent.version}`}로 즉시 코드에 반영합니다.
        </p>
      ) : null}

      {state.run !== null && state.run.errorMessage !== null ? (
        <p className="text-[11px] text-rose-700" data-run-error="">
          {state.run.errorMessage}
        </p>
      ) : null}

      {state.error === null ? null : (
        <p className="text-[11px] text-rose-700" role="alert">
          {state.error}
        </p>
      )}

      {state.run === null ? null : (
        <details className="text-[11px]" open={running}>
          <summary className="cursor-pointer text-slate-600">
            실행 로그 ({state.logs.length}){state.truncated ? ' · 일부 생략됨' : ''}
          </summary>
          <pre
            className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-slate-900 p-2 text-[10px] text-slate-100"
            data-run-log=""
          >
            {state.logs.map((entry) => entry.text).join('')}
          </pre>
        </details>
      )}
    </Panel>
  );
}
