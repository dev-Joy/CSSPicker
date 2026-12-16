import type { AgentAdapterId } from '@csspicker/shared';

// INT-20261215-140846 FR-01·FR-03 · spec §6.4 — Headless CLI 4종 어댑터.
// 벤더 플래그는 이 파일에만 격리한다(A-03). 인자 배열은 리터럴 + (argv 방식일 때만) 프롬프트 1개 원소이며
// spawn 은 항상 shell: false 로 호출되므로 프롬프트 안의 셸 메타문자는 해석되지 않는다.

export type PromptTransport = 'stdin' | 'argv';

export type AgentAdapter = {
  readonly id: AgentAdapterId;
  readonly displayName: string;
  readonly binaryName: string;
  readonly versionArgs: readonly string[];
  readonly transport: PromptTransport;
  buildArgs(prompt: string): readonly string[];
};

/** argv 전달 어댑터의 프롬프트 최대 길이(Windows 명령행 8191자 제한·인자 파싱 여유). */
export const ARGV_PROMPT_MAX_CHARS = 30_000;

export const GEMINI_STDIN_PROMPT = 'Apply the CSS change request provided on stdin.';

export const AGENT_ADAPTERS: Readonly<Record<AgentAdapterId, AgentAdapter>> = Object.freeze({
  claude: {
    id: 'claude',
    displayName: 'Claude Code',
    binaryName: 'claude',
    versionArgs: ['--version'],
    transport: 'stdin',
    buildArgs: () => ['-p', '--permission-mode', 'acceptEdits', '--output-format', 'text'],
  },
  codex: {
    id: 'codex',
    displayName: 'Codex CLI',
    binaryName: 'codex',
    versionArgs: ['--version'],
    transport: 'stdin',
    buildArgs: () => ['exec', '--full-auto', '-'],
  },
  opencode: {
    id: 'opencode',
    displayName: 'OpenCode',
    binaryName: 'opencode',
    versionArgs: ['--version'],
    transport: 'argv',
    buildArgs: (prompt) => ['run', prompt],
  },
  gemini: {
    id: 'gemini',
    displayName: 'Gemini CLI',
    binaryName: 'gemini',
    versionArgs: ['--version'],
    transport: 'stdin',
    // D-7: --yolo(셸 도구까지 자동 승인) 대신 편집 도구만 자동 승인. -p 는 stdin 내용 뒤에 덧붙는다.
    buildArgs: () => ['--approval-mode', 'auto_edit', '-p', GEMINI_STDIN_PROMPT],
  },
});

/** FR-02 auto 선택 우선순위. */
export const AGENT_PRIORITY: readonly AgentAdapterId[] = ['claude', 'codex', 'opencode', 'gemini'];

/** argv 방식인데 프롬프트가 상한을 넘으면 true. */
export const isPromptTooLong = (adapter: AgentAdapter, prompt: string): boolean =>
  adapter.transport === 'argv' && prompt.length > ARGV_PROMPT_MAX_CHARS;
