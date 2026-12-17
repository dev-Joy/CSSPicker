import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  INIT_MARKER,
  patchHtmlIndexSource,
  patchViteConfigSource,
  planUninstall,
  removeHtmlInitSource,
  removeViteInitSource,
  runUninstall,
} from './init.js';
import { createCapture } from './testing/helpers.js';

const tempDirs: string[] = [];
const makeTemp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-cli-uninstall-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('removeViteInitSource', () => {
  it('round-trips every supported Vite config shape', () => {
    const sources = [
      "import { defineConfig } from 'vite';\nexport default defineConfig({\n  plugins: [],\n});\n",
      "import { defineConfig } from 'vite';\nexport default defineConfig({\n  plugins: [react()],\n});\n",
      "import { defineConfig } from 'vite';\nexport default defineConfig({\n  root: 'src',\n});\n",
      "import { defineConfig } from 'vite';\r\nexport default defineConfig({\r\n  plugins: [react()],\r\n});\r\n",
      'export default { plugins: [vue()] };\n',
    ];
    for (const original of sources) {
      const patched = patchViteConfigSource(original);
      expect(patched.changed, original).toBe(true);
      const removed = removeViteInitSource(patched.source);
      expect(removed.unsupported, original).toBe(false);
      expect(removed.changed, original).toBe(true);
      expect(removed.source, original).toBe(original);
    }
  });

  it('preserves user code and plugins outside the marker block', () => {
    const source = 'export default { plugins: [react()] };\n';
    const patched = patchViteConfigSource(source).source;
    const withExtra = `${patched}// user tail\n`;
    const removed = removeViteInitSource(withExtra);
    expect(removed.changed).toBe(true);
    expect(removed.source).toBe(`${source}// user tail\n`);
    expect(removed.source).not.toContain(INIT_MARKER);
  });

  it('reports unsupported when the marker exists without the expected block', () => {
    const source = '/* csspicker:init */\nexport default { plugins: [] };\n';
    const result = removeViteInitSource(source);
    expect(result.changed).toBe(false);
    expect(result.unsupported).toBe(true);
    expect(result.source).toBe(source);
  });

  it('is a no-op without markers', () => {
    const source = 'export default { plugins: [] };\n';
    expect(removeViteInitSource(source)).toEqual({
      changed: false,
      source,
      unsupported: false,
    });
  });
});

describe('removeHtmlInitSource', () => {
  it('round-trips patched HTML and preserves unrelated markup', () => {
    const original =
      '<html><head><link rel="icon" href="/favicon.ico"><script src="/app.js"></script></head><body>ok</body></html>\n';
    const patched = patchHtmlIndexSource(original);
    expect(patched.changed).toBe(true);
    const removed = removeHtmlInitSource(patched.source);
    expect(removed).toEqual({ changed: true, source: original, unsupported: false });
  });

  it('round-trips CRLF HTML', () => {
    const original = '<html>\r\n<head></head>\r\n<body></body>\r\n</html>\r\n';
    const patched = patchHtmlIndexSource(original);
    const removed = removeHtmlInitSource(patched.source);
    expect(removed.changed).toBe(true);
    expect(removed.unsupported).toBe(false);
    expect(removed.source).toBe(original);
  });

  it('reports unsupported when marker is followed by a different script', () => {
    const source = `<!-- csspicker:init -->\n<script src="https://cdn.example/other.js"></script>\n`;
    const result = removeHtmlInitSource(source);
    expect(result.changed).toBe(false);
    expect(result.unsupported).toBe(true);
    expect(result.source).toBe(source);
  });

  it('leaves clean HTML unchanged', () => {
    const source = '<html><head></head><body></body></html>\n';
    expect(removeHtmlInitSource(source)).toEqual({
      changed: false,
      source,
      unsupported: false,
    });
  });
});

describe('planUninstall and runUninstall', () => {
  const viteOriginal =
    "import { defineConfig } from 'vite';\nexport default defineConfig({\n  plugins: [react()],\n});\n";
  const htmlOriginal = '<html><head></head><body>ok</body></html>\n';

  const setupProject = async (): Promise<{
    dir: string;
    vitePath: string;
    htmlPath: string;
  }> => {
    const dir = await makeTemp();
    const vitePath = join(dir, 'vite.config.ts');
    const htmlPath = join(dir, 'index.html');
    await writeFile(vitePath, viteOriginal, 'utf8');
    await writeFile(htmlPath, htmlOriginal, 'utf8');
    return { dir, vitePath, htmlPath };
  };

  it('plans and removes both Vite and HTML markers only after approval', async () => {
    const { dir, vitePath, htmlPath } = await setupProject();
    await writeFile(vitePath, patchViteConfigSource(viteOriginal).source, 'utf8');
    await writeFile(htmlPath, patchHtmlIndexSource(htmlOriginal).source, 'utf8');

    const plan = await planUninstall(dir);
    expect(plan.targetDir).toBe(dir);
    expect(plan.files).toHaveLength(2);
    expect(plan.files.map((entry) => entry.kind).sort()).toEqual(['html', 'vite']);
    expect(plan.files.every((entry) => entry.changed && !entry.unsupported)).toBe(true);

    const refusedStdout = createCapture();
    const refusedStderr = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        dryRun: false,
        yes: false,
        isTTY: false,
        stdout: refusedStdout,
        stderr: refusedStderr,
      }),
    ).toBe(1);
    expect(refusedStdout.text()).toContain('vite.config.ts (remove)');
    expect(refusedStdout.text()).toContain('conditions: n/a (not a dev path)');
    expect(refusedStderr.text()).toContain('Refusing to modify files without approval');
    expect(await readFile(vitePath, 'utf8')).toContain(INIT_MARKER);

    const prompt = vi.fn(async () => 'n');
    expect(
      await runUninstall({
        cwd: dir,
        dryRun: false,
        yes: false,
        isTTY: true,
        stdout: createCapture(),
        stderr: createCapture(),
        prompt,
      }),
    ).toBe(1);
    expect(await readFile(vitePath, 'utf8')).toContain(INIT_MARKER);

    const dryStdout = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        dryRun: true,
        yes: true,
        isTTY: false,
        stdout: dryStdout,
      }),
    ).toBe(0);
    expect(dryStdout.text()).toContain('[csspicker] dry-run: no files changed.');
    expect(await readFile(vitePath, 'utf8')).toContain(INIT_MARKER);

    const stdout = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        dryRun: false,
        yes: true,
        isTTY: false,
        stdout,
      }),
    ).toBe(0);
    expect(await readFile(vitePath, 'utf8')).toBe(viteOriginal);
    expect(await readFile(htmlPath, 'utf8')).toBe(htmlOriginal);
    expect(stdout.text()).toContain('removed csspicker:init');
  });

  it('prints nothing-to-remove and exits 0 for a clean project without prompting', async () => {
    const dir = await makeTemp();
    await writeFile(join(dir, 'vite.config.ts'), viteOriginal, 'utf8');
    await writeFile(join(dir, 'index.html'), htmlOriginal, 'utf8');
    const stdout = createCapture();
    const prompt = vi.fn(async () => 'y');
    expect(
      await runUninstall({
        cwd: dir,
        dryRun: false,
        yes: false,
        isTTY: true,
        stdout,
        stderr: createCapture(),
        prompt,
      }),
    ).toBe(0);
    expect(stdout.text()).toContain(
      `[csspicker] Nothing to remove: no csspicker:init marker found in ${dir}.`,
    );
    expect(prompt).not.toHaveBeenCalled();
  });

  it('rejects unsupported marker layouts without changing any file', async () => {
    const dir = await makeTemp();
    const vitePath = join(dir, 'vite.config.ts');
    const broken = '/* csspicker:init */\nexport default { plugins: [] };\n';
    await writeFile(vitePath, broken, 'utf8');
    const stderr = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        dryRun: false,
        yes: true,
        isTTY: false,
        stdout: createCapture(),
        stderr,
      }),
    ).toBe(1);
    expect(stderr.text()).toContain('Could not safely remove csspicker:init');
    expect(await readFile(vitePath, 'utf8')).toBe(broken);
  });

  it('removes csspicker MCP entries from project-local configs only and preserves other content', async () => {
    const dir = await makeTemp();
    const home = await makeTemp();
    const opencodePath = join(dir, 'opencode.json');
    const claudePath = join(dir, '.mcp.json');
    await mkdir(join(dir, '.codex'));
    const codexPath = join(dir, '.codex', 'config.toml');
    await writeFile(
      opencodePath,
      '{\n  // comment\n  "mcp": {\n    "other": { "type": "local", "command": ["other"] },\n    "csspicker": { "type": "local", "command": ["npx", "csspicker", "mcp"] }\n  }\n}\n',
      'utf8',
    );
    await writeFile(
      claudePath,
      '{\n  "mcpServers": {\n    "other": { "command": "other" },\n    "csspicker": { "command": "npx", "args": ["csspicker", "mcp"] }\n  }\n}\n',
      'utf8',
    );
    await writeFile(
      codexPath,
      '# keep\n[mcp_servers.other]\ncommand = "other"\n\n[mcp_servers.csspicker]\ncommand = "npx"\nargs = ["csspicker", "mcp"]\n',
      'utf8',
    );
    const homeConfig = join(home, '.gemini', 'config', 'mcp_config.json');
    await mkdir(join(home, '.gemini', 'config'), { recursive: true });
    const homeOriginal =
      '{"mcpServers":{"csspicker":{"command":"npx","args":["csspicker","mcp"]}}}\n';
    await writeFile(homeConfig, homeOriginal, 'utf8');

    const plan = await planUninstall(dir, { homeDir: home });
    expect(plan.mcpFiles.map((entry) => entry.client)).toEqual([
      'opencode',
      'claude-code',
      'codex',
    ]);
    expect(plan.notices.some((notice) => notice.includes(homeConfig))).toBe(true);

    const dryStdout = createCapture();
    const dryStderr = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        homeDir: home,
        dryRun: true,
        yes: false,
        isTTY: false,
        stdout: dryStdout,
        stderr: dryStderr,
      }),
    ).toBe(0);
    expect(dryStdout.text()).toContain('opencode.json (remove)');
    expect(dryStdout.text()).toContain('.mcp.json (remove)');
    expect(dryStdout.text()).toContain('config.toml (remove)');
    expect(dryStdout.text()).toContain('.codex');
    expect(dryStdout.text()).toContain('[csspicker] dry-run: no files changed.');
    expect(dryStderr.text()).toContain('홈 전역 설정은 자동 제거하지 않습니다');

    const stdout = createCapture();
    const stderr = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        homeDir: home,
        dryRun: false,
        yes: true,
        isTTY: false,
        stdout,
        stderr,
      }),
    ).toBe(0);
    const opencodeNext = await readFile(opencodePath, 'utf8');
    const claudeNext = await readFile(claudePath, 'utf8');
    const codexNext = await readFile(codexPath, 'utf8');
    expect(opencodeNext).toContain('// comment');
    expect(opencodeNext).toContain('"other"');
    expect(opencodeNext).not.toContain('"csspicker"');
    expect(claudeNext).toContain('"other"');
    expect(claudeNext).not.toContain('"csspicker"');
    expect(codexNext).toContain('# keep');
    expect(codexNext).toContain('[mcp_servers.other]');
    expect(codexNext).not.toContain('[mcp_servers.csspicker]');
    expect(await readFile(homeConfig, 'utf8')).toBe(homeOriginal);
    expect(stderr.text()).toContain('홈 전역 설정은 자동 제거하지 않습니다. 수동으로 제거하세요:');
    expect(stdout.text()).toContain('removed csspicker MCP server from opencode.json');
  });

  it('keeps home configs untouched and reports nothing to remove when only home configs exist', async () => {
    const dir = await makeTemp();
    const home = await makeTemp();
    const homeConfig = join(home, '.claude.json');
    await writeFile(homeConfig, '{"mcpServers":{"csspicker":{"command":"npx"}}}\n', 'utf8');
    const stdout = createCapture();
    const stderr = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        homeDir: home,
        dryRun: false,
        yes: false,
        isTTY: false,
        stdout,
        stderr,
      }),
    ).toBe(0);
    expect(stdout.text()).toContain('[csspicker] Nothing to remove');
    expect(stderr.text()).toContain('홈 전역 설정은 자동 제거하지 않습니다. 수동으로 제거하세요:');
    expect(stderr.text()).toContain(homeConfig);
    expect(await readFile(homeConfig, 'utf8')).toBe(
      '{"mcpServers":{"csspicker":{"command":"npx"}}}\n',
    );
  });

  it('reports MCP parse failures without modifying the broken file', async () => {
    const dir = await makeTemp();
    const claudePath = join(dir, '.mcp.json');
    await writeFile(claudePath, '{ broken', 'utf8');
    const stderr = createCapture();
    const stdout = createCapture();
    expect(
      await runUninstall({
        cwd: dir,
        dryRun: false,
        yes: true,
        isTTY: false,
        stdout,
        stderr,
      }),
    ).toBe(0);
    expect(stderr.text()).toContain('.mcp.json');
    expect(stdout.text()).toContain('[csspicker] Nothing to remove');
    expect(await readFile(claudePath, 'utf8')).toBe('{ broken');
  });
});
