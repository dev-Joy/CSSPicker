import { useEffect, useMemo, useRef, useState } from 'react';
import type { Layer3DSnapshot, Layer3DViewState } from '@csspicker/shared';
import type { Snapshot3DResultPayload } from '../../lib/messages/types';
import { hasUsableCloneBundle } from '../../lib/layer-3d/direct-transport';
import type { Layer3DCloneBundle } from '../../lib/layer-3d/dom-clone-types';
import {
  assembleStageSrcdoc,
  prepareStageSrcdoc,
  type StagePlaneLayout,
} from '../../lib/layer-3d/stage-srcdoc';
import {
  cameraAnglesOf,
  composeSceneTransform,
  filterVisibleLayerNodes,
  fitScaleOf,
  portalBandZOf,
  spotlightOpacityOf,
  translateZOf,
} from '../../lib/layer-3d/scene-math';
import {
  cloneStatusOf,
  clonedNodeIdsOf,
  textureNoticeOf,
  textureSourceOf,
} from '../../lib/layer-3d/texture-source';
import type { ScreenshotCropDeps } from '../../lib/layer-3d/screenshot-crop';
import { useScreenshotCropTextures } from '../../lib/layer-3d/use-screenshot-crop-textures';
import { BillboardLabel } from './BillboardLabel';

// FR-13·§6.7 — 독립 CSS 3D Scene. perspective + transform-style: preserve-3d 는 이 컨테이너에만 적용하고
// 원본 페이지 DOM 에는 어떤 3D transform 도 주입하지 않는다(NFR-04).
// 노드별 absolute rect · translateZ(depth * explodeGap) · Portal Z 밴드 · 컬러 코딩 · Spotlight 딤.

export type Scene3DRotation = {
  readonly rotateX: number;
  readonly rotateZ: number;
};

export type Scene3DStageProps = {
  readonly snapshot: Layer3DSnapshot;
  readonly viewState: Layer3DViewState;
  readonly cloneBundle?: Layer3DCloneBundle | null;
  readonly isDragging?: boolean;
  readonly spotlight?: boolean;
  readonly zoom?: number;
  readonly pan?: { readonly x: number; readonly y: number };
  readonly extraRotation?: Scene3DRotation;
  /** E-16 — baseScreenshotDataUrl 이 없을 때의 캡처 실패 사유(그리드 폴백 배지). */
  readonly baseScreenshotError?: Snapshot3DResultPayload['baseScreenshotError'];
  /** INT-20261209-165953 FR-01 — 캡처 실패 원 오류 요약(배지 title 로만 노출, 메모리 전용). */
  readonly baseScreenshotErrorDetail?: string;
  /** 테스트 주입용 — 스크린샷 크롭 브라우저 의존(미지정 시 OffscreenCanvas 구현). */
  readonly cropDeps?: ScreenshotCropDeps;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onFocusNode?: (nodeId: string) => void;
  /** INT-20261210-003123 FR-04 — false 면 층 이름 라벨·Billboard 라벨 텍스트를 생략한다(판·배지는 유지). */
  readonly showLabels?: boolean;
  /**
   * AC-04 — 컨테이너 최소 높이(px). 좁은 창에서는 기본 240px 가 하단 컨트롤 바를 덮으므로 0 을 넘긴다.
   * 미지정 시 기존과 동일하게 240px 를 쓴다.
   */
  readonly minHeight?: number;
};

type LayerKind = 'user' | 'library' | 'slot' | 'portal';

// INT-20261210-003123 FR-02 — 라이트 배경 위 층 판: 흰 판 + 경계 + 그림자. kind 구분은 좌측 accent bar 로만 표시한다.
const PANEL_BORDER = '1px solid #e2e8f0';
const PANEL_SHADOW = '0 8px 24px rgba(15, 23, 42, 0.10)';
const SELECTED_RING = '0 0 0 2px #22d3ee';

const KIND_STYLE: Record<LayerKind, { readonly accent: string }> = {
  user: { accent: '3px solid #2563eb' },
  library: { accent: '3px dashed #7c3aed' },
  slot: { accent: '3px solid #d97706' },
  portal: { accent: '3px solid #db2777' },
};

const GRID_PATTERN = [
  'repeating-linear-gradient(0deg, rgba(148, 163, 184, 0.22) 0 1px, transparent 1px 24px)',
  'repeating-linear-gradient(90deg, rgba(148, 163, 184, 0.22) 0 1px, transparent 1px 24px)',
].join(', ');

type StageSize = { readonly width: number; readonly height: number };

/** stage-srcdoc 과 동일한 뷰포트 정규화(R-B1 — 바깥 판과 iframe 판 기하 일치). */
const safeViewportLength = (value: number): number =>
  Math.max(1, Number.isFinite(value) ? value : 1);

const kindOf = (node: Layer3DSnapshot['nodes'][number]): LayerKind => {
  if (node.portalGroupId !== undefined) {
    return 'portal';
  }
  if (node.slotSelector !== undefined && node.slotSelector.length > 0) {
    return 'slot';
  }
  return node.isLibrary ? 'library' : 'user';
};

const backdropOf = (snapshot: Layer3DSnapshot): string => {
  const dataUrl = snapshot.baseScreenshotDataUrl;
  if (dataUrl !== undefined && dataUrl.length > 0) {
    return `url("${dataUrl}")`;
  }
  return GRID_PATTERN;
};

export function Scene3DStage({
  snapshot,
  viewState,
  cloneBundle,
  isDragging = false,
  spotlight = true,
  zoom = 1,
  pan = { x: 0, y: 0 },
  extraRotation,
  baseScreenshotError,
  baseScreenshotErrorDetail,
  cropDeps,
  onSelectNode,
  onFocusNode,
  showLabels = true,
  minHeight = 240,
}: Scene3DStageProps) {
  const gap = viewState.explodeGap;
  const preset = viewState.cameraPreset;
  const angles = cameraAnglesOf(preset);

  // INT-20261209-165953 FR-07 — 스테이지 크기를 관측해 원본 뷰포트를 스테이지 중심에 맞춤 배율로 배치한다.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<StageSize | null>(null);
  useEffect(() => {
    const element = stageRef.current;
    if (element === null || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      const rect = entries.at(-1)?.contentRect;
      if (rect === undefined) {
        return;
      }
      // R-B2 — 1px 이상 바뀔 때만 갱신해 렌더 반복을 막는다.
      setStageSize((current) =>
        current !== null &&
        Math.abs(current.width - rect.width) < 1 &&
        Math.abs(current.height - rect.height) < 1
          ? current
          : { width: rect.width, height: rect.height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const vw = safeViewportLength(snapshot.viewport.width);
  const vh = safeViewportLength(snapshot.viewport.height);
  const fit = stageSize === null ? 1 : fitScaleOf(stageSize, { width: vw, height: vh });
  const sceneTransform = composeSceneTransform(preset, zoom * fit, pan, extraRotation);

  const backdrop = backdropOf(snapshot);
  const isScreenshot = snapshot.baseScreenshotDataUrl !== undefined;
  const cloneActive = hasUsableCloneBundle(cloneBundle);
  const backdropKind = isScreenshot ? 'screenshot' : cloneActive ? 'clone' : 'grid';

  const { visibleNodes, clusterCounts, maxBaseDepth } = useMemo(
    () => filterVisibleLayerNodes(snapshot, viewState),
    [snapshot, viewState],
  );
  const portalOrder = snapshot.portalGroupIds;

  // INT-20261209-165953 FR-03·FR-06 — 텍스처 판을 얻지 못한(outline) 노드가 있을 때만 원인 배지를 1회 표시한다.
  const cloned = useMemo(() => clonedNodeIdsOf(cloneBundle), [cloneBundle]);
  // FR-05·NFR-06 — 복제 평면이 없는 노드만 스냅샷 단위로 1회 크롭한다(드래그·필터 변경 시 재계산 없음).
  const cropNodes = useMemo(
    () =>
      cloneActive ? snapshot.nodes.filter((node) => !cloned.has(node.nodeId)) : snapshot.nodes,
    [snapshot.nodes, cloned, cloneActive],
  );
  const { textures: cropTextures, pending: cropPending } = useScreenshotCropTextures(
    {
      dataUrl: snapshot.baseScreenshotDataUrl,
      nodes: cropNodes,
      viewport: snapshot.viewport,
    },
    cropDeps,
  );
  // FR-06 — 뷰포트 밖 노드는 노드 단위 "뷰포트 밖" 배지(E-01)로만 안내하고 스테이지 배지 판정·비율에서 제외한다.
  const onscreenNodes = visibleNodes.filter((node) => !node.isOffscreen);
  const outlineNodeIds = new Set(
    onscreenNodes
      .filter((node) => textureSourceOf(node.nodeId, cloned, cropTextures) === 'outline')
      .map((node) => node.nodeId),
  );
  const outlineCount = outlineNodeIds.size;
  const notice = textureNoticeOf({
    ...(cloneBundle === undefined ? {} : { cloneBundle }),
    ...(baseScreenshotError === undefined ? {} : { baseScreenshotError }),
    outlineCount,
    totalCount: onscreenNodes.length,
    outlineNodeIds,
  });
  const cloneStatus = cloneStatusOf(cloneBundle);
  // 크롭이 진행 중이면 outline 판정이 확정되지 않았으므로 배지를 보류한다(깜빡임 방지).
  const showNotice = notice !== null && outlineCount > 0 && !cropPending;

  const portalZOf = (portalGroupId: string): number => {
    const index = Math.max(0, portalOrder.indexOf(portalGroupId));
    return portalBandZOf(maxBaseDepth, index, gap);
  };

  // 번들·스크린샷 단위 정제(스타일·평면 HTML·스크린샷)는 sceneTransform(휠 줌·리사이즈) 변경 시 재사용한다.
  const preparedSrcdoc = useMemo(() => {
    if (!cloneActive || cloneBundle === null || cloneBundle === undefined) {
      return null;
    }
    return prepareStageSrcdoc(cloneBundle, snapshot.baseScreenshotDataUrl);
  }, [cloneActive, cloneBundle, snapshot.baseScreenshotDataUrl]);

  // FR-05 LOD: 드래그 중에는 srcdoc 를 조립하지 않고 마지막 비드래그 srcdoc를 유지한다.
  const liveSrcdoc = useMemo(() => {
    if (preparedSrcdoc === null || isDragging) {
      return null;
    }
    const planeLayouts: StagePlaneLayout[] = visibleNodes.map((node) => {
      const selected = viewState.selectedNodeId === node.nodeId;
      const z =
        node.portalGroupId === undefined
          ? translateZOf(node.depth, gap)
          : portalBandZOf(maxBaseDepth, Math.max(0, portalOrder.indexOf(node.portalGroupId)), gap);
      const opacity =
        spotlight && viewState.selectedNodeId !== null ? spotlightOpacityOf(selected) : 1;
      return {
        nodeId: node.nodeId,
        x: node.rect.x,
        y: node.rect.y,
        width: Math.max(node.rect.width, 1),
        height: Math.max(node.rect.height, 1),
        z,
        opacity,
        selected,
      };
    });
    return assembleStageSrcdoc(preparedSrcdoc, {
      planes: planeLayouts,
      viewport: snapshot.viewport,
      sceneTransform,
    });
  }, [
    preparedSrcdoc,
    isDragging,
    visibleNodes,
    viewState.selectedNodeId,
    gap,
    maxBaseDepth,
    portalOrder,
    spotlight,
    snapshot.viewport,
    sceneTransform,
  ]);

  const [frozenSrcdoc, setFrozenSrcdoc] = useState<string | null>(null);
  if (!isDragging && liveSrcdoc !== frozenSrcdoc) {
    setFrozenSrcdoc(liveSrcdoc);
  }

  const srcdoc = cloneActive ? (isDragging ? frozenSrcdoc : liveSrcdoc) : null;

  // INT-20261209-165953 — sandbox iframe(OOPIF)는 첫 load 전에 srcdoc 이 재설정되면 문서 레이아웃이 0×0 으로
  // 고정된다. 첫 load 전 변경은 보류하고 load 후 최신 값을 1회 적용한다(iframe 언마운트 시 게이트 초기화).
  const [frameSrcdoc, setFrameSrcdoc] = useState<string | null>(null);
  const [frameLoaded, setFrameLoaded] = useState(false);
  if (srcdoc === null) {
    if (frameSrcdoc !== null || frameLoaded) {
      setFrameSrcdoc(null);
      setFrameLoaded(false);
    }
  } else if (frameSrcdoc === null || (frameLoaded && frameSrcdoc !== srcdoc)) {
    setFrameSrcdoc(srcdoc);
  }

  return (
    <div
      ref={stageRef}
      data-layer3d-stage=""
      aria-label="3D 레이어 뷰"
      style={{
        position: 'relative',
        height: '100%',
        minHeight: `${minHeight}px`,
        overflow: 'hidden',
        borderRadius: '6px',
        border: '1px solid #cbd5e1',
        background: '#f8fafc',
        perspective: '1200px',
        perspectiveOrigin: '50% 50%',
        touchAction: 'none',
      }}
    >
      {srcdoc === null ? null : (
        <iframe
          data-clone-stage=""
          title="3D 컴포넌트 복제 스테이지"
          sandbox=""
          srcDoc={frameSrcdoc ?? srcdoc}
          onLoad={() => setFrameLoaded(true)}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            border: 0,
            pointerEvents: 'none',
            background: 'transparent',
            visibility: isDragging ? 'hidden' : 'visible',
          }}
        />
      )}
      <div
        data-scene-root=""
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: `${vw}px`,
          height: `${vh}px`,
          marginLeft: `${-vw / 2}px`,
          marginTop: `${-vh / 2}px`,
          transform: sceneTransform,
          transformOrigin: 'center center',
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          data-scene-backdrop=""
          data-backdrop-kind={backdropKind}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: `${snapshot.viewport.width}px`,
            height: `${snapshot.viewport.height}px`,
            transform: 'translateZ(0px)',
            pointerEvents: 'none',
            backgroundImage: backdropKind === 'clone' ? 'none' : backdrop,
            backgroundSize: isScreenshot ? 'cover' : 'auto',
            backgroundRepeat: 'no-repeat',
            opacity: isScreenshot ? 0.45 : 0.6,
          }}
        />
        {visibleNodes.map((node) => {
          const kind = kindOf(node);
          const style = KIND_STYLE[kind];
          const selected = viewState.selectedNodeId === node.nodeId;
          const z =
            node.portalGroupId === undefined
              ? translateZOf(node.depth, gap)
              : portalZOf(node.portalGroupId);
          const opacity =
            spotlight && viewState.selectedNodeId !== null ? spotlightOpacityOf(selected) : 1;
          const clusterCount = clusterCounts.get(node.nodeId) ?? 0;
          // INT-20261209-165953 FR-04·E-03 — 노드 단위 텍스처 소스. 복제 평면이 있는 노드만 투명 히트박스.
          const source = textureSourceOf(node.nodeId, cloned, cropTextures);
          const crop = source === 'screenshot' ? cropTextures.get(node.nodeId) : undefined;
          const showTransparentHitbox = source === 'clone' && !isDragging;
          const border = showTransparentHitbox
            ? selected
              ? PANEL_BORDER
              : '1px solid transparent'
            : node.isOffscreen
              ? '1px dashed #f59e0b'
              : PANEL_BORDER;
          // absolute 자식은 padding box 기준이므로 크롭 배치를 테두리 두께만큼 보정한다.
          const borderWidth = Number.parseFloat(border) || 0;
          return (
            <button
              key={node.nodeId}
              type="button"
              data-node-id={node.nodeId}
              data-layer-kind={kind}
              data-node-depth={node.depth}
              data-offscreen={node.isOffscreen ? 'true' : 'false'}
              data-hitbox-mode={showTransparentHitbox ? 'transparent' : 'box'}
              data-texture-source={source}
              data-layer-kind-accent={style.accent}
              {...(node.portalGroupId === undefined
                ? {}
                : { 'data-portal-band': node.portalGroupId })}
              aria-pressed={selected}
              aria-label={`${node.componentName} (depth ${node.depth})`}
              onClick={() => onSelectNode(node.nodeId)}
              onDoubleClick={() => onFocusNode?.(node.nodeId)}
              style={{
                position: 'absolute',
                left: `${node.rect.x}px`,
                top: `${node.rect.y}px`,
                width: `${Math.max(node.rect.width, 1)}px`,
                height: `${Math.max(node.rect.height, 1)}px`,
                transform: `translateZ(${z}px)`,
                transformStyle: 'preserve-3d',
                opacity,
                border,
                borderLeft: style.accent,
                background:
                  showTransparentHitbox || crop !== undefined
                    ? 'transparent'
                    : node.isOffscreen
                      ? 'rgba(245, 158, 11, 0.08)'
                      : '#ffffff',
                borderRadius: '2px',
                boxShadow: selected ? `${SELECTED_RING}, ${PANEL_SHADOW}` : PANEL_SHADOW,
                cursor: 'pointer',
                padding: 0,
                willChange: 'transform',
                pointerEvents: 'auto',
              }}
            >
              {crop === undefined ? null : (
                <span
                  data-plane-texture="screenshot"
                  style={{
                    position: 'absolute',
                    left: `${crop.dx - borderWidth}px`,
                    top: `${crop.dy - borderWidth}px`,
                    width: `${crop.dw}px`,
                    height: `${crop.dh}px`,
                    backgroundImage: `url("${crop.url}")`,
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                    pointerEvents: 'none',
                  }}
                />
              )}
              {showLabels ? (
                <span
                  data-node-name=""
                  style={{
                    position: 'absolute',
                    left: '2px',
                    top: '2px',
                    font: '9px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
                    color: '#0f172a',
                    background: 'rgba(255, 255, 255, 0.92)',
                    border: '1px solid #e2e8f0',
                    padding: '0 2px',
                    borderRadius: '2px',
                  }}
                >
                  {node.componentName}
                </span>
              ) : null}
              {node.isOffscreen ? (
                <span
                  data-offscreen-badge=""
                  style={{
                    position: 'absolute',
                    right: '2px',
                    bottom: '2px',
                    font: '8px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
                    color: '#fef3c7',
                    background: '#b45309',
                    padding: '0 3px',
                    borderRadius: '2px',
                  }}
                >
                  뷰포트 밖
                </span>
              ) : null}
              {clusterCount > 1 ? (
                <span
                  data-cluster-badge=""
                  style={{
                    position: 'absolute',
                    right: '2px',
                    top: '2px',
                    font: '8px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
                    color: '#ede9fe',
                    background: '#6d28d9',
                    padding: '0 3px',
                    borderRadius: '2px',
                  }}
                >
                  +{clusterCount} wrappers
                </span>
              ) : null}
            </button>
          );
        })}
        {showLabels
          ? visibleNodes.map((node, index) => {
              const labelZ =
                node.portalGroupId === undefined
                  ? translateZOf(node.depth, gap) + 1
                  : portalZOf(node.portalGroupId) + 1;
              return (
                <div
                  key={`label-${node.nodeId}`}
                  style={{
                    position: 'absolute',
                    left: `${node.rect.x + (index % 2 === 0 ? node.rect.width : 0)}px`,
                    top: `${node.rect.y}px`,
                    transform: `translateZ(${labelZ}px)`,
                    pointerEvents: 'none',
                  }}
                >
                  <BillboardLabel
                    node={node}
                    cameraPreset={preset}
                    side={index % 2 === 0 ? 'right' : 'left'}
                  />
                </div>
              );
            })
          : null}
      </div>
      <span
        data-camera-angle=""
        style={{
          position: 'absolute',
          right: '6px',
          bottom: '4px',
          font: '9px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
          color: '#94a3b8',
        }}
      >
        {preset} · rotateX({angles.rotateX}°) rotateZ({angles.rotateZ}°)
      </span>
      {!showNotice ? null : (
        <span
          {...(baseScreenshotError === undefined
            ? {}
            : { 'data-capture-error': baseScreenshotError })}
          {...(cloneStatus !== 'usable' && notice.codes.includes(cloneStatus)
            ? { 'data-clone-fallback': cloneStatus }
            : {})}
          {...(baseScreenshotErrorDetail === undefined
            ? {}
            : {
                title: baseScreenshotErrorDetail,
                'data-capture-error-detail': baseScreenshotErrorDetail,
              })}
          role="status"
          style={{
            position: 'absolute',
            left: '6px',
            bottom: '22px',
            font: '10px/1.4 system-ui, sans-serif',
            color: '#fde68a',
            background: 'rgba(180, 83, 9, 0.82)',
            border: '1px solid rgba(251, 191, 36, 0.6)',
            borderRadius: '3px',
            padding: '1px 6px',
          }}
        >
          {notice.text}
        </span>
      )}
    </div>
  );
}
