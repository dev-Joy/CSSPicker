import { describe, expect, it } from 'vitest';
import { normalizeBundlerPath } from './bundler-path-normalizer.js';

describe('normalizeBundlerPath (spec §6.6.2 · E-16)', () => {
  it.each([
    [
      '/@fs/C:/Users/dev/app/src/App.tsx?t=1733240000&v=abc#hash',
      { path: 'C:/Users/dev/app/src/App.tsx', kind: 'abs-win' },
    ],
    [
      '/@fs/Users/dev/app/src/App.tsx?v=1',
      { path: '/Users/dev/app/src/App.tsx', kind: 'abs-posix' },
    ],
    [
      'webpack-internal:///(app-pages-browser)/./src/app/page.tsx?rsc=1',
      { path: 'src/app/page.tsx', kind: 'project-relative' },
    ],
    [
      'webpack-internal:///./src/components/Card.tsx',
      { path: 'src/components/Card.tsx', kind: 'project-relative' },
    ],
    [
      'webpack://_N_E/./src/components/Button.tsx',
      { path: 'src/components/Button.tsx', kind: 'project-relative' },
    ],
    [
      'webpack://_N_E/src/components/Button.tsx',
      { path: 'src/components/Button.tsx', kind: 'project-relative' },
    ],
    ['webpack://my-app/./src/a.tsx', { path: 'src/a.tsx', kind: 'project-relative' }],
    [
      '[project]/apps/web/src/app/page.tsx',
      { path: 'apps/web/src/app/page.tsx', kind: 'project-relative' },
    ],
    ['turbopack://[project]/app/widget.tsx', { path: 'app/widget.tsx', kind: 'project-relative' }],
    [
      'about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4',
      { path: 'app/server-shell.tsx', kind: 'project-relative' },
    ],
    [
      'rsc://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4',
      { path: 'app/server-shell.tsx', kind: 'project-relative' },
    ],
    [
      'about://React/Server/rsc://React/Server/webpack-internal:///(rsc)/./app/x.tsx',
      { path: 'app/x.tsx', kind: 'project-relative' },
    ],
    ['http://localhost:5173/src/App.tsx?t=123', { path: 'src/App.tsx', kind: 'project-relative' }],
    [
      'http://127.0.0.1:5173/@fs/Users/dev/My%20App/src/App.tsx',
      { path: '/Users/dev/My App/src/App.tsx', kind: 'abs-posix' },
    ],
    [
      'file:///Users/dev/My%20App/src/App.tsx',
      { path: '/Users/dev/My App/src/App.tsx', kind: 'abs-posix' },
    ],
    [
      'file:///c:/Users/dev/app/src/App.tsx',
      { path: 'C:/Users/dev/app/src/App.tsx', kind: 'abs-win' },
    ],
    [
      'c:\\Users\\dev\\app\\src\\App.tsx',
      { path: 'C:/Users/dev/app/src/App.tsx', kind: 'abs-win' },
    ],
    ['C:/Users\\dev/app//src\\App.tsx', { path: 'C:/Users/dev/app/src/App.tsx', kind: 'abs-win' }],
    [
      '\\\\wsl$\\Ubuntu\\home\\dev\\app\\src\\App.tsx',
      { path: '//wsl$/Ubuntu/home/dev/app/src/App.tsx', kind: 'unc' },
    ],
    ['./src\\App.tsx', { path: 'src/App.tsx', kind: 'project-relative' }],
    ['../outside/App.tsx', { path: '../outside/App.tsx', kind: 'project-relative' }],
  ])('%s', (raw, expected) => {
    expect(normalizeBundlerPath(raw)).toEqual(expected);
  });

  it('returns null for empty input and bundle output URLs', () => {
    expect(normalizeBundlerPath('')).toBeNull();
    expect(normalizeBundlerPath('   ')).toBeNull();
    expect(
      normalizeBundlerPath('http://localhost:3000/_next/static/chunks/app/page.js'),
    ).toBeNull();
    expect(normalizeBundlerPath('http://localhost:3000/')).toBeNull();
    expect(
      normalizeBundlerPath('about://React/Server/file:///workspace/app/.next/server/chunk.js'),
    ).toBeNull();
    expect(normalizeBundlerPath('file:///workspace/app/.next/server/chunk.js')).toBeNull();
    expect(
      normalizeBundlerPath('rsc://React/Server/file:///workspace/app/.next/server/chunk.js'),
    ).toBeNull();
  });
});
