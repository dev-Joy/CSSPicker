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
    expect(isWithinRoot('/proj-evil/a.ts', '/proj')).toBe(false);
    expect(isWithinRoot('c:\\Work\\app\\a.ts', 'C:/Work/app')).toBe(true);
  });

  it('normalizes Windows drive case, root boundaries, and prefix look-alikes (NFR-7 · E-9)', () => {
    expect(isWithinRoot('c:\\repo\\src\\App.tsx', 'C:\\Repo')).toBe(true);
    expect(isWithinRoot('c:\\repo-evil\\a.ts', 'C:\\Repo')).toBe(false);
    expect(isWithinRoot('c:/', 'C:\\')).toBe(true);
    expect(isWithinRoot('c:/foo/bar.ts', 'C:\\')).toBe(true);
    expect(isWithinRoot('C:\\Repo\\\\src///App.tsx', 'c:/repo/')).toBe(true);
  });

  it('supports explicit caseInsensitive option for macOS vs Linux semantics (NFR-7)', () => {
    expect(
      isWithinRoot('/Users/Dev/Proj/src/App.tsx', '/users/dev/proj', { caseInsensitive: true }),
    ).toBe(true);
    expect(
      isWithinRoot('/Users/Dev/Proj/src/App.tsx', '/users/dev/proj', { caseInsensitive: false }),
    ).toBe(false);
    expect(
      isWithinRoot('/Users/Dev/Proj/src/App.tsx', '/Users/Dev/Proj', { caseInsensitive: false }),
    ).toBe(true);
  });

  it('normalizes Windows SMB UNC, WSL UNC distro case, and WSL /mnt/<drive> paths (NFR-7)', () => {
    // 비-WSL SMB UNC: 전체 대소문자 무시
    expect(isWithinRoot('\\\\server\\share\\proj\\src\\a.ts', '\\\\SERVER\\Share\\Proj')).toBe(
      true,
    );
    expect(isWithinRoot('\\\\server\\share\\proj-evil\\a.ts', '\\\\SERVER\\Share\\Proj')).toBe(
      false,
    );

    // WSL UNC: 호스트·distro 세그먼트는 대소문자 무시, 내부 Linux 경로는 대소문자 보존
    expect(
      isWithinRoot(
        '\\\\wsl.localhost\\UBUNTU\\home\\dev\\App\\src\\index.ts',
        '\\\\wsl$\\ubuntu\\home\\dev\\App',
      ),
    ).toBe(true);
    expect(
      isWithinRoot(
        '\\\\wsl.localhost\\UBUNTU\\home\\dev\\app\\src\\index.ts',
        '\\\\wsl$\\ubuntu\\home\\dev\\App',
      ),
    ).toBe(false);

    // WSL /mnt/<drive>: Windows 파일시스템이므로 대소문자 무시 + 접두사 경계 보호
    expect(isWithinRoot('/mnt/c/Repo/src/App.tsx', '/mnt/C/repo')).toBe(true);
    expect(isWithinRoot('/mnt/c/repo-evil/a.ts', '/mnt/C/repo')).toBe(false);
  });

  it('returns false for empty, whitespace-only, or degenerate UNC target/root boundaries', () => {
    expect(isWithinRoot('/Users/v/.ssh/config', '')).toBe(false);
    expect(isWithinRoot('', '/Users/v/proj')).toBe(false);
    expect(isWithinRoot('', '')).toBe(false);
    expect(isWithinRoot('/Users/v/.ssh/config', '   ')).toBe(false);
    expect(isWithinRoot('   ', '   ')).toBe(false);
    expect(isWithinRoot('   /secret', '   ')).toBe(false);
    expect(isWithinRoot('/Users/v/.ssh/config', '//')).toBe(false);
    expect(isWithinRoot('/Users/v/.ssh/config', '\\\\')).toBe(false);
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
