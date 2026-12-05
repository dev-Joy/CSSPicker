import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { repoRoot, extensionPath } from './support/paths';

const REQUIRED = [
  { path: join(repoRoot, 'packages/shared/dist/index.js'), build: 'pnpm build' },
  { path: join(repoRoot, 'packages/daemon/dist/bin.js'), build: 'pnpm build' },
  { path: join(repoRoot, 'packages/mcp-server/dist/index.js'), build: 'pnpm build' },
  { path: join(extensionPath, 'manifest.json'), build: 'pnpm --filter @csspicker/extension build' },
  { path: join(extensionPath, 'background.js'), build: 'pnpm --filter @csspicker/extension build' },
];

const REQUIRED_FIXTURES = [
  'examples/vite-react19-shadcn-tw4',
  'examples/next16-react19-antd5',
  'examples/vite-react18-mui-v5',
  'examples/monorepo-pnpm-app',
].flatMap((dir) => [
  { path: join(repoRoot, dir, 'package.json'), setup: 'pnpm e2e:setup' },
  { path: join(repoRoot, dir, 'pnpm-lock.yaml'), setup: 'pnpm e2e:setup' },
  { path: join(repoRoot, dir, 'node_modules'), setup: 'pnpm e2e:setup' },
]);

/**
 * E2E 는 제품 코드를 자동 빌드하지 않는다(spec §6.2.3). 필수 산출물이 없으면 정확한 빌드 명령으로 실패한다.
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
  if (missing.length === 0) {
    return;
  }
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
