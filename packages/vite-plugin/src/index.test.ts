import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, createServer, type Plugin, type ResolvedConfig } from 'vite';
import { describe, expect, it } from 'vitest';
import { csspickerDataSourcePlugin } from './index.js';

const invokeConfigResolved = (plugin: Plugin, root: string): void => {
  const hook = plugin.configResolved;
  if (typeof hook === 'function') {
    hook.call({} as never, { root } as ResolvedConfig);
  } else if (hook && typeof hook === 'object' && 'handler' in hook) {
    hook.handler.call({} as never, { root } as ResolvedConfig);
  }
};

const invokeTransform = (plugin: Plugin, code: string, id: string) => {
  const hook = plugin.transform;
  if (typeof hook === 'function') {
    return hook.call({} as never, code, id, {} as never);
  }
  if (hook && typeof hook === 'object' && 'handler' in hook) {
    return hook.handler.call({} as never, code, id, {} as never);
  }
  return null;
};

describe('csspickerDataSourcePlugin', () => {
  it('declares name, apply: serve, and enforce: pre', () => {
    const plugin = csspickerDataSourcePlugin();
    expect(plugin.name).toBe('csspicker:data-source');
    expect(plugin.apply).toBe('serve');
    expect(plugin.enforce).toBe('pre');
  });

  it('strips query strings and hashes and skips node_modules, non-JSX, and out-of-root files', () => {
    const root = path.resolve('/tmp/csspicker-test-root');
    const plugin = csspickerDataSourcePlugin();
    const code = 'export const App = () => <button>Click</button>;';

    // Before configResolved
    expect(invokeTransform(plugin, code, path.join(root, 'src/App.tsx'))).toBeNull();

    invokeConfigResolved(plugin, root);

    const withQuery = invokeTransform(plugin, code, `${path.join(root, 'src/App.tsx')}?t=123456`);
    expect(withQuery).not.toBeNull();
    expect((withQuery as { code: string }).code).toContain('data-source="src/App.tsx:1:26"');

    const withHash = invokeTransform(plugin, code, `${path.join(root, 'src/App.jsx')}#section`);
    expect(withHash).not.toBeNull();
    expect((withHash as { code: string }).code).toContain('data-source="src/App.jsx:1:26"');

    expect(
      invokeTransform(plugin, code, path.join(root, 'node_modules/pkg/Button.tsx')),
    ).toBeNull();
    expect(invokeTransform(plugin, code, path.join(root, 'src/util.ts'))).toBeNull();
    expect(invokeTransform(plugin, code, path.join(root, 'src/style.css'))).toBeNull();
    expect(invokeTransform(plugin, code, path.resolve(root, '../outside/Evil.tsx'))).toBeNull();
  });

  it('injects data-source in Vite dev server, emits 0 occurrences in vite build, and leaves source untouched', async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'csspicker-vite-plugin-'));
    try {
      const srcDir = path.join(tmpDir, 'src');
      await mkdir(srcDir, { recursive: true });

      const appFile = path.join(srcDir, 'App.tsx');
      const appSource = [
        'export function App() {',
        '  return (',
        '    <main>',
        '      <button type="button">Hello</button>',
        '    </main>',
        '  );',
        '}',
        '',
      ].join('\n');
      const entryFile = path.join(srcDir, 'main.ts');
      const entrySource = "export { App } from './App.tsx';\n";

      await writeFile(appFile, appSource, 'utf8');
      await writeFile(entryFile, entrySource, 'utf8');
      const beforeHash = createHash('sha256')
        .update(await readFile(appFile))
        .digest('hex');

      // 1. Vite dev server (serve mode): data-source must be injected in memory.
      const server = await createServer({
        root: tmpDir,
        logLevel: 'silent',
        configFile: false,
        oxc: { jsx: { runtime: 'classic' } },
        plugins: [csspickerDataSourcePlugin()],
        server: { middlewareMode: true, ws: false },
      });
      try {
        const transformed = await server.transformRequest('/src/App.tsx');
        expect(transformed).not.toBeNull();
        expect(transformed?.code).toContain('data-source');
        expect(transformed?.code).toContain('src/App.tsx:3:5');
        expect(transformed?.code).toContain('src/App.tsx:4:7');
      } finally {
        await server.close();
      }

      // 2. Vite production build: apply: 'serve' must skip plugin completely.
      const buildOutput = await build({
        root: tmpDir,
        logLevel: 'silent',
        configFile: false,
        oxc: { jsx: { runtime: 'classic' } },
        plugins: [csspickerDataSourcePlugin()],
        build: {
          write: false,
          lib: {
            entry: entryFile,
            formats: ['es'],
          },
        },
      });
      const outputs = Array.isArray(buildOutput) ? buildOutput : [buildOutput];
      const bundledCode = outputs
        .flatMap((out) => ('output' in out ? out.output : []))
        .map((chunk) => ('code' in chunk ? chunk.code : ''))
        .join('\n');
      expect(bundledCode).not.toContain('data-source');

      // 3. Original source file on disk must be untouched.
      const afterHash = createHash('sha256')
        .update(await readFile(appFile))
        .digest('hex');
      expect(afterHash).toBe(beforeHash);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
