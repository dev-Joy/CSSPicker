import type { Layer3DSnapshot, Layer3DViewState } from '@csspicker/shared';
import type { Snapshot3DResultPayload } from '../../lib/messages/types';
import {
  cameraAnglesOf,
  inDepthRange,
  portalBandZOf,
  sceneTransformOf,
  spotlightOpacityOf,
  translateZOf,
} from '../../lib/layer-3d/scene-math';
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
  readonly spotlight?: boolean;
  readonly zoom?: number;
  readonly pan?: { readonly x: number; readonly y: number };
  readonly extraRotation?: Scene3DRotation;
  /** E-16 — baseScreenshotDataUrl 이 없을 때의 캡처 실패 사유(그리드 폴백 배지). */
  readonly baseScreenshotError?: Snapshot3DResultPayload['baseScreenshotError'];
  readonly onSelectNode: (nodeId: string) => void;
};

type LayerKind = 'user' | 'library' | 'slot' | 'portal';

const KIND_STYLE: Record<LayerKind, { readonly border: string; readonly background: string }> = {
  user: { border: '1.5px solid #2563eb', background: 'rgba(37, 99, 235, 0.10)' },
  library: { border: '1.5px dashed #7c3aed', background: 'rgba(124, 58, 237, 0.10)' },
  slot: { border: '1.5px solid #d97706', background: 'rgba(217, 119, 6, 0.12)' },
  portal: { border: '1.5px solid #db2777', background: 'rgba(219, 39, 119, 0.12)' },
};

const GRID_PATTERN = [
  'repeating-linear-gradient(0deg, rgba(148, 163, 184, 0.22) 0 1px, transparent 1px 24px)',
  'repeating-linear-gradient(90deg, rgba(148, 163, 184, 0.22) 0 1px, transparent 1px 24px)',
].join(', ');

const CAPTURE_ERROR_LABEL: Readonly<Record<string, string>> = {
  'capture-failed': '캡처 실패',
  quota: '호출 한도 초과',
  unsupported: '지원되지 않는 탭',
};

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
  spotlight = true,
  zoom = 1,
  pan = { x: 0, y: 0 },
  extraRotation,
  baseScreenshotError,
  onSelectNode,
}: Scene3DStageProps) {
  const gap = viewState.explodeGap;
  const preset = viewState.cameraPreset;
  const angles = cameraAnglesOf(preset);
  const baseTransform = sceneTransformOf(preset, zoom, pan);
  const sceneTransform =
    extraRotation === undefined
      ? baseTransform
      : `${baseTransform} rotateX(${extraRotation.rotateX}deg) rotateZ(${extraRotation.rotateZ}deg)`;
  const backdrop = backdropOf(snapshot);
  const isScreenshot = snapshot.baseScreenshotDataUrl !== undefined;

  const hiddenIds = new Set<string>();
  const clusterCounts = new Map<string, number>();
  if (viewState.wrapperFilter === 'collapsed') {
    for (const cluster of snapshot.wrapperClusters) {
      if (cluster.expanded) {
        continue;
      }
      const [first, ...rest] = cluster.nodeIds;
      if (first === undefined) {
        continue;
      }
      for (const nodeId of rest) {
        hiddenIds.add(nodeId);
      }
      clusterCounts.set(first, cluster.nodeIds.length);
    }
  }

  const visibleNodes = snapshot.nodes.filter((node) => {
    if (hiddenIds.has(node.nodeId) || !inDepthRange(node.depth, viewState.depthRange)) {
      return false;
    }
    return viewState.showOffscreenNodes || !node.isOffscreen;
  });

  const maxBaseDepth = visibleNodes.reduce(
    (max, node) => (node.portalGroupId === undefined ? Math.max(max, node.depth) : max),
    0,
  );
  const portalOrder = snapshot.portalGroupIds;

  const portalZOf = (portalGroupId: string): number => {
    const index = Math.max(0, portalOrder.indexOf(portalGroupId));
    return portalBandZOf(maxBaseDepth, index, gap);
  };

  return (
    <div
      data-layer3d-stage=""
      aria-label="3D 레이어 뷰"
      style={{
        position: 'relative',
        minHeight: '340px',
        overflow: 'hidden',
        borderRadius: '6px',
        border: '1px solid #cbd5e1',
        background: '#0f172a',
        perspective: '1200px',
        perspectiveOrigin: `${snapshot.viewport.width / 2}px ${snapshot.viewport.height / 2}px`,
        touchAction: 'none',
      }}
    >
      <div
        data-scene-backdrop=""
        data-backdrop-kind={isScreenshot ? 'screenshot' : 'grid'}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: backdrop,
          backgroundSize: isScreenshot ? 'cover' : 'auto',
          backgroundRepeat: 'no-repeat',
          opacity: isScreenshot ? 0.45 : 0.6,
        }}
      />
      <div
        data-scene-root=""
        style={{
          position: 'absolute',
          inset: 0,
          transform: sceneTransform,
          transformOrigin: 'center center',
          transformStyle: 'preserve-3d',
        }}
      >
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
          return (
            <button
              key={node.nodeId}
              type="button"
              data-node-id={node.nodeId}
              data-layer-kind={kind}
              data-node-depth={node.depth}
              data-offscreen={node.isOffscreen ? 'true' : 'false'}
              {...(node.portalGroupId === undefined
                ? {}
                : { 'data-portal-band': node.portalGroupId })}
              aria-pressed={selected}
              aria-label={`${node.componentName} (depth ${node.depth})`}
              onClick={() => onSelectNode(node.nodeId)}
              style={{
                position: 'absolute',
                left: `${node.rect.x}px`,
                top: `${node.rect.y}px`,
                width: `${Math.max(node.rect.width, 1)}px`,
                height: `${Math.max(node.rect.height, 1)}px`,
                transform: `translateZ(${z}px)`,
                transformStyle: 'preserve-3d',
                opacity,
                border: node.isOffscreen ? '1px dashed #f59e0b' : style.border,
                background: node.isOffscreen ? 'rgba(245, 158, 11, 0.08)' : style.background,
                borderRadius: '2px',
                boxShadow: selected ? '0 0 0 2px #22d3ee' : 'none',
                cursor: 'pointer',
                padding: 0,
                willChange: 'transform',
                pointerEvents: 'auto',
              }}
            >
              <span
                data-node-name=""
                style={{
                  position: 'absolute',
                  left: '2px',
                  top: '2px',
                  font: '9px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
                  color: '#e2e8f0',
                  background: 'rgba(15, 23, 42, 0.7)',
                  padding: '0 2px',
                  borderRadius: '2px',
                }}
              >
                {node.componentName}
              </span>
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
        {visibleNodes.map((node, index) => {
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
        })}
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
      {baseScreenshotError === undefined ? null : (
        <span
          data-capture-error={baseScreenshotError}
          role="status"
          style={{
            position: 'absolute',
            left: '6px',
            top: '6px',
            font: '10px/1.4 system-ui, sans-serif',
            color: '#fde68a',
            background: 'rgba(180, 83, 9, 0.82)',
            border: '1px solid rgba(251, 191, 36, 0.6)',
            borderRadius: '3px',
            padding: '1px 6px',
          }}
        >
          스크린샷 캡처 실패 — 그리드 배경으로 표시 (
          {CAPTURE_ERROR_LABEL[baseScreenshotError] ?? baseScreenshotError})
        </span>
      )}
    </div>
  );
}
