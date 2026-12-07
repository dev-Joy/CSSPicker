import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { nodeFsDeps } from '../fs-deps.js';
import { createProjectTree, type ProjectTree } from '../testing/project-tree.js';
import { findWorkspaceRoot, readPackageJsonWorkspaces } from './workspace-root.js';

describe('findWorkspaceRoot (spec §6.6.1-1)', () => {
  let tree: ProjectTree | undefined;
  const dirs: string[] = [];
  afterEach(() => {
    tree?.remove();
    tree = undefined;
    dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
  });

  const tempDir = (): string => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-ws-')));
    dirs.push(dir);
    return dir;
  };

  it('does not stop at packages/ui/package.json — climbs to pnpm-workspace.yaml', async () => {
    tree = createProjectTree();
    expect(await findWorkspaceRoot(tree.files.uiButton, nodeFsDeps)).toBe(tree.root);
    expect(await findWorkspaceRoot(tree.files.webPage, nodeFsDeps)).toBe(tree.root);
    expect(await findWorkspaceRoot(join(tree.root, 'packages', 'ui'), nodeFsDeps)).toBe(tree.root);
  });

  it('uses a package.json workspaces declaration (array or {packages})', async () => {
    const root = tempDir();
    writeFileSync(
      join(root, 'package.json'),
      JSON.stringify({ workspaces: { packages: ['pkgs/*'] } }),
    );
    mkdirSync(join(root, 'pkgs', 'a', 'src'), { recursive: true });
    writeFileSync(join(root, 'pkgs', 'a', 'package.json'), '{"name":"a"}');
    writeFileSync(join(root, 'pkgs', 'a', 'src', 'x.ts'), '');
    expect(await findWorkspaceRoot(join(root, 'pkgs', 'a', 'src', 'x.ts'), nodeFsDeps)).toBe(root);
    expect(await readPackageJsonWorkspaces(join(root, 'package.json'), nodeFsDeps)).toEqual([
      'pkgs/*',
    ]);
  });

  it('prefers pnpm-workspace.yaml over a workspaces package.json and stops at .git', async () => {
    const repo = tempDir();
    mkdirSync(join(repo, '.git'));
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ workspaces: ['x/*'] }));
    mkdirSync(join(repo, 'inner', 'pkg'), { recursive: true });
    writeFileSync(join(repo, 'inner', 'pnpm-workspace.yaml'), 'packages:\n  - pkg\n');
    writeFileSync(join(repo, 'inner', 'pkg', 'package.json'), '{}');
    writeFileSync(join(repo, 'inner', 'pkg', 'a.ts'), '');
    expect(await findWorkspaceRoot(join(repo, 'inner', 'pkg', 'a.ts'), nodeFsDeps)).toBe(
      join(repo, 'inner'),
    );
  });

  it('falls back to .git, then the nearest package.json', async () => {
    const repo = tempDir();
    mkdirSync(join(repo, '.git'));
    mkdirSync(join(repo, 'sub'), { recursive: true });
    writeFileSync(join(repo, 'sub', 'package.json'), '{}');
    writeFileSync(join(repo, 'sub', 'a.ts'), '');
    expect(await findWorkspaceRoot(join(repo, 'sub', 'a.ts'), nodeFsDeps)).toBe(repo);

    const single = tempDir();
    writeFileSync(join(single, 'package.json'), '{"name":"single"}');
    mkdirSync(join(single, 'src'));
    writeFileSync(join(single, 'src', 'a.ts'), '');
    expect(await findWorkspaceRoot(join(single, 'src', 'a.ts'), nodeFsDeps)).toBe(single);
  });

  it('returns null without markers or for relative input (no implicit cwd)', async () => {
    const empty = tempDir();
    writeFileSync(join(empty, 'a.ts'), '');
    expect(await findWorkspaceRoot(join(empty, 'a.ts'), nodeFsDeps)).toBeNull();
    expect(await findWorkspaceRoot('src/App.tsx', nodeFsDeps)).toBeNull();
  });

  it('ignores corrupt package.json', async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'package.json'), '{not json');
    expect(await readPackageJsonWorkspaces(join(dir, 'package.json'), nodeFsDeps)).toBeNull();
    expect(await findWorkspaceRoot(dir, nodeFsDeps)).toBe(dir);
  });
});
