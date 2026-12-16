import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PORT } from '@csspicker/shared';
import {
  INIT_MARKER,
  directScriptUrl,
  manualScriptTag,
  patchHtmlIndexSource,
  patchViteConfigSource,
  runInit,
  type RunInitOptions,
} from './init.js';
import { createCapture, type Capture } from './testing/helpers.js';

const tempDirs: string[] = [];
const makeTemp = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), 'csspicker-cli-init-'));
  tempDirs.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const initOptions = (
  cwd: string,
  overrides: Partial<Omit<RunInitOptions, 'stdout' | 'stderr'>> & {
    stdout?: Capture;
    stderr?: Capture;
  } = {},
): RunInitOptions & { stdout: Capture; stderr: Capture } => ({
  cwd,
  dryRun: false,
  yes: true,
  isTTY: false,
  stdout: createCapture(),
  stderr: createCapture(),
  ...overrides,
});

describe('patchViteConfigSource', () => {
  it('inserts a dev-only plugin into an existing plugins array', () => {
    const source =
      "import { defineConfig } from 'vite';\nexport default defineConfig({\n  plugins: [react()],\n});\n";
    const result = patchViteConfigSource(source);
    expect(result.changed).toBe(true);
    expect(result.unsupported).toBe(false);
    expect(result.alreadyApplied).toBe(false);
    expect(result.source).toContain(INIT_MARKER);
    expect(result.source).toContain('plugins: [__csspickerDevInject(), react()]');
    expect(result.source).toContain("apply: 'serve'");
    expect(result.source).toContain(
      JSON.stringify(`<script src="${directScriptUrl()}" defer></script>`),
    );
    expect(result.source).not.toContain(': Plugin');
  });

  it('adds a plugins array to defineConfig({ ... }) without plugins', () => {
    const source =
      "import { defineConfig } from 'vite';\nexport default defineConfig({\n  root: 'src',\n});\n";
    const result = patchViteConfigSource(source, 'http://127.0.0.1:49152/inspector.js');
    expect(result.changed).toBe(true);
    expect(result.source).toContain('plugins: [__csspickerDevInject()],');
    const again = patchViteConfigSource(result.source);
    expect(again.changed).toBe(false);
    expect(again.alreadyApplied).toBe(true);
  });

  it('preserves CRLF line endings', () => {
    const source = "import { defineConfig } from 'vite';\r\nexport default defineConfig({});\r\n";
    const result = patchViteConfigSource(source);
    expect(result.changed).toBe(true);
    expect(result.source).toContain('\r\n');
    expect(result.source.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('marks complex/function configs without simple patterns unsupported and leaves source unchanged', () => {
    const source =
      "import { defineConfig } from 'vite';\nexport default defineConfig(({ mode }) => createConfig(mode));\n";
    const result = patchViteConfigSource(source);
    expect(result.changed).toBe(false);
    expect(result.unsupported).toBe(true);
    expect(result.source).toBe(source);
  });

  it('produces syntactically valid ESM output', async () => {
    const result = patchViteConfigSource(
      "import { defineConfig } from 'vite';\nexport default defineConfig({ plugins: [] });\n",
    );
    const dir = await makeTemp();
    const file = join(dir, 'vite.config.mjs');
    await writeFile(file, result.source, 'utf8');
    expect(() => execFileSync(process.execPath, ['--check', file])).not.toThrow();
  });
});

describe('patchHtmlIndexSource', () => {
  it('inserts the marker and manual script tag idempotently', () => {
    const source = '<html><head></head><body></body></html>';
    const result = patchHtmlIndexSource(source);
    expect(result.changed).toBe(true);
    expect(result.source).toContain('<!-- csspicker:init -->');
    expect(result.source).toContain(
      `<script src="http://127.0.0.1:${DEFAULT_PORT}/inspector.js" defer></script>`,
    );
    expect(result.source.indexOf(INIT_MARKER)).toBeLessThan(result.source.indexOf('</head>'));
    const again = patchHtmlIndexSource(result.source);
    expect(again.changed).toBe(false);
    expect(again.alreadyApplied).toBe(true);
  });
});

describe('runInit', () => {
  it('patches a Vite project, is idempotent on rerun, and dry-run writes nothing', async () => {
    const dir = await makeTemp();
    const viteConfig = join(dir, 'vite.config.ts');
    const original =
      "import { defineConfig } from 'vite';\nexport default defineConfig({\n  plugins: [],\n});\n";
    await writeFile(viteConfig, original, 'utf8');

    const dryStdout = createCapture();
    expect(
      await runInit(initOptions(dir, { dryRun: true, yes: false, stdout: dryStdout })),
    ).toBe(0);
    expect(await readFile(viteConfig, 'utf8')).toBe(original);
    expect(dryStdout.text()).toContain('dry-run');
    expect(dryStdout.text()).toContain('vite.config.ts (patch)');

    const stdout = createCapture();
    expect(await runInit(initOptions(dir, { stdout }))).toBe(0);
    const patched = await readFile(viteConfig, 'utf8');
    expect(patched).toContain(INIT_MARKER);
    expect(stdout.text()).toContain('patched');

    const again = createCapture();
    const prompt = vi.fn(async () => 'y');
    expect(
      await runInit(initOptions(dir, { stdout: again, yes: false, isTTY: true, prompt })),
    ).toBe(0);
    expect(await readFile(viteConfig, 'utf8')).toBe(patched);
    expect(again.text()).toContain(`target: ${dir}`);
    expect(again.text()).toContain('changes: vite.config.ts (none) - already initialized');
    expect(again.text()).toContain('environment: mode=vite');
    expect(again.text()).toContain('conditions: n/a (not a dev path)');
    expect(prompt).not.toHaveBeenCalled();
  });

  it('refuses non-interactive writes without --yes and cancels on TTY "n"', async () => {
    const dir = await makeTemp();
    const viteConfig = join(dir, 'vite.config.ts');
    const original = "export default { plugins: [] };\n";
    await writeFile(viteConfig, original, 'utf8');

    const refused = initOptions(dir, { yes: false, isTTY: false });
    expect(await runInit(refused)).toBe(1);
    expect(refused.stderr.text()).toContain('Refusing to modify files without approval');
    expect(refused.stdout.text()).toContain('target:');
    expect(refused.stdout.text()).toContain('conditions: n/a (not a dev path)');
    expect(await readFile(viteConfig, 'utf8')).toBe(original);

    const prompt = vi.fn(async () => 'n');
    const cancelled = initOptions(dir, { yes: false, isTTY: true, prompt });
    expect(await runInit(cancelled)).toBe(1);
    expect(cancelled.stderr.text()).toContain('Cancelled. No files were changed.');
    expect(prompt).toHaveBeenCalledWith('Apply these changes? [y/N] ');
    expect(await readFile(viteConfig, 'utf8')).toBe(original);

    const accepted = initOptions(dir, {
      yes: false,
      isTTY: true,
      prompt: async () => 'y',
    });
    expect(await runInit(accepted)).toBe(0);
    expect(await readFile(viteConfig, 'utf8')).toContain(INIT_MARKER);
  });

  it('patches index.html when no Vite config exists', async () => {
    const dir = await makeTemp();
    const htmlPath = join(dir, 'index.html');
    await writeFile(htmlPath, '<html><head></head><body></body></html>', 'utf8');
    const stdout = createCapture();
    expect(await runInit(initOptions(dir, { stdout }))).toBe(0);
    const patched = await readFile(htmlPath, 'utf8');
    expect(patched).toContain('http://127.0.0.1:49152/inspector.js');
    expect(patched).toContain(INIT_MARKER);

    const again = createCapture();
    const prompt = vi.fn(async () => 'y');
    expect(
      await runInit(initOptions(dir, { stdout: again, yes: false, isTTY: true, prompt })),
    ).toBe(0);
    expect(await readFile(htmlPath, 'utf8')).toBe(patched);
    expect(again.text()).toContain(`target: ${dir}`);
    expect(again.text()).toContain('changes: index.html (none) - already initialized');
    expect(again.text()).toContain('environment: mode=html');
    expect(again.text()).toContain('conditions: n/a (not a dev path)');
    expect(prompt).not.toHaveBeenCalled();
  });

  it('prints one-line manual guidance and exits 0 for unknown or unsupported configs', async () => {
    const emptyDir = await makeTemp();
    const unknownStdout = createCapture();
    expect(await runInit(initOptions(emptyDir, { stdout: unknownStdout }))).toBe(0);
    expect(unknownStdout.text()).toContain(manualScriptTag());
    expect(
      unknownStdout
        .text()
        .trim()
        .split('\n')
        .some((line) => line === manualScriptTag()),
    ).toBe(true);

    const dir = await makeTemp();
    const viteConfig = join(dir, 'vite.config.js');
    const unsupportedSource =
      "import { defineConfig } from 'vite';\nexport default defineConfig(({ mode }) => createConfig(mode));\n";
    await writeFile(viteConfig, unsupportedSource, 'utf8');
    const stdout = createCapture();
    expect(await runInit(initOptions(dir, { stdout }))).toBe(0);
    expect(stdout.text()).toContain(manualScriptTag());
    expect(await readFile(viteConfig, 'utf8')).toBe(unsupportedSource);
  });
});
