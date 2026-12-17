import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  formatMcpChangePath,
  formatMcpManualGuidance,
  planMcpAutoSetup,
  planMcpUninstall,
  resolveMcpCommand,
} from './mcp-clients.js';
import { hasJsonPath, hasTomlMcpServer } from './mcp-config.js';

const tempDirs: string[] = [];
const makeTemp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-mcp-clients-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const localBinPath = resolve('/repo/packages/cli/dist/bin.js');
const localExecUrl = pathToFileURL(localBinPath).href;

describe('resolveMcpCommand', () => {
  it('uses node with the absolute bin path for a local checkout bundle', () => {
    expect(resolveMcpCommand({ execUrl: localExecUrl })).toEqual({
      command: 'node',
      args: [localBinPath, 'mcp'],
    });
    expect(resolveMcpCommand({ execUrl: localBinPath })).toEqual({
      command: 'node',
      args: [localBinPath, 'mcp'],
    });
  });

  it('uses npx for published or unrelated bundle locations', () => {
    const published = pathToFileURL(resolve('/usr/lib/node_modules/csspicker/dist/bin.js')).href;
    const map = pathToFileURL(resolve('/repo/packages/cli/dist/bin.js.map')).href;
    expect(resolveMcpCommand({ execUrl: published })).toEqual({
      command: 'npx',
      args: ['csspicker', 'mcp'],
    });
    expect(resolveMcpCommand({ execUrl: map })).toEqual({
      command: 'npx',
      args: ['csspicker', 'mcp'],
    });
  });
});

describe('planMcpAutoSetup detection and locations', () => {
  it('detects env OPENCODE alone even when .mcp.json exists, and plans only OpenCode', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    await writeFile(join(cwd, '.mcp.json'), '{"mcpServers":{}}\n', 'utf8');
    const plan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: { OPENCODE: '1' },
      execUrl: localExecUrl,
    });
    expect(plan.source).toBe('env');
    expect(plan.clients).toEqual(['opencode']);
    expect(plan.files.map((file) => file.client)).toEqual(['opencode']);
    expect(plan.files[0]?.file).toBe(join(cwd, 'opencode.json'));
    expect(plan.files[0]?.action).toBe('create');
    expect(plan.manualGuidance).toBe(false);
    expect(await readFile(join(cwd, '.mcp.json'), 'utf8')).toBe('{"mcpServers":{}}\n');
    const parsed = JSON.parse(plan.files[0]?.nextSource ?? '{}') as {
      mcp?: { csspicker?: { command?: string[] } };
    };
    expect(parsed.mcp?.csspicker?.command).toEqual(['node', localBinPath, 'mcp']);
  });

  it('detects all project files when env is absent and updates each detected client', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    await writeFile(join(cwd, 'opencode.json'), '{\n  "mcp": {}\n}\n', 'utf8');
    await writeFile(join(cwd, '.mcp.json'), '{\n  "mcpServers": {}\n}\n', 'utf8');
    await mkdir(join(cwd, '.codex'));
    await writeFile(join(cwd, '.codex', 'config.toml'), 'model = "x"\n', 'utf8');

    const plan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: {},
      execUrl: localExecUrl,
    });
    expect(plan.source).toBe('project-file');
    expect(plan.clients).toEqual(['opencode', 'claude-code', 'codex']);
    expect(plan.files.map((file) => file.client)).toEqual(['opencode', 'claude-code', 'codex']);
    expect(plan.files.map((file) => file.scope)).toEqual(['project', 'project', 'project']);

    const opencode = plan.files[0];
    const claude = plan.files[1];
    const codex = plan.files[2];
    expect(opencode?.nextSource).toBeDefined();
    expect(claude?.nextSource).toBeDefined();
    expect(codex?.nextSource).toBeDefined();
    if (opencode?.nextSource !== undefined) {
      expect(hasJsonPath(opencode.nextSource, ['mcp', 'csspicker'])).toBe(true);
    }
    if (claude?.nextSource !== undefined) {
      expect(hasJsonPath(claude.nextSource, ['mcpServers', 'csspicker'])).toBe(true);
    }
    if (codex?.nextSource !== undefined) {
      expect(hasTomlMcpServer(codex.nextSource, 'csspicker')).toBe(true);
      expect(codex.nextSource).toContain('model = "x"');
    }
  });

  it('prefers opencode.json over opencode.jsonc and detects codex by .codex directory', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    await writeFile(join(cwd, 'opencode.jsonc'), '{}\n', 'utf8');
    await mkdir(join(cwd, '.codex'));
    const jsoncPlan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: {},
      execUrl: localExecUrl,
    });
    expect(jsoncPlan.files.map((file) => file.file)).toEqual([
      join(cwd, 'opencode.jsonc'),
      join(cwd, '.codex', 'config.toml'),
    ]);
    await writeFile(join(cwd, 'opencode.json'), '{}\n', 'utf8');
    const bothPlan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: {},
      execUrl: localExecUrl,
    });
    expect(bothPlan.files[0]?.file).toBe(join(cwd, 'opencode.json'));
  });

  it('returns zero plans and manual guidance when no client is detected', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    const plan = await planMcpAutoSetup({ cwd, homeDir: home, env: {} });
    expect(plan).toEqual({
      source: 'none',
      clients: [],
      files: [],
      notices: [],
      manualGuidance: true,
    });
  });

  it('uses project-local paths for env-detected clients and home scope only for Antigravity', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    const claudePlan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: { CLAUDECODE: '1' },
      execUrl: localExecUrl,
    });
    expect(claudePlan.files[0]).toMatchObject({
      client: 'claude-code',
      scope: 'project',
      file: join(cwd, '.mcp.json'),
      action: 'create',
      backup: false,
    });

    const antigravityPlan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: { ANTIGRAVITY_AGENT: '1' },
      execUrl: localExecUrl,
    });
    expect(antigravityPlan.files[0]).toMatchObject({
      client: 'antigravity',
      scope: 'home',
      file: join(home, '.gemini', 'config', 'mcp_config.json'),
      action: 'create',
      backup: false,
    });
    expect(antigravityPlan.files.some((file) => file.scope === 'project')).toBe(false);
  });

  it('sets backup only for home-scope updates and marks already configured entries as none', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    const configFile = join(home, '.gemini', 'config', 'mcp_config.json');
    await mkdir(join(home, '.gemini', 'config'), { recursive: true });
    await writeFile(
      configFile,
      JSON.stringify(
        { mcpServers: { csspicker: { command: 'npx', args: ['csspicker', 'mcp'] } } },
        null,
        2,
      ) + '\n',
      'utf8',
    );
    const unchanged = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: { ANTIGRAVITY: '1' },
    });
    expect(unchanged.files[0]).toMatchObject({
      action: 'none',
      backup: false,
      detail: 'antigravity (home) already configured',
    });
    expect(unchanged.files[0]?.nextSource).toBeUndefined();

    const updated = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: { ANTIGRAVITY: '1' },
      execUrl: localExecUrl,
    });
    expect(updated.files[0]).toMatchObject({
      action: 'update',
      backup: true,
      detail: 'antigravity (home) update csspicker MCP server',
    });
  });

  it('excludes parse-failed files with a notice while still planning other clients', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    await writeFile(join(cwd, 'opencode.json'), '{ "mcp": { "csspicker": ', 'utf8');
    await writeFile(join(cwd, '.mcp.json'), '{\n  "mcpServers": {}\n}\n', 'utf8');
    const plan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: {},
      execUrl: localExecUrl,
    });
    expect(plan.files.map((file) => file.client)).toEqual(['claude-code']);
    expect(plan.notices).toHaveLength(1);
    expect(plan.notices[0]).toContain('opencode.json');
    expect(plan.manualGuidance).toBe(false);
  });

  it('excludes dotted-key TOML configs as parse failures without producing changes', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    await mkdir(join(cwd, '.codex'));
    const broken = 'mcp_servers.csspicker.command = 1\n';
    const configPath = join(cwd, '.codex', 'config.toml');
    await writeFile(configPath, broken, 'utf8');
    const plan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: {},
      execUrl: localExecUrl,
    });
    expect(plan.files).toEqual([]);
    expect(plan.notices).toHaveLength(1);
    expect(plan.notices[0]).toContain('config.toml');
    expect(plan.manualGuidance).toBe(true);
    expect(await readFile(configPath, 'utf8')).toBe(broken);
  });

  it('sets manual guidance when the only detected file fails to parse', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    await writeFile(join(cwd, '.mcp.json'), '{ bad json', 'utf8');
    const plan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: {},
      execUrl: localExecUrl,
    });
    expect(plan.clients).toEqual(['claude-code']);
    expect(plan.files).toEqual([]);
    expect(plan.notices).toHaveLength(1);
    expect(plan.manualGuidance).toBe(true);
  });

  it('updates existing OpenCode V2 mcp.servers.csspicker and preserves legacy flat location', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    const v2File = join(cwd, 'opencode.json');
    await writeFile(
      v2File,
      '{\n  "mcp": {\n    "servers": {\n      "other": { "type": "local", "command": ["x"] }\n    }\n  }\n}\n',
      'utf8',
    );
    const plan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: { OPENCODE: '1' },
      execUrl: localExecUrl,
    });
    expect(plan.files[0]?.action).toBe('update');
    expect(plan.files[0]?.nextSource).toContain('"servers"');
    expect(hasJsonPath(plan.files[0]?.nextSource ?? '', ['mcp', 'servers', 'csspicker'])).toBe(
      true,
    );

    await writeFile(
      v2File,
      '{\n  "mcp": {\n    "csspicker": { "type": "local", "command": ["old"] }\n  }\n}\n',
      'utf8',
    );
    const flatPlan = await planMcpAutoSetup({
      cwd,
      homeDir: home,
      env: { OPENCODE: '1' },
      execUrl: localExecUrl,
    });
    expect(flatPlan.files[0]?.nextSource).toContain('"command": [');
    expect(hasJsonPath(flatPlan.files[0]?.nextSource ?? '', ['mcp', 'csspicker'])).toBe(true);
    expect(hasJsonPath(flatPlan.files[0]?.nextSource ?? '', ['mcp', 'servers'])).toBe(false);
  });
});

describe('planMcpUninstall', () => {
  it('removes only project-local csspicker entries and leaves others untouched', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    const opencode = join(cwd, 'opencode.json');
    const claude = join(cwd, '.mcp.json');
    await mkdir(join(cwd, '.codex'));
    const codex = join(cwd, '.codex', 'config.toml');
    await writeFile(
      opencode,
      '{\n  "mcp": {\n    "other": { "type": "local", "command": ["other"] },\n    "csspicker": { "type": "local", "command": ["npx", "csspicker", "mcp"] }\n  }\n}\n',
      'utf8',
    );
    await writeFile(
      claude,
      '{\n  "mcpServers": {\n    "other": { "command": "other" },\n    "csspicker": { "command": "npx", "args": ["csspicker", "mcp"] }\n  }\n}\n',
      'utf8',
    );
    await writeFile(
      codex,
      '# keep\n[mcp_servers.other]\ncommand = "other"\n\n[mcp_servers.csspicker]\ncommand = "npx"\nargs = ["csspicker", "mcp"]\n',
      'utf8',
    );

    const plan = await planMcpUninstall({ cwd, homeDir: home });
    expect(plan.files.map((file) => file.client)).toEqual(['opencode', 'claude-code', 'codex']);
    expect(plan.files.every((file) => file.action === 'remove' && file.scope === 'project')).toBe(
      true,
    );
    const byClient = new Map(plan.files.map((file) => [file.client, file]));
    const opencodeNext = byClient.get('opencode')?.nextSource ?? '';
    const claudeNext = byClient.get('claude-code')?.nextSource ?? '';
    const codexNext = byClient.get('codex')?.nextSource ?? '';
    expect(hasJsonPath(opencodeNext, ['mcp', 'csspicker'])).toBe(false);
    expect(hasJsonPath(opencodeNext, ['mcp', 'other'])).toBe(true);
    expect(hasJsonPath(claudeNext, ['mcpServers', 'csspicker'])).toBe(false);
    expect(hasJsonPath(claudeNext, ['mcpServers', 'other'])).toBe(true);
    expect(hasTomlMcpServer(codexNext, 'csspicker')).toBe(false);
    expect(hasTomlMcpServer(codexNext, 'other')).toBe(true);
    expect(codexNext).toContain('# keep');
  });

  it('reports home global configs as manual cleanup notices without modifying them', async () => {
    const cwd = await makeTemp();
    const home = await makeTemp();
    const homeConfig = join(home, '.gemini', 'config', 'mcp_config.json');
    await mkdir(join(home, '.gemini', 'config'), { recursive: true });
    const original = '{"mcpServers":{"csspicker":{"command":"npx","args":["csspicker","mcp"]}}}\n';
    await writeFile(homeConfig, original, 'utf8');
    const homeOpencode = join(home, '.config', 'opencode', 'opencode.json');
    await mkdir(join(home, '.config', 'opencode'), { recursive: true });
    await writeFile(homeOpencode, '{"mcp":{"csspicker":{}}}\n', 'utf8');

    const plan = await planMcpUninstall({ cwd, homeDir: home });
    expect(plan.files).toEqual([]);
    expect(plan.notices).toHaveLength(2);
    expect(plan.notices.some((notice) => notice.includes(homeConfig))).toBe(true);
    expect(plan.notices.some((notice) => notice.includes(homeOpencode))).toBe(true);
    for (const notice of plan.notices) {
      expect(notice).toContain('홈 전역 설정은 자동 제거하지 않습니다. 수동으로 제거하세요:');
    }
    expect(await readFile(homeConfig, 'utf8')).toBe(original);
  });

  it('returns no files when local configs are absent and skips parse failures', async () => {
    const cwd = await makeTemp();
    const empty = await planMcpUninstall({ cwd });
    expect(empty.files).toEqual([]);
    expect(empty.notices).toEqual([]);

    const broken = join(cwd, '.mcp.json');
    await writeFile(broken, '{ broken', 'utf8');
    const parseFail = await planMcpUninstall({ cwd });
    expect(parseFail.files).toEqual([]);
    expect(parseFail.notices).toHaveLength(1);
    expect(await readFile(broken, 'utf8')).toBe('{ broken');
  });

  it('supports opencode.jsonc and removes both flat and V2 entries', async () => {
    const cwd = await makeTemp();
    const jsonc = join(cwd, 'opencode.jsonc');
    const original =
      '{\n  // comment\n  "mcp": {\n    "csspicker": { "type": "local", "command": ["old"] },\n    "servers": {\n      "csspicker": { "type": "local", "command": ["pkg"] },\n      "other": { "type": "local", "command": ["x"] }\n    }\n  }\n}\n';
    await writeFile(jsonc, original, 'utf8');
    const plan = await planMcpUninstall({ cwd });
    expect(plan.files).toHaveLength(1);
    const next = plan.files[0]?.nextSource ?? '';
    expect(next).toContain('// comment');
    expect(hasJsonPath(next, ['mcp', 'csspicker'])).toBe(false);
    expect(hasJsonPath(next, ['mcp', 'servers', 'csspicker'])).toBe(false);
    expect(hasJsonPath(next, ['mcp', 'servers', 'other'])).toBe(true);
  });
});

describe('formatting helpers', () => {
  it('formats manual guidance with command/args and README §5.3 reference', () => {
    const guidance = formatMcpManualGuidance({ command: 'npx', args: ['csspicker', 'mcp'] });
    expect(guidance).toContain('README.md §5.3');
    expect(guidance).toContain('command: npx');
    expect(guidance).toContain('args: ["csspicker","mcp"]');
    expect(guidance).not.toContain('token');
    expect(guidance.endsWith('\n')).toBe(true);
  });

  it('formats change paths relative to target, home-prefixed, absolute, or unchanged relative', () => {
    expect(formatMcpChangePath('/home/me/proj/opencode.json', '/home/me/proj', '/home/me')).toBe(
      'opencode.json',
    );
    expect(
      formatMcpChangePath('/home/me/.gemini/config/mcp_config.json', '/home/me/proj', '/home/me'),
    ).toBe('~/.gemini/config/mcp_config.json');
    expect(formatMcpChangePath('/etc/csspicker/mcp.json', '/home/me/proj', '/home/me')).toBe(
      '/etc/csspicker/mcp.json',
    );
    expect(formatMcpChangePath('relative/path.json', '/home/me/proj', '/home/me')).toBe(
      'relative/path.json',
    );
    expect(
      formatMcpChangePath(
        'C:\\Users\\me\\.gemini\\config\\mcp_config.json',
        'C:\\Users\\me\\proj',
        'C:\\Users\\me',
      ),
    ).toBe('~/.gemini/config/mcp_config.json');
    expect(
      formatMcpChangePath('C:\\Users\\me\\proj\\.mcp.json', 'C:\\Users\\me\\proj', 'C:\\Users\\me'),
    ).toBe('.mcp.json');
  });
});
