import { describe, expect, it } from 'vitest';
import { patchViteConfigSource } from './init.js';
import {
  LOOPBACK_DEV_HOSTS,
  checkDevEnvironment,
  formatEnvironmentFailure,
  isLoopbackDevHost,
} from './environment.js';

const VITE_SOURCE = 'export default { plugins: [] };\n';

describe('isLoopbackDevHost', () => {
  it('accepts only localhost, 127.0.0.1 and [::1] (case-insensitive)', () => {
    expect(LOOPBACK_DEV_HOSTS).toEqual(['localhost', '127.0.0.1', '[::1]']);
    expect(isLoopbackDevHost('localhost')).toBe(true);
    expect(isLoopbackDevHost('LOCALHOST')).toBe(true);
    expect(isLoopbackDevHost('127.0.0.1')).toBe(true);
    expect(isLoopbackDevHost('[::1]')).toBe(true);
    expect(isLoopbackDevHost('0.0.0.0')).toBe(false);
    expect(isLoopbackDevHost('192.168.0.10')).toBe(false);
    expect(isLoopbackDevHost('example.com')).toBe(false);
  });
});

describe('checkDevEnvironment', () => {
  it('passes for localhost, non-production NODE_ENV and a patchable Vite config', () => {
    const result = checkDevEnvironment({
      env: { NODE_ENV: 'development' },
      targetDir: '/tmp/app',
      hasViteConfig: true,
      viteSource: VITE_SOURCE,
      plannedUrl: 'http://localhost:5173/',
    });
    expect(result.ok).toBe(true);
    expect(result.conditions.map((condition) => [condition.id, condition.passed])).toEqual([
      ['dev-host', true],
      ['node-env', true],
      ['vite-serve', true],
    ]);
    expect(result.environment).toEqual(
      expect.arrayContaining([
        { label: 'NODE_ENV', value: 'development' },
        { label: 'host', value: 'localhost' },
      ]),
    );
  });

  it('passes for every loopback host and an already applied serve plugin', () => {
    const patched = patchViteConfigSource(VITE_SOURCE).source;
    for (const url of ['http://localhost:5173/', 'http://127.0.0.1:3000/', 'http://[::1]:5173/']) {
      const result = checkDevEnvironment({
        env: {},
        targetDir: '/tmp/app',
        hasViteConfig: true,
        viteSource: patched,
        plannedUrl: url,
      });
      expect(result.ok, url).toBe(true);
    }
  });

  it('fails when the dev host is not loopback', () => {
    const result = checkDevEnvironment({
      env: {},
      targetDir: '/tmp/app',
      hasViteConfig: false,
      plannedUrl: 'http://0.0.0.0:5173/',
    });
    expect(result.ok).toBe(false);
    const host = result.conditions.find((condition) => condition.id === 'dev-host');
    expect(host?.passed).toBe(false);
  });

  it('fails when NODE_ENV is production', () => {
    const result = checkDevEnvironment({
      env: { NODE_ENV: 'production' },
      targetDir: '/tmp/app',
      hasViteConfig: false,
      plannedUrl: 'http://localhost:5173/',
    });
    expect(result.ok).toBe(false);
    expect(result.conditions.find((condition) => condition.id === 'node-env')?.passed).toBe(false);
  });

  it('fails when the Vite config is not a supported serve target', () => {
    const result = checkDevEnvironment({
      env: {},
      targetDir: '/tmp/app',
      hasViteConfig: true,
      viteSource: 'export default defineConfig(({ mode }) => createConfig(mode));\n',
      plannedUrl: 'http://localhost:5173/',
    });
    expect(result.ok).toBe(false);
    const vite = result.conditions.find((condition) => condition.id === 'vite-serve');
    expect(vite?.passed).toBe(false);
    expect(vite?.detail).toContain('Vite config is not a supported serve target');
  });

  it('treats generic dev (no Vite config) as n/a and passing', () => {
    const result = checkDevEnvironment({
      env: {},
      targetDir: '/tmp/app',
      hasViteConfig: false,
      plannedUrl: 'http://localhost:3000/',
    });
    expect(result.ok).toBe(true);
    const vite = result.conditions.find((condition) => condition.id === 'vite-serve');
    expect(vite?.passed).toBe(true);
    expect(vite?.detail).toBe('n/a (generic dev)');
  });

  it('formats only failed conditions for stderr', () => {
    const text = formatEnvironmentFailure([
      { id: 'dev-host', label: 'Dev URL host', passed: true, detail: 'ok' },
      {
        id: 'node-env',
        label: 'NODE_ENV',
        passed: false,
        detail: 'NODE_ENV must not be production',
      },
    ]);
    expect(text).toBe(
      '[csspicker] Environment check failed:\n- node-env: NODE_ENV must not be production\n',
    );
  });
});
