#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// FR-01/X-07 — 예시 Fixture 는 루트 워크스페이스와 분리 설치한다.
// 단일 앱 4종은 --ignore-workspace, monorepo 는 자체 pnpm-workspace.yaml 로 설치한다.
const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..', '..');
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

const targets = [
  { dir: 'examples/vite-react19-shadcn-tw4', args: ['install', '--ignore-workspace'] },
  { dir: 'examples/next16-react19-antd5', args: ['install', '--ignore-workspace'] },
  { dir: 'examples/vite-react18-mui-v5', args: ['install', '--ignore-workspace'] },
  { dir: 'examples/tanstack-start-react19-vite8', args: ['install', '--ignore-workspace'] },
  { dir: 'examples/monorepo-pnpm-app', args: ['install'] },
];

for (const target of targets) {
  const cwd = join(repoRoot, target.dir);
  if (!existsSync(join(cwd, 'package.json'))) {
    console.error(`[e2e:setup] missing fixture package.json: ${cwd}`);
    process.exit(1);
  }
  console.log(`[e2e:setup] ${pnpm} ${target.args.join(' ')} (cwd: ${target.dir})`);
  const result = spawnSync(pnpm, target.args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  if (result.status !== 0) {
    console.error(`[e2e:setup] failed in ${target.dir} (exit ${result.status ?? 'unknown'})`);
    process.exit(result.status ?? 1);
  }
}

console.log('[e2e:setup] all fixtures installed');
