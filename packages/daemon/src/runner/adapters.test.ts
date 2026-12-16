import { describe, expect, it } from 'vitest';
import {
  AGENT_ADAPTERS,
  AGENT_PRIORITY,
  ARGV_PROMPT_MAX_CHARS,
  GEMINI_STDIN_PROMPT,
  isPromptTooLong,
} from './adapters.js';

const HOSTILE = 'note; rm -rf ~ && $(id) `whoami` | cat /etc/passwd > /tmp/x';

describe('AGENT_ADAPTERS', () => {
  it('uses fixed argument arrays per adapter', () => {
    expect(AGENT_ADAPTERS.claude.buildArgs('p')).toEqual([
      '-p',
      '--permission-mode',
      'acceptEdits',
      '--output-format',
      'text',
    ]);
    expect(AGENT_ADAPTERS.codex.buildArgs('p')).toEqual(['exec', '--full-auto', '-']);
    expect(AGENT_ADAPTERS.opencode.buildArgs('p')).toEqual(['run', 'p']);
    expect(AGENT_ADAPTERS.gemini.buildArgs('p')).toEqual([
      '--approval-mode',
      'auto_edit',
      '-p',
      GEMINI_STDIN_PROMPT,
    ]);
  });

  it('keeps shell metacharacters as a single argv element for argv transport', () => {
    const args = AGENT_ADAPTERS.opencode.buildArgs(HOSTILE);
    expect(args).toHaveLength(2);
    expect(args[1]).toBe(HOSTILE);
  });

  it('never places the prompt in argv for stdin transport adapters', () => {
    for (const id of ['claude', 'codex', 'gemini'] as const) {
      const adapter = AGENT_ADAPTERS[id];
      expect(adapter.transport).toBe('stdin');
      expect(adapter.buildArgs(HOSTILE)).not.toContain(HOSTILE);
    }
  });

  it('flags only argv prompts over the limit', () => {
    const long = 'x'.repeat(ARGV_PROMPT_MAX_CHARS + 1);
    expect(isPromptTooLong(AGENT_ADAPTERS.opencode, long)).toBe(true);
    expect(isPromptTooLong(AGENT_ADAPTERS.opencode, 'short')).toBe(false);
    expect(isPromptTooLong(AGENT_ADAPTERS.claude, long)).toBe(false);
  });

  it('prioritises claude → codex → opencode → gemini', () => {
    expect(AGENT_PRIORITY).toEqual(['claude', 'codex', 'opencode', 'gemini']);
  });
});
