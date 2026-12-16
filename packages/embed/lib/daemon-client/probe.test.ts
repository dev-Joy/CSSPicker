import { TOKEN_HEADER } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import type { FetchLike } from './daemon-fetch';
import { probeDaemon, probePorts } from './probe';

// AC-11 — 포트 프로브 순서·service 식별·401 재페어링·전 포트 실패·토큰 헤더
const HEALTH = {
  ok: true,
  service: 'csspicker-daemon',
  version: '0.1.0',
  pendingCount: 0,
  claimedCount: 0,
};

type Reply = { status: number; body: unknown };

const fetchFor = (
  routes: Record<number, Reply>,
  fallback: () => Reply = () => ({ status: 500, body: {} }),
) =>
  vi.fn<FetchLike>(async (url) => {
    const port = Number(/127\.0\.0\.1:(\d+)\//.exec(url)?.[1]);
    const reply = routes[port] ?? fallback();
    return {
      ok: reply.status >= 200 && reply.status < 300,
      status: reply.status,
      json: async () => reply.body,
    };
  });

const probedUrls = (fetchFn: ReturnType<typeof fetchFor>): string[] =>
  fetchFn.mock.calls.map(([url]) => url);

describe('probePorts', () => {
  it('puts the last port first, then 49152~49161 without duplicates', () => {
    expect(probePorts()).toEqual(Array.from({ length: 10 }, (_, index) => 49152 + index));
    expect(probePorts(49155).slice(0, 2)).toEqual([49155, 49152]);
    expect(probePorts(49155).filter((port) => port === 49155)).toHaveLength(1);
    expect(probePorts(3000).slice(0, 2)).toEqual([3000, 49152]);
    expect(probePorts(70_000)).toEqual(Array.from({ length: 10 }, (_, index) => 49152 + index));
  });
});

describe('probeDaemon', () => {
  it('returns found on the first port whose /health identifies csspicker-daemon', async () => {
    const fetchFn = fetchFor({ 49152: { status: 200, body: HEALTH } });
    await expect(probeDaemon({ token: 'tok', fetchFn })).resolves.toEqual({
      kind: 'found',
      port: 49152,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('tries the last port first and sends the token only via the header (AC-11)', async () => {
    const fetchFn = fetchFor({
      49153: { status: 200, body: { ...HEALTH, service: 'other-service' } },
      49152: { status: 200, body: { ...HEALTH, service: 'other-service' } },
      49154: { status: 200, body: HEALTH },
    });
    await expect(probeDaemon({ token: 'tok', lastPort: 49153, fetchFn })).resolves.toEqual({
      kind: 'found',
      port: 49154,
    });
    expect(probedUrls(fetchFn)).toEqual([
      'http://127.0.0.1:49153/health',
      'http://127.0.0.1:49152/health',
      'http://127.0.0.1:49154/health',
    ]);
    for (const [, init] of fetchFn.mock.calls) {
      expect(init).toMatchObject({
        method: 'GET',
        headers: { [TOKEN_HEADER]: 'tok' },
        cache: 'no-store',
      });
    }
  });

  it('skips ports with a different service or a mismatched health schema', async () => {
    const fetchFn = fetchFor({
      49152: { status: 200, body: { ...HEALTH, service: 'some-other-daemon' } },
      49153: { status: 200, body: { ok: true, service: 'csspicker-daemon' } },
      49154: { status: 200, body: HEALTH },
    });
    await expect(probeDaemon({ token: 'tok', fetchFn })).resolves.toEqual({
      kind: 'found',
      port: 49154,
    });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('stops immediately with repair-required on 401', async () => {
    const fetchFn = fetchFor({
      49153: { status: 401, body: { error: 'unauthorized', repairRequired: true } },
      49154: { status: 200, body: HEALTH },
    });
    await expect(probeDaemon({ token: 'tok', lastPort: 49153, fetchFn })).resolves.toEqual({
      kind: 'repair-required',
      port: 49153,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('treats a 401 without repairRequired:true as another service and keeps probing', async () => {
    for (const body of [undefined, {}, { error: 'unauthorized', repairRequired: false }]) {
      const missing = fetchFor({
        49152: { status: 401, body },
        49153: { status: 200, body: HEALTH },
      });
      await expect(probeDaemon({ token: 'tok', fetchFn: missing })).resolves.toEqual({
        kind: 'found',
        port: 49153,
      });
      expect(missing).toHaveBeenCalledTimes(2);
    }

    const allRejected = fetchFor({
      49152: { status: 401, body: { repairRequired: false } },
    });
    await expect(
      probeDaemon({ token: 'tok', lastPort: 49152, fetchFn: allRejected }),
    ).resolves.toEqual({ kind: 'not-found' });
    expect(allRejected).toHaveBeenCalledTimes(10);
  });

  it('returns not-found after trying every port when the daemon is absent (AC-11)', async () => {
    const fetchFn = fetchFor({});
    await expect(probeDaemon({ token: 'tok', fetchFn })).resolves.toEqual({ kind: 'not-found' });
    expect(fetchFn).toHaveBeenCalledTimes(10);

    const failing = vi.fn<FetchLike>(async () => {
      throw new TypeError('Failed to fetch');
    });
    await expect(probeDaemon({ token: 'tok', fetchFn: failing })).resolves.toEqual({
      kind: 'not-found',
    });
  });
});
