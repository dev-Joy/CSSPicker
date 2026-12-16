import { access } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { repoRoot, extensionPath } from './support/paths';
import { findStaleArtifacts, formatStaleReport } from './support/build-freshness';
import type { FreshnessTarget } from './support/build-freshness';

const extensionPkg = join(repoRoot, 'packages/extension');

const REQUIRED = [
  { path: join(repoRoot, 'packages/shared/dist/index.js'), build: 'pnpm build' },
  { path: join(repoRoot, 'packages/daemon/dist/bin.js'), build: 'pnpm build' },
  { path: join(repoRoot, 'packages/mcp-server/dist/index.js'), build: 'pnpm build' },
  { path: join(extensionPkg, 'dist/inspector.iife.js'), build: 'pnpm --filter @csspicker/extension build' },
  { path: join(extensionPath, 'manifest.json'), build: 'pnpm --filter @csspicker/extension build' },
  { path: join(extensionPath, 'background.js'), build: 'pnpm --filter @csspicker/extension build' },
];

const REQUIRED_FIXTURES = [
  'examples/vite-react19-shadcn-tw4',
  'examples/next16-react19-antd5',
  'examples/vite-react18-mui-v5',
  'examples/tanstack-start-react19-vite8',
  'examples/monorepo-pnpm-app',
].flatMap((dir) => [
  { path: join(repoRoot, dir, 'package.json'), setup: 'pnpm e2e:setup' },
  { path: join(repoRoot, dir, 'pnpm-lock.yaml'), setup: 'pnpm e2e:setup' },
  { path: join(repoRoot, dir, 'node_modules'), setup: 'pnpm e2e:setup' },
]);

const NODE_PACKAGE_CONFIGS = ['tsconfig.json', 'tsconfig.build.json', 'package.json'];

const isWithin = (dir: string, path: string): boolean => path === dir || path.startsWith(dir + sep);

// 입력 제외 규칙은 패키지 tsconfig.build.json exclude(src/**/*.test.ts, src/testing/**)와 동일하다.
const nodePackageTarget = (name: string, artifact: string): FreshnessTarget => {
  const pkg = join(repoRoot, 'packages', name);
  return {
    label: name,
    artifacts: [join(pkg, artifact)],
    inputs: [join(pkg, 'src'), ...NODE_PACKAGE_CONFIGS.map((config) => join(pkg, config))],
    exclude: (path) => path.endsWith('.test.ts') || isWithin(join(pkg, 'src', 'testing'), path),
    build: 'pnpm build',
  };
};

const NODE_TARGETS: FreshnessTarget[] = [
  nodePackageTarget('shared', 'dist/index.js'),
  nodePackageTarget('daemon', 'dist/bin.js'),
  nodePackageTarget('mcp-server', 'dist/index.js'),
];

const EXTENSION_TARGET: FreshnessTarget = {
  label: 'extension',
  artifacts: [
    join(extensionPath, 'manifest.json'),
    join(extensionPath, 'background.js'),
    join(extensionPkg, 'dist/inspector.iife.js'),
  ],
  inputs: [
    ...[
      'entrypoints',
      'lib',
      'components',
      'embed',
      'scripts/build-embed.mjs',
      'wxt.config.ts',
      'package.json',
      'tsconfig.json',
    ].map((entry) => join(extensionPkg, entry)),
    join(repoRoot, 'packages/shared/dist/index.js'),
  ],
  exclude: (path) => path.endsWith('.test.ts') || path.endsWith('.test.tsx'),
  build: 'pnpm --filter @csspicker/extension build',
};

/**
 * E2E 는 제품 코드를 자동 빌드하지 않는다(spec §6.2.3). 필수 산출물이 없으면 정확한 빌드 명령으로 실패한다.
 * 산출물 mtime이 빌드 입력보다 오래되면 같은 방식으로 실패한다(최신성 preflight).
 */
export default async function globalSetup(): Promise<void> {
  const missing: Array<{ path: string; build?: string; setup?: string }> = [];
  for (const entry of [...REQUIRED, ...REQUIRED_FIXTURES]) {
    try {
      await access(entry.path);
    } catch {
      missing.push(entry);
    }
  }
  if (missing.length > 0) {
    const details = missing
      .map((entry) =>
        entry.setup === undefined
          ? `- ${entry.path}\n  build: ${entry.build}`
          : `- ${entry.path}\n  setup: ${entry.setup}`,
      )
      .join('\n');
    throw new Error(
      `CSSPicker E2E prerequisites are missing. Prepare the workspace first:\n${details}\n\n` +
        'Setup order: pnpm install → pnpm e2e:setup → pnpm e2e:install → pnpm build',
    );
  }
  const extensionOverridden = (process.env.CSSPICKER_E2E_EXTENSION_PATH ?? '').trim() !== '';
  if (extensionOverridden) {
    console.warn('[e2e] extension freshness check skipped (CSSPICKER_E2E_EXTENSION_PATH set)');
  }
  const stale = await findStaleArtifacts(
    extensionOverridden ? NODE_TARGETS : [...NODE_TARGETS, EXTENSION_TARGET],
  );
  if (stale.length > 0) {
    throw new Error(formatStaleReport(stale, repoRoot));
  }
}
