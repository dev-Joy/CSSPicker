import { describe, expect, it } from 'vitest';
import {
  buildNewJsonConfig,
  buildNewTomlConfig,
  hasJsonPath,
  hasTomlMcpServer,
  removeJsonPath,
  removeTomlMcpServer,
  upsertJsonPath,
  upsertTomlMcpServer,
  type JsonValue,
} from './mcp-config.js';

const flatValue: JsonValue = {
  type: 'local',
  command: ['node', '/repo/packages/cli/dist/bin.js', 'mcp'],
};

describe('JSON/JSONC editing', () => {
  it('updates an existing flat OpenCode mcp.csspicker entry while preserving comments and other keys', () => {
    const source = `{
  // top comment
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "other": {
      "type": "local",
      "command": ["node", "other.js"]
    },
    "csspicker": {
      "type": "local",
      "command": ["node", "/old/path.js"]
    }
  },
  "theme": "dark"
}
`;
    const result = upsertJsonPath(source, ['mcp', 'csspicker'], flatValue);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source).toContain('// top comment');
    expect(result.source).toContain('"theme": "dark"');
    expect(result.source).toContain('"other"');
    expect(result.source).toContain('/repo/packages/cli/dist/bin.js');
    expect(result.source).not.toContain('/old/path.js');

    const again = upsertJsonPath(result.source, ['mcp', 'csspicker'], flatValue);
    expect(again).toEqual({ ok: true, changed: false, source: result.source });
  });

  it('updates V2 mcp.servers.csspicker in place without disturbing siblings', () => {
    const source = `{
  "mcp": {
    "servers": {
      "csspicker": {
        "type": "local",
        "command": ["npx", "csspicker", "mcp"]
      },
      "other": { "type": "local", "command": ["npx", "other"] }
    }
  }
}
`;
    const nextValue: JsonValue = {
      type: 'local',
      command: ['npx', 'csspicker', 'mcp', '--flag'],
    };
    const result = upsertJsonPath(source, ['mcp', 'servers', 'csspicker'], nextValue);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source).toContain('--flag');
    expect(result.source).toContain('"other"');
    expect(hasJsonPath(result.source, ['mcp', 'servers', 'csspicker'])).toBe(true);
    expect(hasJsonPath(result.source, ['mcp', 'servers', 'other'])).toBe(true);
  });

  it('inserts a new nested entry into an existing object with an inline comment and trailing comma style', () => {
    const source = `{
  "mcp": {
    "servers": {
      "other": { "type": "local", "command": ["npx", "other"] } // keep inline comment
    }
  }
}
`;
    const value: JsonValue = { command: 'npx', args: ['csspicker', 'mcp'] };
    const result = upsertJsonPath(source, ['mcp', 'servers', 'csspicker'], value);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source).toContain('// keep inline comment');
    expect(hasJsonPath(result.source, ['mcp', 'servers', 'csspicker'])).toBe(true);
    expect(hasJsonPath(result.source, ['mcp', 'servers', 'other'])).toBe(true);
    expect(upsertJsonPath(result.source, ['mcp', 'servers', 'csspicker'], value)).toEqual({
      ok: true,
      changed: false,
      source: result.source,
    });
  });

  it('creates missing parent keys on the root object and keeps existing keys', () => {
    const source = '{\n  "$schema": "https://opencode.ai/config.json"\n}\n';
    const result = upsertJsonPath(source, ['mcp', 'csspicker'], flatValue);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source).toContain('"$schema"');
    expect(hasJsonPath(result.source, ['mcp', 'csspicker'])).toBe(true);
    expect(hasJsonPath(result.source, ['mcp'])).toBe(true);
  });

  it('treats empty or whitespace source as an empty object and outputs LF with a final newline', () => {
    for (const source of ['', '  \n\t\n']) {
      const result = upsertJsonPath(source, ['mcpServers', 'csspicker'], {
        command: 'npx',
        args: ['csspicker', 'mcp'],
      });
      expect(result.ok, JSON.stringify(source)).toBe(true);
      if (!result.ok) {
        continue;
      }
      expect(result.changed).toBe(true);
      expect(result.source).toContain('\n');
      expect(result.source).not.toContain('\r');
      expect(result.source.endsWith('\n')).toBe(true);
      expect(JSON.parse(result.source)).toEqual({
        mcpServers: { csspicker: { command: 'npx', args: ['csspicker', 'mcp'] } },
      });
    }
  });

  it('does not mistake // or /* inside string values for comments', () => {
    const source = `{
  "url": "http://example.com/*not-comment*/",
  "mcp": {
    "csspicker": {
      "type": "local",
      "command": ["npx", "csspicker", "mcp"]
    }
  }
}
`;
    const same = upsertJsonPath(source, ['mcp', 'csspicker'], {
      type: 'local',
      command: ['npx', 'csspicker', 'mcp'],
    });
    expect(same).toEqual({ ok: true, changed: false, source });
    const updated = upsertJsonPath(source, ['mcp', 'csspicker'], {
      type: 'local',
      command: ['npx', 'csspicker', 'mcp', '--x'],
    });
    expect(updated.ok).toBe(true);
    if (updated.ok && updated.changed) {
      expect(updated.source).toContain('"http://example.com/*not-comment*/"');
      expect(updated.source).toContain('"--x"');
    }
  });

  it('preserves CRLF and trailing newline absence when updating', () => {
    const source =
      '{\r\n  "mcp": {\r\n    "csspicker": {\r\n      "type": "local",\r\n      "command": ["node", "old.js"]\r\n    }\r\n  }\r\n}';
    const result = upsertJsonPath(source, ['mcp', 'csspicker'], flatValue);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source).toContain('\r\n');
    expect(result.source.replace(/\r\n/g, '')).not.toContain('\n');
    expect(result.source.endsWith('}')).toBe(true);
    expect(result.source).not.toContain('old.js');
  });

  it('returns parse errors without producing edits for invalid JSON', () => {
    const broken = '{ "mcp": { "csspicker": ';
    expect(hasJsonPath(broken, ['mcp', 'csspicker'])).toBe('parse-error');
    expect(upsertJsonPath(broken, ['mcp'], flatValue).ok).toBe(false);
    expect(removeJsonPath(broken, ['mcp']).ok).toBe(false);
    expect(upsertJsonPath('{ "a": [1,,2] }', ['a'], [])).toEqual({
      ok: false,
      error: expect.any(String),
    });
    expect(upsertJsonPath('/* unterminated', ['a'], 1).ok).toBe(false);
  });

  it('rejects editing through a non-object intermediate property', () => {
    const source = '{\n  "mcp": "not-an-object"\n}\n';
    expect(upsertJsonPath(source, ['mcp', 'csspicker'], flatValue).ok).toBe(false);
  });

  it('removes only the target JSON path and keeps other entries and comments', () => {
    const source = `{
  // keep me
  "mcpServers": {
    "other": { "command": "npx", "args": ["other"] },
    "csspicker": {
      "command": "npx",
      "args": ["csspicker", "mcp"]
    }
  }
}
`;
    const removed = removeJsonPath(source, ['mcpServers', 'csspicker']);
    expect(removed.ok).toBe(true);
    if (!removed.ok) {
      return;
    }
    expect(removed.changed).toBe(true);
    expect(removed.source).toContain('// keep me');
    expect(removed.source).toContain('"other"');
    expect(hasJsonPath(removed.source, ['mcpServers', 'csspicker'])).toBe(false);
    expect(hasJsonPath(removed.source, ['mcpServers', 'other'])).toBe(true);
    const again = removeJsonPath(removed.source, ['mcpServers', 'csspicker']);
    expect(again).toEqual({ ok: true, changed: false, source: removed.source });
  });

  it('removes a trailing last property and its preceding comma so JSON stays strict', () => {
    const source =
      '{\n  "mcpServers": {\n    "other": {"command":"x"},\n    "csspicker": {"command":"npx","args":["csspicker","mcp"]}\n  }\n}\n';
    const removed = removeJsonPath(source, ['mcpServers', 'csspicker']);
    expect(removed.ok).toBe(true);
    if (!removed.ok) {
      return;
    }
    expect(removed.changed).toBe(true);
    expect(JSON.parse(removed.source)).toEqual({ mcpServers: { other: { command: 'x' } } });
  });

  it('builds new JSON configs with optional schema and a final newline', () => {
    const opencode = buildNewJsonConfig(
      'mcp',
      { type: 'local', command: ['npx', 'csspicker', 'mcp'] },
      'https://opencode.ai/config.json',
    );
    expect(opencode.endsWith('\n')).toBe(true);
    expect(JSON.parse(opencode)).toEqual({
      $schema: 'https://opencode.ai/config.json',
      mcp: { csspicker: { type: 'local', command: ['npx', 'csspicker', 'mcp'] } },
    });
    const claude = buildNewJsonConfig('mcpServers', {
      command: 'npx',
      args: ['csspicker', 'mcp'],
    });
    expect(JSON.parse(claude)).toEqual({
      mcpServers: { csspicker: { command: 'npx', args: ['csspicker', 'mcp'] } },
    });
  });
});

describe('TOML editing', () => {
  const server = { command: 'npx', args: ['csspicker', 'mcp'] };

  it('builds a new TOML config', () => {
    expect(buildNewTomlConfig('csspicker', server)).toBe(
      '[mcp_servers.csspicker]\ncommand = "npx"\nargs = ["csspicker", "mcp"]\n',
    );
  });

  it('appends a new table while preserving top-level keys, comments, other tables, and CRLF', () => {
    const source =
      'model = "gpt-5" # main\r\n\r\n[mcp_servers.other]\r\ncommand = "other"\r\nargs = ["other"]\r\n';
    const result = upsertTomlMcpServer(source, 'csspicker', server);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source).toContain('model = "gpt-5" # main');
    expect(result.source).toContain('[mcp_servers.other]');
    expect(result.source).toContain('[mcp_servers.csspicker]');
    expect(result.source).toContain('command = "npx"');
    expect(result.source).toContain('args = ["csspicker", "mcp"]');
    expect(result.source).toContain('\r\n');
    expect(result.source.replace(/\r\n/g, '')).not.toContain('\n');
    expect(hasTomlMcpServer(result.source, 'csspicker')).toBe(true);

    const again = upsertTomlMcpServer(result.source, 'csspicker', server);
    expect(again).toEqual({ ok: true, changed: false, source: result.source });
  });

  it('updates existing command/args values in place, preserving inline comments and other tables', () => {
    const source = `# top
[mcp_servers.csspicker]
command = "old" # keep me
args = ["old"] # args comment

[mcp_servers.other]
command = "other"
`;
    const updated = {
      command: 'node',
      args: ['C:\\repo\\packages\\cli\\dist\\bin.js', 'mcp'],
    };
    const result = upsertTomlMcpServer(source, 'csspicker', updated);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source).toContain('# top');
    expect(result.source).toContain('command = "node" # keep me');
    expect(result.source).toContain(
      'args = ["C:\\\\repo\\\\packages\\\\cli\\\\dist\\\\bin.js", "mcp"] # args comment',
    );
    expect(result.source).toContain('[mcp_servers.other]\ncommand = "other"');
    expect(upsertTomlMcpServer(result.source, 'csspicker', updated)).toEqual({
      ok: true,
      changed: false,
      source: result.source,
    });
  });

  it('escapes quotes and control characters in TOML basic strings', () => {
    const result = upsertTomlMcpServer('', 'csspicker', {
      command: 'node "x"',
      args: ['line\nbreak'],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source).toContain('command = "node \\"x\\""');
      expect(result.source).toContain('args = ["line\\nbreak"]');
    }
  });

  it('detects semantic equality with literal strings and single-quoted arrays', () => {
    const source = `[mcp_servers.csspicker]
command = 'npx'
args = ['csspicker', 'mcp']
`;
    expect(hasTomlMcpServer(source, 'csspicker')).toBe(true);
    expect(upsertTomlMcpServer(source, 'csspicker', server)).toEqual({
      ok: true,
      changed: false,
      source,
    });
  });

  it('adds missing keys inside an existing table without duplicating present keys', () => {
    const source = `[mcp_servers.csspicker]
command = "npx"

[mcp_servers.other]
command = "other"
`;
    const result = upsertTomlMcpServer(source, 'csspicker', server);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.changed).toBe(true);
    expect(result.source.match(/command\s*=/g)).toHaveLength(2);
    expect(result.source).toContain('args = ["csspicker", "mcp"]');
    expect(result.source.indexOf('args = ["csspicker", "mcp"]')).toBeLessThan(
      result.source.indexOf('[mcp_servers.other]'),
    );
  });

  it('removes only the target TOML table block', () => {
    const source = `# top
model = "x"

[mcp_servers.csspicker]
command = "npx"
args = ["csspicker", "mcp"]

[mcp_servers.other]
command = "other"
`;
    const removed = removeTomlMcpServer(source, 'csspicker');
    expect(removed.ok).toBe(true);
    if (!removed.ok) {
      return;
    }
    expect(removed.changed).toBe(true);
    expect(removed.source).toContain('model = "x"');
    expect(removed.source).toContain('[mcp_servers.other]');
    expect(removed.source).not.toContain('[mcp_servers.csspicker]');
    expect(hasTomlMcpServer(removed.source, 'csspicker')).toBe(false);
    expect(removeTomlMcpServer(removed.source, 'csspicker')).toEqual({
      ok: true,
      changed: false,
      source: removed.source,
    });
  });

  it('reports parse errors for malformed TOML without edits', () => {
    const cases = [
      '[mcp_servers.csspicker]\ncommand = "unterminated\n',
      '[mcp_servers.csspicker]\ncommand = "a"\n[mcp_servers.csspicker]\ncommand = "b"\n',
      '[mcp_servers.csspicker]\ncommand = "a"\ncommand = "b"\n',
      '[mcp_servers.csspicker\ncommand = "a"\n',
      '[mcp_servers.csspicker]]\ncommand = "a"\n',
      '[mcp_servers.csspicker]\ncommand = "a"\nargs = ["x"\n',
    ];
    for (const source of cases) {
      expect(hasTomlMcpServer(source, 'csspicker'), source).toBe('parse-error');
      expect(upsertTomlMcpServer(source, 'csspicker', server).ok, source).toBe(false);
      expect(removeTomlMcpServer(source, 'csspicker').ok, source).toBe(false);
    }
  });

  it('rejects dotted key-values, inline tables, array tables and conflicting mcp_servers structures', () => {
    const dotted = 'mcp_servers.csspicker.command = 1\n';
    expect(hasTomlMcpServer(dotted, 'csspicker')).toBe('parse-error');
    expect(upsertTomlMcpServer(dotted, 'csspicker', server).ok).toBe(false);
    expect(removeTomlMcpServer(dotted, 'csspicker').ok).toBe(false);

    const inline =
      'mcp_servers = { csspicker = { command = "npx", args = ["csspicker", "mcp"] } }\n';
    expect(hasTomlMcpServer(inline, 'csspicker')).toBe('parse-error');
    expect(upsertTomlMcpServer(inline, 'csspicker', server).ok).toBe(false);
    expect(removeTomlMcpServer(inline, 'csspicker').ok).toBe(false);

    const arrayTable = '[[mcp_servers.csspicker]]\ncommand = "npx"\n';
    expect(hasTomlMcpServer(arrayTable, 'csspicker')).toBe('parse-error');
    expect(upsertTomlMcpServer(arrayTable, 'csspicker', server).ok).toBe(false);

    const nestedInline = '[other]\nconfig = { a = 1 }\n';
    expect(hasTomlMcpServer(nestedInline, 'csspicker')).toBe('parse-error');
    expect(upsertTomlMcpServer(nestedInline, 'csspicker', server).ok).toBe(false);

    const bareParent = '[mcp_servers]\ncsspicker = "x"\n';
    expect(hasTomlMcpServer(bareParent, 'csspicker')).toBe('parse-error');
    expect(upsertTomlMcpServer(bareParent, 'csspicker', server).ok).toBe(false);

    const topLevelKey = 'mcp_servers = "x"\n';
    expect(hasTomlMcpServer(topLevelKey, 'csspicker')).toBe('parse-error');
    expect(upsertTomlMcpServer(topLevelKey, 'csspicker', server).ok).toBe(false);
  });

  it('returns false for a valid TOML file without the target table', () => {
    const source = 'model = "x"\n\n[mcp_servers.other]\ncommand = "other"\n';
    expect(hasTomlMcpServer(source, 'csspicker')).toBe(false);
    expect(removeTomlMcpServer(source, 'csspicker')).toEqual({
      ok: true,
      changed: false,
      source,
    });
  });
});
