import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectRootsResponseSchema } from '@csspicker/shared';
import { nodeFsDeps, type FsDeps } from '../fs-deps.js';
import { createLogger } from '../logger.js';
import { runtimeDirPath } from '../runtime-file.js';
import { createProjectTree, type ProjectTree } from '../testing/project-tree.js';
import { createManualBindingStore } from './manual-bindings.js';

describe('createManualBindingStore (spec §6.6.1-3)', () => {
  let tree: ProjectTree;
  const logs: string[] = [];
  const logger = createLogger({ sink: (line) => logs.push(line) });
  beforeEach(() => {
    tree = createProjectTree();
  });
  afterEach(() => tree.remove());

  const create = async () =>
    createManualBindingStore({ homeDir: tree.base, fs: nodeFsDeps, logger, now: () => 0 });

  it('set/get/list/delete by normalized origin key and persists 0600', async () => {
    const store = await create();
    const binding = await store.set('http://localhost:3000', join(tree.root, 'apps', '..'));
    expect(binding).toEqual({
      origin: 'http://127.0.0.1:3000',
      projectRoot: tree.root,
      source: 'manual-binding',
      updatedAt: '1970-01-01T00:00:00.000Z',
    });
    expect(store.get('http://[::1]:3000')).toEqual(binding);
    expect(store.list()).toEqual([binding]);

    const file = join(runtimeDirPath(tree.base), 'project-roots.json');
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(
      ProjectRootsResponseSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).bindings,
    ).toEqual([binding]);

    expect((await create()).get('http://127.0.0.1:3000')).toEqual(binding);
    expect(await store.delete('http://localhost:3000')).toBe(true);
    expect(await store.delete('http://localhost:3000')).toBe(false);
    expect(store.get('http://localhost:3000')).toBeUndefined();
  });

  it('rejects relative, missing, file paths and invalid origins', async () => {
    const store = await create();
    expect(await store.set('http://localhost:3000', 'monorepo')).toBeNull();
    expect(await store.set('http://localhost:3000', join(tree.base, 'missing'))).toBeNull();
    expect(await store.set('http://localhost:3000', tree.files.appTsx)).toBeNull();
    expect(await store.set('not an origin', tree.root)).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('notifies change listeners with the origin key (cache invalidation hook)', async () => {
    const store = await create();
    const seen: string[] = [];
    const off = store.onChange((key) => seen.push(key));
    await store.set('http://localhost:5173', tree.root);
    await store.delete('http://127.0.0.1:5173');
    await store.delete('http://127.0.0.1:5173');
    off();
    await store.set('http://localhost:5173', tree.root);
    expect(seen).toEqual(['http://127.0.0.1:5173', 'http://127.0.0.1:5173']);
  });

  it('ignores a corrupt project-roots.json', async () => {
    const first = await create();
    await first.set('http://localhost:3000', tree.root);
    writeFileSync(join(runtimeDirPath(tree.base), 'project-roots.json'), '{"bindings":[{"x":1}]}');
    expect((await create()).list()).toEqual([]);
    expect(logs.some((line) => line.includes('invalid project-roots.json'))).toBe(true);
  });

  it('logs and keeps serving when persisting fails, then recovers on the next write', async () => {
    const errno = (code: string) => Object.assign(new Error(code), { code });
    let failing = true;
    const fs: FsDeps = {
      ...nodeFsDeps,
      writeFile: async (p, d, o) => {
        if (failing && p.includes('project-roots.json')) {
          throw errno('EACCES');
        }
        await nodeFsDeps.writeFile(p, d, o);
      },
    };
    const store = await createManualBindingStore({ homeDir: tree.base, fs, logger, now: () => 0 });
    logs.length = 0;
    const binding = await store.set('http://localhost:3000', tree.root);
    expect(binding).toMatchObject({ origin: 'http://127.0.0.1:3000', projectRoot: tree.root });
    expect(await store.delete('http://localhost:3000')).toBe(true);
    expect(logs.some((line) => line.includes('failed to persist project-roots.json'))).toBe(true);

    failing = false;
    await store.set('http://localhost:4000', tree.root);
    const file = join(runtimeDirPath(tree.base), 'project-roots.json');
    expect(
      ProjectRootsResponseSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).bindings,
    ).toEqual(store.list());
  });

  it('serializes interleaved set/delete so the file matches the final memory state', async () => {
    const store = await create();
    const origins = Array.from({ length: 5 }, (_, i) => `http://localhost:${3000 + i}`);
    await Promise.all([
      ...origins.map((origin) => store.set(origin, tree.root)),
      store.delete(origins[1] as string),
      store.delete(origins[3] as string),
      store.set('http://localhost:4100', tree.root),
      store.delete('http://localhost:4100'),
    ]);
    const dir = runtimeDirPath(tree.base);
    const file = join(dir, 'project-roots.json');
    expect(
      ProjectRootsResponseSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).bindings,
    ).toEqual(store.list());
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(readdirSync(dir).filter((name) => name.endsWith('.tmp'))).toEqual([]);
  });

  it('writes the latest snapshot even when an earlier write is still in flight', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = false;
    const fs: FsDeps = {
      ...nodeFsDeps,
      writeFile: async (p, d, o) => {
        if (!held && p.includes('project-roots.json')) {
          held = true;
          await gate;
        }
        await nodeFsDeps.writeFile(p, d, o);
      },
    };
    const store = await createManualBindingStore({ homeDir: tree.base, fs, logger, now: () => 0 });
    const setting = store.set('http://localhost:3000', tree.root);
    await vi.waitFor(() => expect(held).toBe(true));
    const deleting = store.delete('http://localhost:3000');
    release();
    await Promise.all([setting, deleting]);
    const file = join(runtimeDirPath(tree.base), 'project-roots.json');
    expect(
      ProjectRootsResponseSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).bindings,
    ).toEqual([]);
    expect(store.list()).toEqual([]);
  });
});
