import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PendingChange } from '@csspicker/shared';
import { samplePendingChange } from '../../shared/src/testing/fixtures.js';
import {
  ZLOOM_WORKFLOW_HINT,
  detectZloomWorkflowHint,
  hasZloomConfig,
  isSafeAbsoluteRoot,
} from './zloom-detector.js';

const changeWithRoot = (projectRoot?: string): PendingChange =>
  samplePendingChange(
    projectRoot === undefined
      ? {}
      : {
          verification: {
            projectRoot,
            rootResolutionSource: 'manual-binding',
            confidence: 'exact',
            originalLine: 1,
            originalColumn: 1,
            matchCount: 1,
          },
        },
  );

describe('zloom-detector (INT-20261231-155156)', () => {
  const tempDirs: string[] = [];

  const makeTempDir = async (): Promise<string> => {
    const dir = await mkdtemp(path.join(tmpdir(), 'csspicker-zloom-'));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    for (const dir of tempDirs.splice(0)) {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('validates safe absolute roots and rejects relative, traversal, empty, and NUL paths (E-7)', () => {
    expect(isSafeAbsoluteRoot('/abs/project')).toBe(true);
    expect(isSafeAbsoluteRoot('  /abs/project  ')).toBe(true);
    expect(isSafeAbsoluteRoot('')).toBe(false);
    expect(isSafeAbsoluteRoot('   ')).toBe(false);
    expect(isSafeAbsoluteRoot('relative/path')).toBe(false);
    expect(isSafeAbsoluteRoot('../proj')).toBe(false);
    expect(isSafeAbsoluteRoot('/a/../b')).toBe(false);
    expect(isSafeAbsoluteRoot('/abs/proj\0bad')).toBe(false);
  });

  it('skips fs I/O when changes is empty even for a zLoom project (E-1)', async () => {
    const root = await makeTempDir();
    await mkdir(path.join(root, '.zloom'), { recursive: true });
    await writeFile(path.join(root, '.zloom', 'config.json'), '{}');
    const realpathMock = vi.fn(async (p: string) => p);
    const statMock = vi.fn(async () => ({ isFile: () => true }));

    const hint = await detectZloomWorkflowHint({ workspaceRoot: root }, [], {
      realpath: realpathMock,
      stat: statMock,
    });
    expect(hint).toBeUndefined();
    expect(realpathMock).not.toHaveBeenCalled();
    expect(statMock).not.toHaveBeenCalled();
  });

  it('returns undefined when workspaceRoot is omitted and changes have no projectRoot (E-2)', async () => {
    const realpathMock = vi.fn(async (p: string) => p);
    const hint = await detectZloomWorkflowHint(
      {},
      [changeWithRoot(undefined), changeWithRoot('   ')],
      { realpath: realpathMock },
    );
    expect(hint).toBeUndefined();
    expect(realpathMock).not.toHaveBeenCalled();
  });

  it('detects .zloom/config.json regardless of enabled: false or invalid JSON content (E-8)', async () => {
    const disabledRoot = await makeTempDir();
    await mkdir(path.join(disabledRoot, '.zloom'), { recursive: true });
    await writeFile(path.join(disabledRoot, '.zloom', 'config.json'), '{"enabled":false}');
    expect(await hasZloomConfig(disabledRoot)).toBe(true);
    expect(
      await detectZloomWorkflowHint({ workspaceRoot: disabledRoot }, [changeWithRoot()]),
    ).toEqual(ZLOOM_WORKFLOW_HINT);

    const brokenJsonRoot = await makeTempDir();
    await mkdir(path.join(brokenJsonRoot, '.zloom'), { recursive: true });
    await writeFile(path.join(brokenJsonRoot, '.zloom', 'config.json'), '{not-valid-json');
    expect(await hasZloomConfig(brokenJsonRoot)).toBe(true);
  });

  it('checks only explicit workspaceRoot and ignores verification.projectRoot (E-4)', async () => {
    const plainRoot = await makeTempDir();
    const zloomRoot = await makeTempDir();
    await mkdir(path.join(zloomRoot, '.zloom'), { recursive: true });
    await writeFile(path.join(zloomRoot, '.zloom', 'config.json'), '{}');

    const hint = await detectZloomWorkflowHint({ workspaceRoot: plainRoot }, [
      changeWithRoot(zloomRoot),
    ]);
    expect(hint).toBeUndefined();
  });

  it('dedupes projectRoots and returns ZLOOM_WORKFLOW_HINT when any mixed root has zLoom (E-3)', async () => {
    const plainRoot = await makeTempDir();
    const zloomRoot = await makeTempDir();
    await mkdir(path.join(zloomRoot, '.zloom'), { recursive: true });
    await writeFile(path.join(zloomRoot, '.zloom', 'config.json'), '{}');

    const checked: string[] = [];
    const hint = await detectZloomWorkflowHint(
      {},
      [changeWithRoot(plainRoot), changeWithRoot(plainRoot), changeWithRoot(zloomRoot)],
      {
        realpath: async (p) => {
          if (p === plainRoot || p === zloomRoot) {
            checked.push(p);
          }
          if (p === path.join(plainRoot, '.zloom', 'config.json')) {
            throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
          }
          return p;
        },
        stat: async () => ({ isFile: () => true }),
      },
    );
    expect(hint).toEqual(ZLOOM_WORKFLOW_HINT);
    expect(checked).toEqual([plainRoot, zloomRoot]);
  });

  it('rejects directory .zloom/config.json and fails safe on EACCES / ENOENT (E-5)', async () => {
    const dirConfigRoot = await makeTempDir();
    await mkdir(path.join(dirConfigRoot, '.zloom', 'config.json'), { recursive: true });
    expect(await hasZloomConfig(dirConfigRoot)).toBe(false);

    const eacces = Object.assign(new Error('EACCES'), { code: 'EACCES' });
    expect(
      await hasZloomConfig('/abs/denied', {
        realpath: async () => {
          throw eacces;
        },
      }),
    ).toBe(false);
    expect(
      await hasZloomConfig('/abs/denied-stat', {
        realpath: async (p) => p,
        stat: async () => {
          throw eacces;
        },
      }),
    ).toBe(false);
  });

  it('rejects symlink escape for .zloom directory or .zloom/config.json outside root (E-6)', async () => {
    const outsideDir = await makeTempDir();
    const outsideFile = path.join(outsideDir, 'config.json');
    await writeFile(outsideFile, '{}');

    const fileEscapeRoot = await makeTempDir();
    await mkdir(path.join(fileEscapeRoot, '.zloom'), { recursive: true });
    await symlink(outsideFile, path.join(fileEscapeRoot, '.zloom', 'config.json'));
    expect(await hasZloomConfig(fileEscapeRoot)).toBe(false);

    const dirEscapeRoot = await makeTempDir();
    await symlink(outsideDir, path.join(dirEscapeRoot, '.zloom'));
    expect(await hasZloomConfig(dirEscapeRoot)).toBe(false);
  });

  it('does not perform fs calls for unsafe workspaceRoot paths (E-7)', async () => {
    const realpathMock = vi.fn(async (p: string) => p);
    const statMock = vi.fn(async () => ({ isFile: () => true }));
    expect(
      await detectZloomWorkflowHint({ workspaceRoot: '/a/../b' }, [changeWithRoot()], {
        realpath: realpathMock,
        stat: statMock,
      }),
    ).toBeUndefined();
    expect(realpathMock).not.toHaveBeenCalled();
    expect(statMock).not.toHaveBeenCalled();
  });
});
