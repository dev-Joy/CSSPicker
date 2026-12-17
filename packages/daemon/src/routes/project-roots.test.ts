import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BindProjectRootResponseSchema,
  ProjectRootCandidatesResponseSchema,
  ProjectRootsResponseSchema,
  PutProjectRootResponseSchema,
} from '@csspicker/shared';
import { nodeFsDeps } from '../fs-deps.js';
import { runtimeDirPath } from '../runtime-file.js';
import { draftInput } from '../testing/fixtures.js';
import {
  createTempHome,
  removeTempHome,
  startTestDaemon,
  type TestDaemon,
} from '../testing/daemon-harness.js';

describe('/project-roots', () => {
  let daemon: TestDaemon | undefined;
  const homes: string[] = [];
  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
    await Promise.all(homes.splice(0).map(removeTempHome));
  });

  it('PUT normalizes origin, realpaths the directory and persists project-roots.json with 0600', async () => {
    daemon = await startTestDaemon();
    const projectRoot = join(daemon.homeDir, 'project-a');
    mkdirSync(projectRoot);
    const res = await daemon.json('PUT', '/project-roots', {
      origin: 'http://localhost:3000',
      projectRoot,
    });
    expect(res.status).toBe(200);
    const { binding } = PutProjectRootResponseSchema.parse(res.json());
    expect(binding).toMatchObject({
      origin: 'http://127.0.0.1:3000',
      projectRoot: realpathSync(projectRoot),
      source: 'manual-binding',
    });
    const list = ProjectRootsResponseSchema.parse(
      (await daemon.request({ path: '/project-roots' })).json(),
    );
    expect(list.bindings).toEqual([binding]);

    const file = join(runtimeDirPath(daemon.homeDir), 'project-roots.json');
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(
      ProjectRootsResponseSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).bindings,
    ).toEqual([binding]);
  });

  it('PUT rejects relative, missing or non-directory roots and invalid origins', async () => {
    daemon = await startTestDaemon();
    const file = join(daemon.homeDir, 'file.txt');
    writeFileSync(file, 'x');
    const bodies = [
      { origin: 'http://localhost:3000', projectRoot: 'relative/dir' },
      { origin: 'http://localhost:3000', projectRoot: join(daemon.homeDir, 'missing') },
      { origin: 'http://localhost:3000', projectRoot: file },
      { origin: 'not an origin', projectRoot: daemon.homeDir },
      { origin: 'http://localhost:3000' },
    ];
    for (const body of bodies) {
      const res = await daemon.json('PUT', '/project-roots', body);
      expect(res.status).toBe(400);
      expect(res.json()).toMatchObject({ error: 'invalid-request' });
    }
  });

  it('DELETE removes a binding by normalized origin', async () => {
    daemon = await startTestDaemon();
    await daemon.json('PUT', '/project-roots', {
      origin: 'http://127.0.0.1:5173',
      projectRoot: daemon.homeDir,
    });
    const res = await daemon.request({
      method: 'DELETE',
      path: `/project-roots?origin=${encodeURIComponent('http://localhost:5173')}`,
    });
    expect(res.json()).toEqual({ deleted: true });
    const again = await daemon.request({
      method: 'DELETE',
      path: `/project-roots?origin=${encodeURIComponent('http://localhost:5173')}`,
    });
    expect(again.json()).toEqual({ deleted: false });
    expect((await daemon.request({ method: 'DELETE', path: '/project-roots' })).status).toBe(400);
  });

  it('reloads persisted bindings on restart', async () => {
    const homeDir = await createTempHome();
    homes.push(homeDir);
    const first = await startTestDaemon({ homeDir });
    await first.json('PUT', '/project-roots', {
      origin: 'http://localhost:3000',
      projectRoot: homeDir,
    });
    await first.stop();
    daemon = await startTestDaemon({ homeDir });
    const list = ProjectRootsResponseSchema.parse(
      (await daemon.request({ path: '/project-roots' })).json(),
    );
    expect(list.bindings.map((b) => b.origin)).toEqual(['http://127.0.0.1:3000']);
  });

  it('answers PUT/DELETE 200 and logs a warning when project-roots.json cannot be persisted', async () => {
    const errno = (code: string) => Object.assign(new Error(code), { code });
    daemon = await startTestDaemon({
      deps: {
        fs: {
          ...nodeFsDeps,
          writeFile: async (p, d, o) => {
            if (p.includes('project-roots.json')) {
              throw errno('EACCES');
            }
            await nodeFsDeps.writeFile(p, d, o);
          },
        },
      },
    });
    const put = await daemon.json('PUT', '/project-roots', {
      origin: 'http://localhost:3000',
      projectRoot: daemon.homeDir,
    });
    expect(put.status).toBe(200);
    const del = await daemon.request({
      method: 'DELETE',
      path: `/project-roots?origin=${encodeURIComponent('http://localhost:3000')}`,
    });
    expect(del.status).toBe(200);
    expect(del.json()).toEqual({ deleted: true });
    expect(daemon.logs.some((line) => line.includes('failed to persist project-roots.json'))).toBe(
      true,
    );
  });
});

describe('/project-roots candidates and bind (INT-20261217-182318 AC-04·AC-05)', () => {
  let daemon: TestDaemon | undefined;
  const homes: string[] = [];
  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
    await Promise.all(homes.splice(0).map(removeTempHome));
  });

  const makeProject = (homeDir: string, name: string): { root: string; file: string } => {
    const root = join(homeDir, name);
    mkdirSync(join(root, '.git'), { recursive: true });
    writeFileSync(join(root, 'package.json'), '{}');
    const file = join(root, 'src', 'components', 'Button.tsx');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, 'export function Button() { return null; }\n');
    return { root: realpathSync(root), file: realpathSync(file) };
  };

  it('GET /project-roots/candidates returns loopback candidates and does not write project-roots.json', async () => {
    daemon = await startTestDaemon();
    const project = makeProject(daemon.homeDir, 'project-a');
    const post = await daemon.json('POST', '/changes', {
      items: [
        draftInput({
          origin: 'http://localhost:5173',
          sourcePathHints: [project.file],
        }),
      ],
    });
    expect(post.status).toBe(200);

    const file = join(runtimeDirPath(daemon.homeDir), 'project-roots.json');
    expect(existsSync(file)).toBe(false);
    const res = await daemon.request({
      path: `/project-roots/candidates?origin=${encodeURIComponent('http://localhost:5173')}`,
    });
    expect(res.status).toBe(200);
    const body = ProjectRootCandidatesResponseSchema.parse(res.json());
    expect(body).toEqual({
      origin: 'http://127.0.0.1:5173',
      resolution: { projectRoot: project.root, source: 'page-hint-walkup' },
      candidates: [{ projectRoot: project.root, source: 'page-hint-walkup', hint: project.file }],
    });
    expect(existsSync(file)).toBe(false);

    // 루프백이라도 힌트가 없으면 unresolved + 빈 후보
    const empty = await daemon.request({
      path: `/project-roots/candidates?origin=${encodeURIComponent('http://localhost:4444')}`,
    });
    expect(empty.status).toBe(200);
    expect(ProjectRootCandidatesResponseSchema.parse(empty.json())).toEqual({
      origin: 'http://127.0.0.1:4444',
      resolution: { source: 'unresolved' },
      candidates: [],
    });
  });

  it('GET /project-roots/candidates returns non-local-origin with no candidates and leaves bindings untouched', async () => {
    daemon = await startTestDaemon();
    await daemon.json('PUT', '/project-roots', {
      origin: 'http://192.168.0.10:3000',
      projectRoot: daemon.homeDir,
    });
    const file = join(runtimeDirPath(daemon.homeDir), 'project-roots.json');
    const before = readFileSync(file, 'utf8');
    const res = await daemon.request({
      path: `/project-roots/candidates?origin=${encodeURIComponent('http://192.168.0.10:3000')}`,
    });
    expect(res.status).toBe(200);
    expect(ProjectRootCandidatesResponseSchema.parse(res.json())).toEqual({
      origin: 'http://192.168.0.10:3000',
      resolution: { source: 'unresolved', reason: 'non-local-origin' },
      candidates: [],
    });
    expect(readFileSync(file, 'utf8')).toBe(before);
  });

  it('GET /project-roots/candidates rejects missing/invalid origins with 400 invalid-request', async () => {
    daemon = await startTestDaemon();
    for (const path of [
      '/project-roots/candidates',
      `/project-roots/candidates?origin=${encodeURIComponent('not an origin')}`,
    ]) {
      const res = await daemon.request({ path });
      expect(res.status).toBe(400);
      expect(res.json()).toMatchObject({ error: 'invalid-request' });
    }
  });

  it('POST /project-roots/bind persists a loopback manual binding with realpath and 0600 and supports DELETE', async () => {
    daemon = await startTestDaemon();
    const project = makeProject(daemon.homeDir, 'project-b');
    const link = join(daemon.homeDir, 'project-b-link');
    symlinkSync(project.root, link, 'dir');
    const res = await daemon.json('POST', '/project-roots/bind', {
      origin: 'http://localhost:3000',
      projectRoot: link,
    });
    expect(res.status).toBe(200);
    const { binding } = BindProjectRootResponseSchema.parse(res.json());
    expect(binding).toMatchObject({
      origin: 'http://127.0.0.1:3000',
      projectRoot: project.root,
      source: 'manual-binding',
    });
    const file = join(runtimeDirPath(daemon.homeDir), 'project-roots.json');
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(
      ProjectRootsResponseSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).bindings,
    ).toEqual([binding]);

    const del = await daemon.request({
      method: 'DELETE',
      path: `/project-roots?origin=${encodeURIComponent('http://localhost:3000')}`,
    });
    expect(del.status).toBe(200);
    expect(del.json()).toEqual({ deleted: true });
  });

  it('POST /project-roots/bind rejects non-loopback origins and unsafe/invalid project roots with 400', async () => {
    daemon = await startTestDaemon();
    const project = makeProject(daemon.homeDir, 'project-c');
    const file = join(daemon.homeDir, 'file.txt');
    writeFileSync(file, 'x');
    const cases: Array<{ origin: string; projectRoot: string; path: string }> = [
      { origin: 'http://localhost:3000', projectRoot: 'relative/dir', path: 'projectRoot' },
      {
        origin: 'http://localhost:3000',
        projectRoot: join(daemon.homeDir, 'missing'),
        path: 'projectRoot',
      },
      { origin: 'http://localhost:3000', projectRoot: file, path: 'projectRoot' },
      { origin: 'http://localhost:3000', projectRoot: daemon.homeDir, path: 'projectRoot' },
      { origin: 'http://localhost:3000', projectRoot: '/', path: 'projectRoot' },
      {
        origin: 'http://localhost:3000',
        projectRoot: dirname(daemon.homeDir),
        path: 'projectRoot',
      },
      { origin: 'http://192.168.0.10:3000', projectRoot: project.root, path: 'origin' },
      { origin: 'not an origin', projectRoot: project.root, path: 'origin' },
    ];
    for (const item of cases) {
      const res = await daemon.json('POST', '/project-roots/bind', {
        origin: item.origin,
        projectRoot: item.projectRoot,
      });
      expect(res.status).toBe(400);
      expect(res.json()).toMatchObject({
        error: 'invalid-request',
        issues: [expect.objectContaining({ path: [item.path] })],
      });
    }
    const malformed = await daemon.json('POST', '/project-roots/bind', {
      origin: 'http://localhost:3000',
    });
    expect(malformed.status).toBe(400);
    const list = ProjectRootsResponseSchema.parse(
      (await daemon.request({ path: '/project-roots' })).json(),
    );
    expect(list.bindings).toEqual([]);
  });
});
