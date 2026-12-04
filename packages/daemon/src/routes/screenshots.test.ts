import { afterEach, describe, expect, it } from 'vitest';
import { ScreenshotUploadResponseSchema } from '@csspicker/shared';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';
import { createScreenshotStore } from './screenshots.js';

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('/screenshots', () => {
  let daemon: TestDaemon | undefined;
  afterEach(async () => {
    await daemon?.stop();
  });

  it('stores a base64 data URL and serves the image', async () => {
    daemon = await startTestDaemon();
    const res = await daemon.json('POST', '/screenshots', {
      dataUrl: `data:image/png;base64,${PNG_BYTES.toString('base64')}`,
    });
    expect(res.status).toBe(200);
    const { screenshotId } = ScreenshotUploadResponseSchema.parse(res.json());
    const image = await daemon.request({ path: `/screenshots/${screenshotId}` });
    expect(image.status).toBe(200);
    expect(image.headers['content-type']).toBe('image/png');
    expect(image.body.equals(PNG_BYTES)).toBe(true);
  });

  it('rejects non-image data URLs and answers 404 for unknown ids', async () => {
    daemon = await startTestDaemon();
    for (const dataUrl of [
      'data:text/html;base64,PGI+',
      'https://example.com/a.png',
      'data:image/png;base64,***',
    ]) {
      expect((await daemon.json('POST', '/screenshots', { dataUrl })).status).toBe(400);
    }
    expect((await daemon.request({ path: '/screenshots/nope' })).status).toBe(404);
  });
});

describe('createScreenshotStore', () => {
  it('expires screenshots after the TTL', () => {
    let clock = 0;
    const store = createScreenshotStore({ now: () => clock, ttlMs: 100 });
    const id = store.add('image/png', PNG_BYTES);
    clock = 99;
    expect(store.get(id)).toBeDefined();
    clock = 100;
    expect(store.get(id)).toBeUndefined();
    store.sweep();
    expect(store.size()).toBe(0);
  });
});
