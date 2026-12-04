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
  it('puts the last port first, then 19520~19529 without duplicates', () => {
    expect(probePorts()).toEqual(Array.from({ length: 10 }, (_, index) => 19520 + index));
    expect(probePorts(19523).slice(0, 2)).toEqual([19523, 19520]);
    expect(probePorts(19523).filter((port) => port === 19523)).toHaveLength(1);
    expect(probePorts(3000).slice(0, 2)).toEqual([3000, 19520]);
    expect(probePorts(70_000)).toEqual(Array.from({ length: 10 }, (_, index) => 19520 + index));
  });
});

describe('probeDaemon', () => {
  it('returns found on the first port whose /health identifies csspicker-daemon', async () => {
    const fetchFn = fetchFor({ 19520: { status: 200, body: HEALTH } });
    await expect(probeDaemon({ token: 'tok', fetchFn })).resolves.toEqual({
      kind: 'found',
      port: 19520,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('tries the last port first and sends the token only via the header (AC-11)', async () => {
    const fetchFn = fetchFor({
      19521: { status: 200, body: { ...HEALTH, service: 'other-service' } },
      19520: { status: 200, body: { ...HEALTH, service: 'other-service' } },
      19522: { status: 200, body: HEALTH },
    });
    await expect(probeDaemon({ token: 'tok', lastPort: 19521, fetchFn })).resolves.toEqual({
      kind: 'found',
      port: 19522,
    });
    expect(probedUrls(fetchFn)).toEqual([
      'http://127.0.0.1:19521/health',
      'http://127.0.0.1:19520/health',
      'http://127.0.0.1:19522/health',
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
      19520: { status: 200, body: { ...HEALTH, service: 'some-other-daemon' } },
      19521: { status: 200, body: { ok: true, service: 'csspicker-daemon' } },
      19522: { status: 200, body: HEALTH },
    });
    await expect(probeDaemon({ token: 'tok', fetchFn })).resolves.toEqual({
      kind: 'found',
      port: 19522,
    });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('stops immediately with repair-required on 401', async () => {
    const fetchFn = fetchFor({
      19521: { status: 401, body: { error: 'unauthorized', repairRequired: true } },
      19522: { status: 200, body: HEALTH },
    });
    await expect(probeDaemon({ token: 'tok', lastPort: 19521, fetchFn })).resolves.toEqual({
      kind: 'repair-required',
      port: 19521,
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('treats a 401 without repairRequired:true as another service and keeps probing', async () => {
    for (const body of [undefined, {}, { error: 'unauthorized', repairRequired: false }]) {
      const missing = fetchFor({
        19520: { status: 401, body },
        19521: { status: 200, body: HEALTH },
      });
      await expect(probeDaemon({ token: 'tok', fetchFn: missing })).resolves.toEqual({
        kind: 'found',
        port: 19521,
      });
      expect(missing).toHaveBeenCalledTimes(2);
    }

    const allRejected = fetchFor({
      19520: { status: 401, body: { repairRequired: false } },
    });
    await expect(
      probeDaemon({ token: 'tok', lastPort: 19520, fetchFn: allRejected }),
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
