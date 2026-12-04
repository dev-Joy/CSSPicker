import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nodeFsDeps } from '../fs-deps.js';
import { createProjectTree, type ProjectTree } from '../testing/project-tree.js';
import {
  canonicalizeWslUnc,
  isWithinRoot,
  parsePnpmWorkspacePackages,
  readWorkspacePackageDirs,
  resolveCandidates,
} from './path-candidates.js';

describe('resolveCandidates (spec §6.6.2-4·5)', () => {
  let tree: ProjectTree;
  beforeEach(() => {
    tree = createProjectTree();
  });
  afterEach(() => tree.remove());

  it('resolves a project-relative path under projectRoot', () => {
    expect(
      resolveCandidates({ path: 'src/App.tsx', kind: 'project-relative' }, tree.root, nodeFsDeps),
    ).toEqual([tree.files.appTsx]);
  });

  it('falls back to workspace package roots and returns every match (no guessing)', () => {
    expect(
      resolveCandidates(
        { path: 'src/app/page.tsx', kind: 'project-relative' },
        tree.root,
        nodeFsDeps,
      ),
    ).toEqual([tree.files.webPage]);
    const both = resolveCandidates(
      { path: 'src/components/Button.tsx', kind: 'project-relative' },
      tree.root,
      nodeFsDeps,
    );
    expect(both.sort()).toEqual([tree.files.uiButton, tree.files.webButton].sort());
  });

  it('allows a pnpm workspace symlink (realpath inside projectRoot)', () => {
    const viaSymlink = join(
      tree.root,
      'node_modules',
      '@scope',
      'ui',
      'src',
      'components',
      'Button.tsx',
    );
    expect(
      resolveCandidates({ path: viaSymlink, kind: 'abs-posix' }, tree.root, nodeFsDeps),
    ).toEqual([tree.files.uiButton]);
  });

  it('blocks ../ escapes and external symlinks', () => {
    expect(
      resolveCandidates(
        { path: '../outside/secret.tsx', kind: 'project-relative' },
        tree.root,
        nodeFsDeps,
      ),
    ).toEqual([]);
    expect(
      resolveCandidates(
        { path: 'linked-outside/secret.tsx', kind: 'project-relative' },
        tree.root,
        nodeFsDeps,
      ),
    ).toEqual([]);
    expect(
      resolveCandidates(
        { path: tree.files.outsideSecret, kind: 'abs-posix' },
        tree.root,
        nodeFsDeps,
      ),
    ).toEqual([]);
  });

  it('keeps real node_modules files as candidates (protected-area is judged later)', () => {
    expect(
      resolveCandidates(
        { path: 'node_modules/lib/index.js', kind: 'project-relative' },
        tree.root,
        nodeFsDeps,
      ),
    ).toEqual([tree.files.nodeModulesLib]);
  });

  it('returns [] for missing files, directories and a relative projectRoot', () => {
    expect(
      resolveCandidates(
        { path: 'src/Missing.tsx', kind: 'project-relative' },
        tree.root,
        nodeFsDeps,
      ),
    ).toEqual([]);
    expect(
      resolveCandidates({ path: 'src', kind: 'project-relative' }, tree.root, nodeFsDeps),
    ).toEqual([]);
    expect(
      resolveCandidates({ path: 'src/App.tsx', kind: 'project-relative' }, 'monorepo', nodeFsDeps),
    ).toEqual([]);
  });

  it('reads workspace package dirs from pnpm-workspace.yaml', () => {
    expect(readWorkspacePackageDirs(tree.root, nodeFsDeps).sort()).toEqual(
      [join(tree.root, 'apps', 'web'), join(tree.root, 'packages', 'ui')].sort(),
    );
    expect(readWorkspacePackageDirs('relative', nodeFsDeps)).toEqual([]);
  });
});

describe('parsePnpmWorkspacePackages', () => {
  it('parses quoted, commented and negated entries only under packages:', () => {
    const yaml = [
      '# comment',
      'packages:',
      "  - 'apps/*'",
      '  - "packages/*" # libs',
      '  - tools',
      "  - '!**/test/**'",
      'catalog:',
      '  - not-a-package',
    ].join('\n');
    expect(parsePnpmWorkspacePackages(yaml)).toEqual([
      'apps/*',
      'packages/*',
      'tools',
      '!**/test/**',
    ]);
  });
});

describe('isWithinRoot', () => {
  it('compares realpath strings with prefix look-alike protection', () => {
    expect(isWithinRoot('/a/b/c.ts', '/a/b')).toBe(true);
    expect(isWithinRoot('/a/b', '/a/b/')).toBe(true);
    expect(isWithinRoot('/a/bc/c.ts', '/a/b')).toBe(false);
    expect(isWithinRoot('c:\\Work\\app\\a.ts', 'C:/Work/app')).toBe(true);
  });
});

describe('WSL UNC host prefixes (\\\\wsl$\\ vs \\\\wsl.localhost\\)', () => {
  it('canonicalizes wsl.localhost to wsl$ only for the UNC host segment', () => {
    expect(canonicalizeWslUnc('\\\\wsl.localhost\\Ubuntu\\home')).toBe('\\\\wsl$\\Ubuntu\\home');
    expect(canonicalizeWslUnc('//WSL.LOCALHOST/Ubuntu/home')).toBe('//wsl$/Ubuntu/home');
    expect(canonicalizeWslUnc('//wsl$/Ubuntu/home')).toBe('//wsl$/Ubuntu/home');
    expect(canonicalizeWslUnc('/home/wsl.localhost/x')).toBe('/home/wsl.localhost/x');
    expect(canonicalizeWslUnc('//wsl.localhostx/Ubuntu')).toBe('//wsl.localhostx/Ubuntu');
  });

  it('treats mixed prefixes as the same share in isWithinRoot', () => {
    const localhostRoot = '\\\\wsl.localhost\\Ubuntu\\home\\dev\\app';
    const dollarRoot = '\\\\wsl$\\Ubuntu\\home\\dev\\app';
    expect(isWithinRoot('//wsl$/Ubuntu/home/dev/app/src/App.tsx', localhostRoot)).toBe(true);
    expect(
      isWithinRoot('\\\\wsl.localhost\\Ubuntu\\home\\dev\\app\\src\\App.tsx', dollarRoot),
    ).toBe(true);
    expect(isWithinRoot('//wsl$/Debian/home/dev/app/src/App.tsx', localhostRoot)).toBe(false);
    expect(isWithinRoot('//wsl$/Ubuntu/home/dev/app2/x.ts', localhostRoot)).toBe(false);
  });
});
