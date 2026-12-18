import { chmod, copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

// INT-20261215-140847 — csspicker CLI 단일 번들 빌드.
// dist/bin.js(<500KB, ws 등 런타임 번들) + dist/daemon.js + dist/mcp.js + dist/inspector.iife.js 복사.

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(packageRoot, '..', '..');
const distDir = path.join(packageRoot, 'dist');
const sharedIndex = path.resolve(repoRoot, 'packages', 'shared', 'src', 'index.ts');
const embedBundle = path.join(repoRoot, 'packages', 'embed', 'dist', 'inspector.iife.js');
const cliEntry = path.join(packageRoot, 'src', 'bin.ts');
const daemonEntry = path.join(repoRoot, 'packages', 'daemon', 'src', 'bin.ts');
const mcpEntry = path.resolve(repoRoot, 'packages', 'mcp-server', 'src', 'index.ts');
const SIZE_LIMIT_BYTES = 500 * 1024;
// SidePanel 기능 이관·스타일 요청/인라인 프리뷰 기능 추가로 inspector 번들이 증가해 별도 상한(600KiB)을 둔다.
const INSPECTOR_SIZE_LIMIT_BYTES = 600 * 1024;

const exists = async (filePath) => {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
};

const bundleNodeEntry = async (entry, fileName, define = {}) => {
  await build({
    configFile: false,
    root: packageRoot,
    logLevel: 'warn',
    define,
    resolve: {
      alias: [
        {
          find: /^@csspicker\/shared$/,
          replacement: sharedIndex,
        },
      ],
    },
    ssr: {
      noExternal: true,
    },
    build: {
      ssr: entry,
      outDir: distDir,
      emptyOutDir: false,
      target: 'node22',
      minify: true,
      sourcemap: false,
      rollupOptions: {
        output: {
          format: 'es',
          entryFileNames: fileName,
        },
      },
    },
  });
};

const ensureShebang = async (filePath) => {
  const raw = await readFile(filePath, 'utf8');
  if (!raw.startsWith('#!')) {
    await writeFile(filePath, `#!/usr/bin/env node\n${raw}`, 'utf8');
  }
  await chmod(filePath, 0o755);
};

const main = async () => {
  if (!(await exists(embedBundle))) {
    throw new Error(
      `inspector bundle not found: ${embedBundle}\nRun "pnpm --filter @csspicker/embed build" first.`,
    );
  }
  const rootPackageRaw = JSON.parse(await readFile(path.join(repoRoot, 'package.json'), 'utf8'));
  const rootVersion = rootPackageRaw.version;
  if (typeof rootVersion !== 'string' || rootVersion.length === 0) {
    throw new Error('root package.json version is missing');
  }

  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  await bundleNodeEntry(cliEntry, 'bin.js');
  const binPath = path.join(distDir, 'bin.js');
  await ensureShebang(binPath);

  await bundleNodeEntry(daemonEntry, 'daemon.js');
  await bundleNodeEntry(mcpEntry, 'mcp.js', {
    __CSSPICKER_VERSION__: JSON.stringify(rootVersion),
  });
  const mcpPath = path.join(distDir, 'mcp.js');
  await ensureShebang(mcpPath);
  await copyFile(embedBundle, path.join(distDir, 'inspector.iife.js'));

  const [binStat, daemonStat, mcpStat, inspectorStat] = await Promise.all([
    stat(binPath),
    stat(path.join(distDir, 'daemon.js')),
    stat(mcpPath),
    stat(path.join(distDir, 'inspector.iife.js')),
  ]);
  console.log(`[csspicker:build] bin.js: ${binStat.size} bytes`);
  console.log(`[csspicker:build] daemon.js: ${daemonStat.size} bytes`);
  console.log(`[csspicker:build] mcp.js: ${mcpStat.size} bytes`);
  console.log(`[csspicker:build] inspector.iife.js: ${inspectorStat.size} bytes`);
  if (binStat.size >= SIZE_LIMIT_BYTES) {
    throw new Error(
      `CLI bundle bin.js is ${binStat.size} bytes, exceeding the ${SIZE_LIMIT_BYTES} byte limit`,
    );
  }
  if (inspectorStat.size >= INSPECTOR_SIZE_LIMIT_BYTES) {
    throw new Error(
      `inspector bundle inspector.iife.js is ${inspectorStat.size} bytes, exceeding the ${INSPECTOR_SIZE_LIMIT_BYTES} byte limit`,
    );
  }
};

await main();
