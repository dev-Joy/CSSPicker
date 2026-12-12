import { defineConfig } from '@playwright/test';
import baseConfig, { type E2ECustomOptions } from './playwright.config';

const CORE_PROJECTS = new Set([
  'shadcn',
  'next-turbopack',
  'next-webpack',
  'isolation',
  'path-normalization',
  'mui',
]);

// pnpm test:e2e:core — 2단계 선행 Fixture 2종(+MUI·Next Turbopack/Webpack) 코어 시나리오만 실행한다.
export default defineConfig<E2ECustomOptions>({
  ...baseConfig,
  projects: (baseConfig.projects ?? []).filter(
    (project) => project.name !== undefined && CORE_PROJECTS.has(project.name),
  ),
});
