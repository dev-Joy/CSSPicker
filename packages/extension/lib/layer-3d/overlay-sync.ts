import type { Layer3DViewState } from '@csspicker/shared';

// FR-14 — Overlay 동기화 서명. 편집 초안(changes/rawCss) 뿐 아니라 viewState(카메라·Explode·Depth)
// 변화도 감지해 TOGGLE_OVERLAY_MODE 재전송 트리거로 쓸 수 있게 순수 함수로 분리한다.

export const viewStateSignatureOf = (viewState: Layer3DViewState): string =>
  [
    viewState.containerMode,
    viewState.cameraPreset,
    viewState.explodeGap,
    viewState.depthRange[0],
    viewState.depthRange[1],
    viewState.wrapperFilter,
    viewState.autoRecaptureOnEdit ? '1' : '0',
    viewState.showOffscreenNodes ? '1' : '0',
    viewState.selectedNodeId ?? '',
  ].join('|');

export const overlaySyncSignatureOf = (
  draftSignature: string,
  viewState: Layer3DViewState,
): string => `${viewStateSignatureOf(viewState)}\u0002${draftSignature}`;
