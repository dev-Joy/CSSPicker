import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

// INT-20261215-140847 FR-2·NFR-1 — Shadow DOM 인스펙터 단일 IIFE 번들 빌드.
// 1) CSS pass: Tailwind v4 로 embed/styles.css 컴파일(파일 미기록)
// 2) JS pass: React 19 + embed 엔트리 IIFE 번들(570KiB 미만)로 dist/inspector.iife.js 생성

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const embedDir = path.join(packageRoot, 'embed');
const sharedIndex = path.resolve(packageRoot, '..', 'shared', 'src', 'index.ts');
const distDir = path.join(packageRoot, 'dist');
const outFile = path.join(distDir, 'inspector.iife.js');
// SidePanel 기능(DOM 이동·에이전트 프리뷰) 이관 및 로컬 한국어 파서 고도화로 570KiB 상한을 둔다.
const SIZE_LIMIT_BYTES = 570 * 1024;

// zod의 JSON Schema 생성 코드는 embed에서 쓰지 않는다. 호출되면 원인을 알리는 오류를 던지는 스텁으로 바꾼다.
const ZOD_STUB_FILES = ['to-json-schema.js', 'json-schema-processors.js'];

const stubZodJsonSchema = () => {
  const matched = [];
  return {
    name: 'csspicker:stub-zod-json-schema',
    enforce: 'pre',
    async load(id) {
      const normalizedId = id.replaceAll('\\', '/');
      const file = ZOD_STUB_FILES.find((name) => normalizedId.endsWith(`/zod/v4/core/${name}`));
      if (!file) {
        return null;
      }
      matched.push(file);
      // export 목록은 실제 모듈에서 읽어 zod 업그레이드 때 어긋나지 않게 한다.
      const exports = Object.entries(await import(pathToFileURL(id).href));
      const lines = exports.map(([name, value]) =>
        typeof value === 'function' ? `export { stub as ${name} };` : `export const ${name} = {};`,
      );
      return [
        "const stub = () => { throw new Error('[csspicker] zod JSON Schema is stubbed in the embed bundle'); };",
        ...lines,
      ].join('\n');
    },
    buildEnd(error) {
      if (!error && matched.toSorted().join() !== ZOD_STUB_FILES.toSorted().join()) {
        this.error(`zod stub targets must each match once: [${matched.join(', ')}]`);
      }
    },
  };
};

const collectCss = (result) => {
  const results = Array.isArray(result) ? result : [result];
  const chunks = [];
  for (const entry of results) {
    for (const item of entry.output ?? []) {
      if (item.type === 'asset' && item.fileName.endsWith('.css')) {
        chunks.push(
          typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8'),
        );
      }
    }
  }
  return chunks.join('\n');
};

const buildCss = async () => {
  const result = await build({
    configFile: false,
    root: packageRoot,
    logLevel: 'silent',
    plugins: [tailwindcss()],
    build: {
      write: false,
      cssMinify: true,
      emptyOutDir: false,
      rollupOptions: {
        input: path.join(embedDir, 'styles.css'),
      },
    },
  });
  const css = collectCss(result);
  if (css.trim().length === 0) {
    throw new Error('embed CSS build produced no stylesheet output');
  }
  return css;
};

const buildInspector = async (css) => {
  await build({
    configFile: false,
    root: packageRoot,
    logLevel: 'silent',
    plugins: [stubZodJsonSchema(), react()],
    resolve: {
      alias: [
        {
          find: /^@csspicker\/shared$/,
          replacement: sharedIndex,
        },
      ],
    },
    define: {
      __CSSPICKER_EMBED_CSS__: JSON.stringify(css),
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    build: {
      write: true,
      outDir: distDir,
      emptyOutDir: false,
      minify: true,
      target: 'es2023',
      sourcemap: false,
      cssCodeSplit: false,
      modulePreload: false,
      rollupOptions: {
        input: path.join(embedDir, 'main.ts'),
        output: {
          format: 'iife',
          name: 'CSSPickerInspector',
          entryFileNames: 'inspector.iife.js',
        },
      },
    },
  });
};

const main = async () => {
  const css = await buildCss();
  await buildInspector(css);
  if (!existsSync(outFile)) {
    throw new Error(`embed bundle not found: ${outFile}`);
  }
  const bytes = statSync(outFile).size;
  const cssBytes = Buffer.byteLength(css, 'utf8');
  if (bytes === 0) {
    throw new Error('embed bundle is empty');
  }
  console.log(`[build-embed] inspector.iife.js: ${bytes} bytes (css: ${cssBytes})`);
  if (bytes >= SIZE_LIMIT_BYTES) {
    console.error(`[build-embed] bundle exceeds size limit: ${bytes} >= ${SIZE_LIMIT_BYTES} bytes`);
    process.exit(1);
  }
};

main().catch((error) => {
  console.error(`[build-embed] failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
