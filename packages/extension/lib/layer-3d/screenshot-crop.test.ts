import { describe, expect, it, vi } from 'vitest';
import {
  MIN_CROP_CSS_PX,
  buildScreenshotCropTextures,
  computeCropRect,
  revokeScreenshotCropTextures,
  type CropImageSource,
  type ScreenshotCropDeps,
} from './screenshot-crop';

const VIEWPORT = { width: 1280, height: 900 };

const mockDeps = (image: CropImageSource = { width: 2560, height: 1800, close: vi.fn() }) => {
  let counter = 0;
  const deps = {
    loadImage: vi.fn(async () => image),
    cropToBlob: vi.fn(async () => new Blob(['x'], { type: 'image/png' })),
    createObjectURL: vi.fn(() => {
      counter += 1;
      return `blob:crop-${counter}`;
    }),
    revokeObjectURL: vi.fn(),
  } satisfies ScreenshotCropDeps;
  return { deps, image };
};

const node = (nodeId: string, rect: { x: number; y: number; width: number; height: number }) => ({
  nodeId,
  rect,
  isOffscreen: false,
});

describe('computeCropRect (INT-20261209-165953 AC-04)', () => {
  it('scales by the real image/viewport ratio (DPR 2)', () => {
    expect(
      computeCropRect({ x: 100, y: 50, width: 200, height: 80 }, VIEWPORT, {
        width: 2560,
        height: 1800,
      }),
    ).toEqual({ sx: 200, sy: 100, sw: 400, sh: 160, dx: 0, dy: 0, dw: 200, dh: 80 });
  });

  it('crops only the viewport intersection of a partially visible rect', () => {
    expect(
      computeCropRect({ x: -50, y: 860, width: 150, height: 100 }, VIEWPORT, {
        width: 1280,
        height: 900,
      }),
    ).toEqual({ sx: 0, sy: 860, sw: 100, sh: 40, dx: 50, dy: 0, dw: 100, dh: 40 });
  });

  it('returns null for rects fully outside, too small, or invalid input', () => {
    const image = { width: 1280, height: 900 };
    expect(computeCropRect({ x: 2000, y: 0, width: 100, height: 100 }, VIEWPORT, image)).toBeNull();
    expect(
      computeCropRect(
        { x: 1280 - (MIN_CROP_CSS_PX - 1), y: 0, width: 100, height: 100 },
        VIEWPORT,
        image,
      ),
    ).toBeNull();
    expect(
      computeCropRect({ x: Number.NaN, y: 0, width: 10, height: 10 }, VIEWPORT, image),
    ).toBeNull();
    expect(
      computeCropRect({ x: 0, y: 0, width: 10, height: 10 }, VIEWPORT, { width: 0, height: 900 }),
    ).toBeNull();
  });
});

describe('buildScreenshotCropTextures', () => {
  it('loads the image once, skips offscreen/outside nodes and closes the image', async () => {
    const { deps, image } = mockDeps();
    const textures = await buildScreenshotCropTextures(
      {
        dataUrl: 'data:image/png;base64,AAA',
        nodes: [
          node('a', { x: 0, y: 0, width: 100, height: 50 }),
          { ...node('off', { x: 0, y: 0, width: 100, height: 50 }), isOffscreen: true },
          node('outside', { x: 5000, y: 0, width: 100, height: 50 }),
          node('b', { x: 1200, y: 10, width: 200, height: 20 }),
        ],
        viewport: VIEWPORT,
      },
      deps,
    );

    expect(deps.loadImage).toHaveBeenCalledTimes(1);
    expect([...textures.keys()]).toEqual(['a', 'b']);
    expect(textures.get('a')).toEqual({ dx: 0, dy: 0, dw: 100, dh: 50, url: 'blob:crop-1' });
    expect(textures.get('b')).toMatchObject({ dx: 0, dy: 0, dw: 80, dh: 20 });
    expect(deps.cropToBlob).toHaveBeenNthCalledWith(1, image, { sx: 0, sy: 0, sw: 200, sh: 100 });
    expect(image.close).toHaveBeenCalledTimes(1);
  });

  it('honours maxNodes and skips nodes whose crop throws', async () => {
    const { deps } = mockDeps();
    deps.cropToBlob.mockRejectedValueOnce(new Error('boom'));
    const textures = await buildScreenshotCropTextures(
      {
        dataUrl: 'data:image/png;base64,AAA',
        nodes: [
          node('a', { x: 0, y: 0, width: 10, height: 10 }),
          node('b', { x: 0, y: 0, width: 10, height: 10 }),
          node('c', { x: 0, y: 0, width: 10, height: 10 }),
        ],
        viewport: VIEWPORT,
        maxNodes: 2,
      },
      deps,
    );
    expect([...textures.keys()]).toEqual(['b']);
    expect(deps.cropToBlob).toHaveBeenCalledTimes(2);
  });

  it('revokes every created URL and returns an empty map when aborted mid-way', async () => {
    const { deps } = mockDeps();
    const controller = new AbortController();
    let calls = 0;
    deps.cropToBlob.mockImplementation(async () => {
      calls += 1;
      if (calls === 3) {
        controller.abort();
      }
      return new Blob(['x']);
    });
    const textures = await buildScreenshotCropTextures(
      {
        dataUrl: 'data:image/png;base64,AAA',
        nodes: ['a', 'b', 'c', 'd'].map((id) => node(id, { x: 0, y: 0, width: 10, height: 10 })),
        viewport: VIEWPORT,
        signal: controller.signal,
      },
      deps,
    );
    expect(textures.size).toBe(0);
    expect(deps.createObjectURL).toHaveBeenCalledTimes(2);
    expect(deps.revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(deps.revokeObjectURL).toHaveBeenCalledWith('blob:crop-1');
    expect(deps.revokeObjectURL).toHaveBeenCalledWith('blob:crop-2');
  });

  it('returns an empty map when the image fails to load', async () => {
    const { deps } = mockDeps();
    deps.loadImage.mockRejectedValueOnce(new Error('decode'));
    const textures = await buildScreenshotCropTextures(
      {
        dataUrl: 'data:image/png;base64,AAA',
        nodes: [node('a', { x: 0, y: 0, width: 10, height: 10 })],
        viewport: VIEWPORT,
      },
      deps,
    );
    expect(textures.size).toBe(0);
    expect(deps.cropToBlob).not.toHaveBeenCalled();
  });
});

describe('revokeScreenshotCropTextures', () => {
  it('revokes each texture URL once', () => {
    const revoke = vi.fn();
    revokeScreenshotCropTextures(
      new Map([
        ['a', { dx: 0, dy: 0, dw: 1, dh: 1, url: 'blob:a' }],
        ['b', { dx: 0, dy: 0, dw: 1, dh: 1, url: 'blob:b' }],
      ]),
      revoke,
    );
    expect(revoke).toHaveBeenCalledTimes(2);
    expect(revoke.mock.calls.map(([url]) => url)).toEqual(['blob:a', 'blob:b']);
  });
});
