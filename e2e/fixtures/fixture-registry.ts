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

// 기동 스크립트는 cwd 기준 절대경로로 넘긴다 — Windows 데몬은 리스너 CommandLine 의 절대경로
// `\node_modules\` 앞부분으로 루트를 도출하므로 상대경로면 미해결(INT-20261217-193005).
const viteArgs = (cwd: string, port: number): string[] => [
  join(cwd, 'node_modules', 'vite', 'bin', 'vite.js'),
  '--host',
  '127.0.0.1',
  '--port',
  String(port),
  '--strictPort',
];

const nextArgs = (cwd: string, port: number, nextMode: NextMode): string[] => [
  join(cwd, 'node_modules', 'next', 'dist', 'bin', 'next'),
  'dev',
  '--hostname',
  '127.0.0.1',
  '--port',
  String(port),
  ...(nextMode === 'webpack' ? ['--webpack'] : []),
];

const VITE_REACT19_CWD = join(repoRoot, 'examples/vite-react19-shadcn-tw4');
const NEXT16_CWD = join(repoRoot, 'examples/next16-react19-antd5');
const VITE_REACT18_CWD = join(repoRoot, 'examples/vite-react18-mui-v5');
const TANSTACK_CWD = join(repoRoot, 'examples/tanstack-start-react19-vite8');
const MONOREPO_WEB_CWD = join(repoRoot, 'examples/monorepo-pnpm-app/apps/web');

export const FIXTURES: Record<FixtureName, FixtureEntry> = {
  'vite-react19-shadcn-tw4': {
    dir: 'examples/vite-react19-shadcn-tw4',
    cwd: VITE_REACT19_CWD,
    program: 'node',
    args: (port) => viteArgs(VITE_REACT19_CWD, port),
    readyTimeoutMs: 45_000,
  },
  'next16-react19-antd5': {
    dir: 'examples/next16-react19-antd5',
    cwd: NEXT16_CWD,
    program: 'node',
    args: (port, nextMode) => nextArgs(NEXT16_CWD, port, nextMode),
    readyTimeoutMs: 120_000,
  },
  'vite-react18-mui-v5': {
    dir: 'examples/vite-react18-mui-v5',
    cwd: VITE_REACT18_CWD,
    program: 'node',
    args: (port) => viteArgs(VITE_REACT18_CWD, port),
    readyTimeoutMs: 45_000,
  },
  'tanstack-start-react19-vite8': {
    dir: 'examples/tanstack-start-react19-vite8',
    cwd: TANSTACK_CWD,
    program: 'node',
    args: (port) => viteArgs(TANSTACK_CWD, port),
    readyTimeoutMs: 45_000,
  },
  'monorepo-pnpm-app': {
    dir: 'examples/monorepo-pnpm-app',
    cwd: MONOREPO_WEB_CWD,
    program: 'node',
    args: (port) => viteArgs(MONOREPO_WEB_CWD, port),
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
