import { describe, expect, it } from 'vitest';
import { isProtectedArea } from './protected-area.js';

describe('isProtectedArea', () => {
  const root = '/work/monorepo';

  it('treats pnpm workspace symlink realpath inside project as user code', () => {
    // node_modules/@scope/ui → packages/ui (realpath 결과)
    expect(isProtectedArea('/work/monorepo/packages/ui/src/Button.tsx', root)).toBe(false);
    expect(isProtectedArea('/work/monorepo/src/App.tsx', `${root}/`)).toBe(false);
    expect(isProtectedArea(root, root)).toBe(false);
  });

  it('protects real node_modules paths', () => {
    expect(
      isProtectedArea(
        '/work/monorepo/node_modules/.pnpm/antd@5/node_modules/antd/es/button.js',
        root,
      ),
    ).toBe(true);
    expect(isProtectedArea('/work/monorepo/packages/ui/node_modules/x/index.js', root)).toBe(true);
  });

  it('protects paths outside the project root (including prefix look-alikes)', () => {
    expect(isProtectedArea('/work/other/src/App.tsx', root)).toBe(true);
    expect(isProtectedArea('/work/monorepo-evil/src/App.tsx', root)).toBe(true);
    expect(isProtectedArea('/tmp/App.tsx', root)).toBe(true);
  });

  it('handles Windows separators and drive letter case', () => {
    expect(isProtectedArea('c:\\work\\app\\src\\App.tsx', 'C:\\work\\app')).toBe(false);
    expect(isProtectedArea('C:/work/app/src/App.tsx', 'c:\\work\\app\\')).toBe(false);
    expect(isProtectedArea('C:\\work\\app\\node_modules\\x\\a.js', 'C:\\work\\app')).toBe(true);
    expect(isProtectedArea('D:\\work\\app\\src\\a.tsx', 'C:\\work\\app')).toBe(true);
  });

  it('treats empty inputs as protected', () => {
    expect(isProtectedArea('', root)).toBe(true);
    expect(isProtectedArea('/work/monorepo/a.ts', '')).toBe(true);
  });
});
