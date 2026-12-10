import type { Layer3DNode, LayerRect } from '@csspicker/shared';

// INT-20261209-165953 FR-05·FR-09·AC-04 — 기준 스크린샷에서 노드 rect 를 잘라 노드별 텍스처(blob URL)를 만든다.
// 배율은 DPR 값이 아니라 실제 이미지 크기 / 뷰포트 크기 비율을 쓴다(E-06). 브라우저 API 는 deps 로 주입한다.

export type CropSourceRect = {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
};

/** 노드 rect 기준 CSS px 배치(교집합 영역). */
export type CropPlacement = {
  readonly dx: number;
  readonly dy: number;
  readonly dw: number;
  readonly dh: number;
};

export type CropImageSource = {
  readonly width: number;
  readonly height: number;
  close?(): void;
};

export type ScreenshotCropTexture = CropPlacement & { readonly url: string };

export type ScreenshotCropDeps = {
  readonly loadImage: (dataUrl: string) => Promise<CropImageSource>;
  readonly cropToBlob: (image: CropImageSource, source: CropSourceRect) => Promise<Blob | null>;
  readonly createObjectURL: (blob: Blob) => string;
  readonly revokeObjectURL: (url: string) => void;
};

type Size = { readonly width: number; readonly height: number };

export const MIN_CROP_CSS_PX = 2 as const;

/** FR-09 — 크롭 텍스처 처리 상한(평면 상한과 동일 값). */
export const MAX_CROP_TEXTURE_NODES = 250 as const;

const isPositiveFinite = (value: number): boolean => Number.isFinite(value) && value > 0;

/** 뷰포트와 rect 의 교집합을 이미지 좌표(source)와 노드 기준 배치(placement)로 환산한다. */
export const computeCropRect = (
  rect: LayerRect,
  viewport: Size,
  image: Size,
): (CropSourceRect & CropPlacement) | null => {
  if (
    !isPositiveFinite(viewport.width) ||
    !isPositiveFinite(viewport.height) ||
    !isPositiveFinite(image.width) ||
    !isPositiveFinite(image.height) ||
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !isPositiveFinite(rect.width) ||
    !isPositiveFinite(rect.height)
  ) {
    return null;
  }
  const left = Math.max(0, rect.x);
  const top = Math.max(0, rect.y);
  const right = Math.min(viewport.width, rect.x + rect.width);
  const bottom = Math.min(viewport.height, rect.y + rect.height);
  const width = right - left;
  const height = bottom - top;
  if (width < MIN_CROP_CSS_PX || height < MIN_CROP_CSS_PX) {
    return null;
  }
  const kx = image.width / viewport.width;
  const ky = image.height / viewport.height;
  return {
    sx: left * kx,
    sy: top * ky,
    sw: width * kx,
    sh: height * ky,
    dx: left - rect.x,
    dy: top - rect.y,
    dw: width,
    dh: height,
  };
};

export const revokeScreenshotCropTextures = (
  textures: ReadonlyMap<string, ScreenshotCropTexture>,
  revoke: (url: string) => void,
): void => {
  for (const texture of textures.values()) {
    try {
      revoke(texture.url);
    } catch {
      // 이미 해제된 URL — 무시한다.
    }
  }
};

export const buildScreenshotCropTextures = async (
  input: {
    readonly dataUrl: string;
    readonly nodes: readonly Pick<Layer3DNode, 'nodeId' | 'rect' | 'isOffscreen'>[];
    readonly viewport: Size;
    readonly signal?: AbortSignal;
    readonly maxNodes?: number;
  },
  deps: ScreenshotCropDeps,
): Promise<ReadonlyMap<string, ScreenshotCropTexture>> => {
  const isAborted = (): boolean => input.signal?.aborted === true;
  const textures = new Map<string, ScreenshotCropTexture>();
  const discard = (): ReadonlyMap<string, ScreenshotCropTexture> => {
    revokeScreenshotCropTextures(textures, deps.revokeObjectURL);
    return new Map<string, ScreenshotCropTexture>();
  };
  if (isAborted() || input.dataUrl.length === 0) {
    return new Map<string, ScreenshotCropTexture>();
  }

  let image: CropImageSource;
  try {
    image = await deps.loadImage(input.dataUrl);
  } catch {
    return new Map<string, ScreenshotCropTexture>();
  }

  try {
    const limitRaw = input.maxNodes ?? MAX_CROP_TEXTURE_NODES;
    const limit = Number.isFinite(limitRaw) ? Math.max(0, Math.floor(limitRaw)) : 0;
    let processed = 0;
    for (const node of input.nodes) {
      if (isAborted()) {
        return discard();
      }
      if (processed >= limit) {
        break;
      }
      if (node.isOffscreen) {
        continue;
      }
      processed += 1;
      const crop = computeCropRect(node.rect, input.viewport, image);
      if (crop === null) {
        continue;
      }
      try {
        const blob = await deps.cropToBlob(image, {
          sx: crop.sx,
          sy: crop.sy,
          sw: crop.sw,
          sh: crop.sh,
        });
        if (isAborted()) {
          return discard();
        }
        if (blob === null) {
          continue;
        }
        textures.set(node.nodeId, {
          dx: crop.dx,
          dy: crop.dy,
          dw: crop.dw,
          dh: crop.dh,
          url: deps.createObjectURL(blob),
        });
      } catch {
        // 해당 노드만 건너뛴다.
      }
    }
    return isAborted() ? discard() : textures;
  } finally {
    try {
      image.close?.();
    } catch {
      // 해제 실패는 무시한다.
    }
  }
};

/** 브라우저 구현 — Image decode → ImageBitmap, OffscreenCanvas 로 교집합만 PNG blob 으로 자른다. */
export const createBrowserScreenshotCropDeps = (): ScreenshotCropDeps => ({
  loadImage: async (dataUrl) => {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    return createImageBitmap(img);
  },
  cropToBlob: async (image, source) => {
    if (typeof ImageBitmap === 'undefined' || !(image instanceof ImageBitmap)) {
      return null;
    }
    const width = Math.max(1, Math.round(source.sw));
    const height = Math.max(1, Math.round(source.sh));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (context === null) {
      return null;
    }
    context.drawImage(image, source.sx, source.sy, source.sw, source.sh, 0, 0, width, height);
    return canvas.convertToBlob({ type: 'image/png' });
  },
  createObjectURL: (blob) => URL.createObjectURL(blob),
  revokeObjectURL: (url) => URL.revokeObjectURL(url),
});
