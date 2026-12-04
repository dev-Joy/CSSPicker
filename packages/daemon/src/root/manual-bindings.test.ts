import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProjectRootsResponseSchema } from '@csspicker/shared';
import { nodeFsDeps } from '../fs-deps.js';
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

  const create = () =>
    createManualBindingStore({ homeDir: tree.base, fs: nodeFsDeps, logger, now: () => 0 });

  it('set/get/list/delete by normalized origin key and persists 0600', () => {
    const store = create();
    const binding = store.set('http://localhost:3000', join(tree.root, 'apps', '..'));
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

    expect(create().get('http://127.0.0.1:3000')).toEqual(binding);
    expect(store.delete('http://localhost:3000')).toBe(true);
    expect(store.delete('http://localhost:3000')).toBe(false);
    expect(store.get('http://localhost:3000')).toBeUndefined();
  });

  it('rejects relative, missing, file paths and invalid origins', () => {
    const store = create();
    expect(store.set('http://localhost:3000', 'monorepo')).toBeNull();
    expect(store.set('http://localhost:3000', join(tree.base, 'missing'))).toBeNull();
    expect(store.set('http://localhost:3000', tree.files.appTsx)).toBeNull();
    expect(store.set('not an origin', tree.root)).toBeNull();
    expect(store.list()).toEqual([]);
  });

  it('notifies change listeners with the origin key (cache invalidation hook)', () => {
    const store = create();
    const seen: string[] = [];
    const off = store.onChange((key) => seen.push(key));
    store.set('http://localhost:5173', tree.root);
    store.delete('http://127.0.0.1:5173');
    store.delete('http://127.0.0.1:5173');
    off();
    store.set('http://localhost:5173', tree.root);
    expect(seen).toEqual(['http://127.0.0.1:5173', 'http://127.0.0.1:5173']);
  });

  it('ignores a corrupt project-roots.json', () => {
    const first = create();
    first.set('http://localhost:3000', tree.root);
    writeFileSync(join(runtimeDirPath(tree.base), 'project-roots.json'), '{"bindings":[{"x":1}]}');
    expect(create().list()).toEqual([]);
    expect(logs.some((line) => line.includes('invalid project-roots.json'))).toBe(true);
  });
});
