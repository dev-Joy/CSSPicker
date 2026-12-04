import { afterEach, describe, expect, it } from 'vitest';
import { HealthResponseSchema } from '@csspicker/shared';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';
import { draftInput } from '../testing/fixtures.js';

describe('GET /health', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
  });

  it('reports service, version and pending/claimed counts', async () => {
    daemon = await startTestDaemon();
    await daemon.json('POST', '/changes', { items: [draftInput(), draftInput()] });
    await daemon.json('POST', '/changes/claim', { limit: 1 });
    const res = await daemon.request({ path: '/health' });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(HealthResponseSchema.parse(res.json())).toEqual({
      ok: true,
      service: 'csspicker-daemon',
      version: '0.1.0',
      pendingCount: 1,
      claimedCount: 1,
    });
  });

  it('rejects other methods with 405', async () => {
    daemon = await startTestDaemon();
    const res = await daemon.request({ method: 'POST', path: '/health', body: '{}' });
    expect(res.status).toBe(405);
    expect(res.headers.allow).toBe('GET');
  });
});
