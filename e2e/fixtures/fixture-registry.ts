import { join } from 'node:path';
import { repoRoot } from '../support/paths';

export type FixtureName =
  | 'vite-react19-shadcn-tw4'
  | 'next16-react19-antd5'
  | 'vite-react18-mui-v5'
  | 'tanstack-start-react19-vite8'
  | 'monorepo-pnpm-app'
  | 'single-html-static';

export type NextMode = 'turbopack' | 'webpack';

export type FixtureEntry = {
  /** Fixture 루트(저장소 루트 기준 상대). */
  readonly dir: string;
  /** dev 서버 프로세스 cwd(절대경로). */
  readonly cwd: string;
  readonly program: 'node';
  readonly args: (port: number, nextMode: NextMode) => string[];
  readonly readyTimeoutMs: number;
};

const viteArgs = (port: number): string[] => [
  'node_modules/vite/bin/vite.js',
  '--host',
  '127.0.0.1',
  '--port',
  String(port),
  '--strictPort',
];

const nextArgs = (port: number, nextMode: NextMode): string[] => [
  'node_modules/next/dist/bin/next',
  'dev',
  '--hostname',
  '127.0.0.1',
  '--port',
  String(port),
  ...(nextMode === 'webpack' ? ['--webpack'] : []),
];

export const FIXTURES: Record<FixtureName, FixtureEntry> = {
  'vite-react19-shadcn-tw4': {
    dir: 'examples/vite-react19-shadcn-tw4',
    cwd: join(repoRoot, 'examples/vite-react19-shadcn-tw4'),
    program: 'node',
    args: (port) => viteArgs(port),
    readyTimeoutMs: 45_000,
  },
  'next16-react19-antd5': {
    dir: 'examples/next16-react19-antd5',
    cwd: join(repoRoot, 'examples/next16-react19-antd5'),
    program: 'node',
    args: (port, nextMode) => nextArgs(port, nextMode),
    readyTimeoutMs: 120_000,
  },
  'vite-react18-mui-v5': {
    dir: 'examples/vite-react18-mui-v5',
    cwd: join(repoRoot, 'examples/vite-react18-mui-v5'),
    program: 'node',
    args: (port) => viteArgs(port),
    readyTimeoutMs: 45_000,
  },
  'tanstack-start-react19-vite8': {
    dir: 'examples/tanstack-start-react19-vite8',
    cwd: join(repoRoot, 'examples/tanstack-start-react19-vite8'),
    program: 'node',
    args: (port) => viteArgs(port),
    readyTimeoutMs: 45_000,
  },
  'monorepo-pnpm-app': {
    dir: 'examples/monorepo-pnpm-app',
    cwd: join(repoRoot, 'examples/monorepo-pnpm-app/apps/web'),
    program: 'node',
    args: (port) => viteArgs(port),
    readyTimeoutMs: 45_000,
  },
  // INT-20261211-140648 — 비React 단일 HTML(정적 서버, 설치 불필요).
  'single-html-static': {
    dir: 'examples/single-html-static',
    cwd: join(repoRoot, 'examples/single-html-static'),
    program: 'node',
    args: (port) => [
      join(repoRoot, 'e2e/scripts/serve-static.mjs'),
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
    ],
    readyTimeoutMs: 10_000,
  },
};

export const fixtureRoot = (name: FixtureName): string => join(repoRoot, FIXTURES[name].dir);
