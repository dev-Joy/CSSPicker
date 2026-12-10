import { useEffect, useState } from 'react';
import type { Layer3DNode, Layer3DSnapshot } from '@csspicker/shared';
import {
  buildScreenshotCropTextures,
  createBrowserScreenshotCropDeps,
  revokeScreenshotCropTextures,
  type ScreenshotCropDeps,
  type ScreenshotCropTexture,
} from './screenshot-crop';

// INT-20261209-165953 FR-05·NFR-06·R-04 — 스냅샷 단위로 1회 크롭 텍스처를 만들고,
// 스냅샷 교체·언마운트 시 abort 와 blob URL 전체 revoke 를 수행한다.

export type ScreenshotCropInput = {
  readonly dataUrl: string | undefined;
  readonly nodes: readonly Layer3DNode[];
  readonly viewport: Layer3DSnapshot['viewport'];
};

const EMPTY_TEXTURES: ReadonlyMap<string, ScreenshotCropTexture> = new Map();

let browserDeps: ScreenshotCropDeps | null | undefined;

/** OffscreenCanvas·createImageBitmap 이 없는 환경(happy-dom 등)이면 null. */
const browserDepsOf = (): ScreenshotCropDeps | null => {
  if (browserDeps === undefined) {
    browserDeps =
      typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined'
        ? null
        : createBrowserScreenshotCropDeps();
  }
  return browserDeps;
};

type CropResult = {
  readonly input: ScreenshotCropInput;
  readonly deps: ScreenshotCropDeps | undefined;
  readonly textures: ReadonlyMap<string, ScreenshotCropTexture>;
};

export type ScreenshotCropState = {
  readonly textures: ReadonlyMap<string, ScreenshotCropTexture>;
  /** 크롭 대상이 있고 현재 입력에 대한 결과가 아직 없으면 true(배지 깜빡임 방지용). */
  readonly pending: boolean;
};

export const useScreenshotCropTextures = (
  input: ScreenshotCropInput,
  deps?: ScreenshotCropDeps,
): ScreenshotCropState => {
  const { dataUrl, nodes, viewport } = input;
  const [result, setResult] = useState<CropResult | null>(null);

  useEffect(() => {
    const resolved = deps ?? browserDepsOf();
    if (dataUrl === undefined || dataUrl.length === 0 || nodes.length === 0 || resolved === null) {
      return undefined;
    }
    const controller = new AbortController();
    let built: ReadonlyMap<string, ScreenshotCropTexture> | null = null;
    void buildScreenshotCropTextures(
      { dataUrl, nodes, viewport, signal: controller.signal },
      resolved,
    ).then(
      (textures) => {
        if (controller.signal.aborted) {
          revokeScreenshotCropTextures(textures, resolved.revokeObjectURL);
          return;
        }
        built = textures;
        setResult({ input: { dataUrl, nodes, viewport }, deps, textures });
      },
      () => {
        // 실패해도 대기 상태가 남지 않도록 빈 결과로 확정한다.
        if (!controller.signal.aborted) {
          setResult({ input: { dataUrl, nodes, viewport }, deps, textures: EMPTY_TEXTURES });
        }
      },
    );
    return () => {
      controller.abort();
      if (built !== null) {
        revokeScreenshotCropTextures(built, resolved.revokeObjectURL);
        built = null;
      }
    };
  }, [dataUrl, nodes, viewport, deps]);

  // 입력이 바뀐 뒤 새 결과가 오기 전에는 이전(이미 revoke 된) 텍스처를 쓰지 않는다.
  if (
    result === null ||
    result.input.dataUrl !== dataUrl ||
    result.input.nodes !== nodes ||
    result.input.viewport !== viewport ||
    result.deps !== deps
  ) {
    const pending =
      dataUrl !== undefined &&
      dataUrl.length > 0 &&
      nodes.length > 0 &&
      (deps ?? browserDepsOf()) !== null;
    return { textures: EMPTY_TEXTURES, pending };
  }
  return { textures: result.textures, pending: false };
};
