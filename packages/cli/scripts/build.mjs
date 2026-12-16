import { chmod, copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

// INT-20261215-140847 — csspicker CLI 단일 번들 빌드.
// dist/bin.js(<500KB, ws 등 런타임 번들) + dist/daemon.js(데몬 번들) + dist/inspector.iife.js 복사.

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(packageRoot, '..', '..');
const distDir = path.join(packageRoot, 'dist');
const sharedIndex = path.resolve(repoRoot, 'packages', 'shared', 'src', 'index.ts');
const extensionBundle = path.join(repoRoot, 'packages', 'extension', 'dist', 'inspector.iife.js');
const cliEntry = path.join(packageRoot, 'src', 'bin.ts');
const daemonEntry = path.join(repoRoot, 'packages', 'daemon', 'src', 'bin.ts');
const SIZE_LIMIT_BYTES = 500 * 1024;

const exists = async (filePath) => {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
};

const bundleNodeEntry = async (entry, fileName) => {
  await build({
    configFile: false,
    root: packageRoot,
    logLevel: 'warn',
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

const main = async () => {
  if (!(await exists(extensionBundle))) {
    throw new Error(
      `inspector bundle not found: ${extensionBundle}\nRun "pnpm --filter @csspicker/extension build" first.`,
    );
  }
  await rm(distDir, { recursive: true, force: true });
  await mkdir(distDir, { recursive: true });

  await bundleNodeEntry(cliEntry, 'bin.js');
  const binPath = path.join(distDir, 'bin.js');
  const rawBin = await readFile(binPath, 'utf8');
  if (!rawBin.startsWith('#!')) {
    await writeFile(binPath, `#!/usr/bin/env node\n${rawBin}`, 'utf8');
  }
  await chmod(binPath, 0o755);

  await bundleNodeEntry(daemonEntry, 'daemon.js');
  await copyFile(extensionBundle, path.join(distDir, 'inspector.iife.js'));

  const [binStat, daemonStat, inspectorStat] = await Promise.all([
    stat(binPath),
    stat(path.join(distDir, 'daemon.js')),
    stat(path.join(distDir, 'inspector.iife.js')),
  ]);
  console.log(`[csspicker:build] bin.js: ${binStat.size} bytes`);
  console.log(`[csspicker:build] daemon.js: ${daemonStat.size} bytes`);
  console.log(`[csspicker:build] inspector.iife.js: ${inspectorStat.size} bytes`);
  if (binStat.size >= SIZE_LIMIT_BYTES) {
    throw new Error(
      `CLI bundle bin.js is ${binStat.size} bytes, exceeding the ${SIZE_LIMIT_BYTES} byte limit`,
    );
  }
};

await main();
