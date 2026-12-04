import type { CameraPreset, Layer3DNode } from '@csspicker/shared';
import { billboardTransformOf } from '../../lib/layer-3d/scene-math';

// FR-13·E-19 — Billboard 라벨: 카메라 역회전으로 정면 지향, `file:line:column` 소스 힌트,
// 좁은 간격은 리더선으로 좌/우 외곽 슬롯에 분산한다. 원본 페이지 DOM 이 아닌 Scene 전용 스타일이다.

export type BillboardLabelSide = 'left' | 'right';

export type BillboardLabelProps = {
  readonly node: Layer3DNode;
  readonly cameraPreset: CameraPreset;
  readonly side: BillboardLabelSide;
  readonly maxWidth?: number;
};

const LEADER_WIDTH = 14;

export function BillboardLabel({ node, cameraPreset, side, maxWidth = 180 }: BillboardLabelProps) {
  const sourceHint = node.sourceHint ?? '';
  const text = sourceHint.length > 0 ? sourceHint : '위치 미확인';
  return (
    <div
      data-billboard-label={node.nodeId}
      data-side={side}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        display: 'flex',
        alignItems: 'center',
        flexDirection: side === 'left' ? 'row-reverse' : 'row',
        transform: billboardTransformOf(cameraPreset),
        transformOrigin: 'left top',
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      <div
        data-label-leader=""
        style={{
          width: `${LEADER_WIDTH}px`,
          height: '1px',
          background: '#94a3b8',
          flex: '0 0 auto',
        }}
      />
      <div
        data-label-body=""
        style={{
          maxWidth: `${maxWidth}px`,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          font: '10px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
          color: '#e2e8f0',
          background: 'rgba(15, 23, 42, 0.82)',
          border: '1px solid rgba(148, 163, 184, 0.5)',
          borderRadius: '3px',
          padding: '1px 4px',
        }}
      >
        <span data-label-name="" style={{ color: '#f8fafc' }}>
          {node.componentName}
        </span>
        <span data-label-source="" style={{ marginLeft: '4px', color: '#93c5fd' }}>
          {text}
        </span>
      </div>
    </div>
  );
}
