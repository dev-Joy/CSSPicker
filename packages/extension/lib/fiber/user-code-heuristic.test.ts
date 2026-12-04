import { describe, expect, it } from 'vitest';
import { isLibraryPath } from './user-code-heuristic';

describe('isLibraryPath', () => {
  it.each([
    '/repo/node_modules/@mui/material/Button/Button.js',
    'C:\\repo\\node_modules\\antd\\es\\button.js',
    'http://localhost:5173/node_modules/.vite/deps/react-dom_client.js',
    'http://localhost:3000/_next/static/chunks/webpack-abc.js',
    'http://localhost:3000/_next/static/chunks/node_modules_next_dist_compiled_react-dom_1f56dc._.js',
  ])('treats %s as library', (file) => {
    expect(isLibraryPath(file)).toBe(true);
  });

  it.each([
    '',
    '/repo/src/App.tsx',
    'http://localhost:5173/src/App.tsx?t=1',
    'http://localhost:5173/@fs/C:/repo/packages/ui/src/Button.tsx',
    'webpack-internal:///(app-pages-browser)/./src/app/page.tsx',
    'http://localhost:3000/_next/static/chunks/app/page.js',
  ])('treats %s as user code', (file) => {
    expect(isLibraryPath(file)).toBe(false);
  });
});
