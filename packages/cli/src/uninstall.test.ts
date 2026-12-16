import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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
      "export default { plugins: [vue()] };\n",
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
});
