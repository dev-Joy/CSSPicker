import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import type { FixtureName, NextMode } from './fixtures/fixture-registry';
import type { PairingMode } from './fixtures/stack';

export type E2ECustomOptions = {
  fixtureName?: FixtureName;
  nextMode?: NextMode;
  pairingMode?: PairingMode;
};

// E2E 전체 스위트(spec §6.2). 코어 실행은 playwright.core.config.ts 가 이 설정을 상속한다.
// trace off: 코어 페어링 주입값이 산출물에 남지 않도록 한다(X-13). 산출물은 e2e/.artifacts 에만 둔다.
export default defineConfig<E2ECustomOptions>({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  outputDir: fileURLToPath(new URL('./.artifacts', import.meta.url)),
  globalSetup: './global-setup.ts',
  reporter: [['list']],
  use: {
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'shadcn',
      use: { fixtureName: 'vite-react19-shadcn-tw4' },
      testMatch: [
        '**/driver.pipeline.spec.ts',
        '**/driver.resolution.spec.ts',
        '**/read-only.spec.ts',
        '**/domirror-gaps.spec.ts',
        '**/agent-preview.spec.ts',
        '**/dom-move.spec.ts',
        '**/fixture-smoke.spec.ts',
      ],
    },
    {
      name: 'next-turbopack',
      use: { fixtureName: 'next16-react19-antd5', nextMode: 'turbopack' },
      testMatch: ['**/driver.pipeline.spec.ts', '**/driver.resolution.spec.ts', '**/fixture-smoke.spec.ts'],
      timeout: 180_000,
    },
    {
      name: 'next-webpack',
      use: { fixtureName: 'next16-react19-antd5', nextMode: 'webpack' },
      testMatch: ['**/driver.pipeline.spec.ts', '**/driver.resolution.spec.ts', '**/fixture-smoke.spec.ts'],
      timeout: 180_000,
    },
    {
      name: 'isolation',
      testMatch: ['**/isolation.spec.ts'],
    },
    {
      name: 'path-normalization',
      testMatch: ['**/path-normalization.spec.ts'],
    },
    {
      name: 'mui',
      use: { fixtureName: 'vite-react18-mui-v5' },
      testMatch: ['**/mui-portal.spec.ts', '**/fixture-smoke.spec.ts'],
    },
    {
      name: 'monorepo',
      use: { fixtureName: 'monorepo-pnpm-app' },
      testMatch: ['**/symlink.spec.ts', '**/fixture-smoke.spec.ts'],
    },
    {
      name: 'tanstack-start',
      use: { fixtureName: 'tanstack-start-react19-vite8' },
      testMatch: ['**/tanstack-resolution.spec.ts', '**/fixture-smoke.spec.ts'],
    },
    {
      name: 'ui-shadcn',
      use: { fixtureName: 'vite-react19-shadcn-tw4', pairingMode: 'code' },
      testMatch: ['**/ui/**/*.spec.ts'],
      timeout: 180_000,
    },
    {
      name: 'single-html',
      use: { fixtureName: 'single-html-static', pairingMode: 'code' },
      testMatch: ['**/single-html/**/*.spec.ts'],
      timeout: 180_000,
    },
  ],
});
