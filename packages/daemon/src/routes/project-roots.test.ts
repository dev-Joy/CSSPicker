import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ProjectRootsResponseSchema, PutProjectRootResponseSchema } from '@csspicker/shared';
import { nodeFsDeps } from '../fs-deps.js';
import { runtimeDirPath } from '../runtime-file.js';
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
