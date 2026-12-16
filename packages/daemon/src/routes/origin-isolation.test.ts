import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BootstrapTokenResponseSchema,
  PendingResponseSchema,
  ProjectRootsResponseSchema,
  PutProjectRootResponseSchema,
  TOKEN_HEADER,
} from '@csspicker/shared';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';
import { draftInput } from '../testing/fixtures.js';
import { rawRequest } from '../testing/raw-request.js';

const tempDirs: string[] = [];

const makeProjectRoot = async (name: string): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), `csspicker-origin-${name}-`));
  tempDirs.push(dir);
  await mkdir(join(dir, 'src', 'components'), { recursive: true });
  await writeFile(
    join(dir, 'src', 'components', 'Button.tsx'),
    'export function Button() {\n  return null;\n}\n',
    'utf8',
  );
  return dir;
};

describe('multi-project origin isolation (AC-6 / FR-8)', () => {
  let daemon: TestDaemon | undefined;

  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it('isolates pending changes per project origin and rejects cross-origin bootstrap tokens', async () => {
    const [rootA, rootB] = await Promise.all([makeProjectRoot('a'), makeProjectRoot('b')]);
    daemon = await startTestDaemon();
    const { port } = daemon.handle;
    const originA = 'http://localhost:3001';
    const originB = 'http://localhost:3002';

    for (const [origin, root] of [
      [originA, rootA],
      [originB, rootB],
    ] as const) {
      const put = await daemon.json('PUT', '/project-roots', { origin, projectRoot: root });
      expect(put.status).toBe(200);
      const binding = PutProjectRootResponseSchema.parse(put.json()).binding;
      expect(binding.origin).toBe(origin.replace('localhost', '127.0.0.1'));
    }
    const roots = ProjectRootsResponseSchema.parse(
      (await daemon.request({ path: '/project-roots' })).json(),
    );
    expect(roots.bindings.map((binding) => binding.origin).sort()).toEqual([
      'http://127.0.0.1:3001',
      'http://127.0.0.1:3002',
    ]);

    const issueToken = async (origin: string): Promise<string> => {
      const issued = await rawRequest({
        port,
        method: 'POST',
        path: '/auth/bootstrap',
        headers: { origin },
      });
      expect(issued.status).toBe(200);
      return BootstrapTokenResponseSchema.parse(issued.json()).token;
    };
    const tokenA = await issueToken(originA);
    const tokenB = await issueToken(originB);
    expect(tokenA).not.toBe(tokenB);

    const itemA = draftInput({ origin: originA, pageUrl: `${originA}/` });
    const itemB = draftInput({ origin: originB, pageUrl: `${originB}/` });
    for (const [origin, token, item] of [
      [originA, tokenA, itemA],
      [originB, tokenB, itemB],
    ] as const) {
      const posted = await rawRequest({
        port,
        method: 'POST',
        path: '/changes',
        headers: { origin, [TOKEN_HEADER]: token },
        body: JSON.stringify({ items: [item] }),
      });
      expect(posted.status).toBe(200);
    }

    const pendingA = await rawRequest({
      port,
      path: `/changes/pending?workspaceRoot=${encodeURIComponent(rootA)}`,
      headers: { origin: originA, [TOKEN_HEADER]: tokenA },
    });
    expect(pendingA.status).toBe(200);
    expect(pendingA.headers['access-control-allow-origin']).toBe(originA);
    const changesA = PendingResponseSchema.parse(pendingA.json()).changes;
    expect(changesA.map((change) => change.clientChangeId)).toEqual([itemA.clientChangeId]);
    expect(changesA[0]?.origin).toBe('http://127.0.0.1:3001');

    const pendingB = await rawRequest({
      port,
      path: `/changes/pending?workspaceRoot=${encodeURIComponent(rootB)}`,
      headers: { origin: originB, [TOKEN_HEADER]: tokenB },
    });
    expect(pendingB.status).toBe(200);
    const changesB = PendingResponseSchema.parse(pendingB.json()).changes;
    expect(changesB.map((change) => change.clientChangeId)).toEqual([itemB.clientChangeId]);
    expect(changesB[0]?.origin).toBe('http://127.0.0.1:3002');

    const crossOrigin = await rawRequest({
      port,
      path: `/changes/pending?workspaceRoot=${encodeURIComponent(rootA)}`,
      headers: { origin: originB, [TOKEN_HEADER]: tokenA },
    });
    expect(crossOrigin.status).toBe(401);
    expect(crossOrigin.text).not.toContain(tokenA);

    const crossPost = await rawRequest({
      port,
      method: 'POST',
      path: '/changes',
      headers: { origin: originB, [TOKEN_HEADER]: tokenA },
      body: JSON.stringify({ items: [draftInput({ origin: originB })] }),
    });
    expect(crossPost.status).toBe(401);

    const evil = await rawRequest({
      port,
      path: '/changes/pending',
      headers: { origin: 'https://evil.example', [TOKEN_HEADER]: tokenA },
    });
    expect(evil.status).toBe(403);
  });
});
