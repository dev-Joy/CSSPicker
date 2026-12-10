import type { Layer3DNode, Layer3DSnapshot } from '@csspicker/shared';
import { resolve3DReactTarget } from '../../lib/edit-store/layer-3d-select';
import { TRUNCATED_BANNER_TEXT } from '../../lib/layer-3d/controller';
import type { NodePropsViewState } from '../../lib/layer-3d/use-node-props';
import { NodePropsPanel } from './NodePropsPanel';

// FR-13·FR-15 — 선택 노드 인스펙터: 이름·depth·sourceHint(file:line:column)·slotSelector·
// 라이브러리/Portal 배지·rect, 2D 하이라이트·이 층 편집(reactTarget 없으면 상위 폴백 안내), truncated 배너.
// INT-20261210-003123 FR-06·FR-07 — 선택 노드의 props/computed style·diff 를 기존 항목 아래에 덧붙인다.

export type LayerInspectorPanelProps = {
  readonly node: Layer3DNode | null;
  readonly snapshot: Layer3DSnapshot | null;
  readonly truncated?: boolean;
  readonly onHighlight: (node: Layer3DNode) => void;
  readonly onEdit: (node: Layer3DNode) => void;
  readonly nodePropsState?: NodePropsViewState;
  readonly onReloadProps?: () => void;
};

const badgeClass = 'rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-600';

export function LayerInspectorPanel({
  node,
  snapshot,
  truncated = false,
  onHighlight,
  onEdit,
  nodePropsState,
  onReloadProps,
}: LayerInspectorPanelProps) {
  const fallbackTarget =
    node !== null && snapshot !== null ? resolve3DReactTarget(node, snapshot) : null;
  const fallbackNode =
    node !== null && snapshot !== null && node.reactTarget === undefined && fallbackTarget !== null
      ? snapshot.nodes.find((candidate) => candidate.reactTarget === fallbackTarget)
      : undefined;
  const editDisabled = node === null || fallbackTarget === null;

  return (
    <section
      data-layer-inspector=""
      className="space-y-2 rounded border border-slate-200 p-2 text-xs"
      aria-label="3D 레이어 인스펙터"
    >
      {truncated ? (
        <p data-truncated-banner="" className="rounded bg-amber-50 p-1 text-[10px] text-amber-800">
          {TRUNCATED_BANNER_TEXT}
        </p>
      ) : null}

      {node === null ? (
        <p className="text-slate-400">3D 스테이지에서 층을 선택하세요.</p>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span data-inspector-name="" className="font-medium text-slate-700">
              {node.componentName}
            </span>
            <span className="flex gap-1">
              <span
                data-inspector-kind={node.isLibrary ? 'library' : 'user'}
                className={badgeClass}
              >
                {node.isLibrary ? '라이브러리' : '사용자'}
              </span>
              {node.portalGroupId === undefined ? null : (
                <span
                  data-inspector-portal=""
                  className={`${badgeClass} bg-fuchsia-100 text-fuchsia-700`}
                >
                  Portal
                </span>
              )}
              {node.slotSelector === undefined ? null : (
                <span
                  data-inspector-slot=""
                  className={`${badgeClass} bg-amber-100 text-amber-800`}
                >
                  슬롯
                </span>
              )}
            </span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-slate-600">
            <dt>depth</dt>
            <dd data-inspector-depth="">{node.depth}</dd>
            <dt>source</dt>
            <dd data-inspector-source="" className="truncate">
              {node.sourceHint ?? '위치 미확인'}
            </dd>
            <dt>slot</dt>
            <dd data-inspector-slot-selector="" className="truncate">
              {node.slotSelector ?? '—'}
            </dd>
            <dt>rect</dt>
            <dd data-inspector-rect="">
              {`${Math.round(node.rect.x)}, ${Math.round(node.rect.y)} · ${Math.round(node.rect.width)}×${Math.round(node.rect.height)}`}
            </dd>
          </dl>

          {node.reactTarget === undefined && fallbackTarget !== null ? (
            <p data-edit-fallback="" className="rounded bg-slate-50 p-1 text-[10px] text-slate-500">
              이 층에 React 타깃이 없어 상위 노드({fallbackNode?.componentName ?? '상위 컴포넌트'}
              )로 폴백합니다.
            </p>
          ) : null}
          {fallbackTarget === null ? (
            <p
              data-edit-unavailable=""
              className="rounded bg-amber-50 p-1 text-[10px] text-amber-800"
            >
              편집할 수 있는 React 타깃을 찾지 못했습니다 — 2D Pick으로 상위 요소를 선택하세요.
            </p>
          ) : null}

          <div className="flex gap-1">
            <button
              type="button"
              data-highlight-node=""
              className={buttonClass}
              onClick={() => onHighlight(node)}
            >
              2D 하이라이트
            </button>
            <button
              type="button"
              data-edit-node=""
              disabled={editDisabled}
              className={`${buttonClass} disabled:opacity-50`}
              onClick={() => onEdit(node)}
            >
              이 층 편집
            </button>
          </div>

          <NodePropsPanel
            nodeId={node.nodeId}
            state={nodePropsState ?? { kind: 'idle' }}
            {...(onReloadProps === undefined ? {} : { onReload: onReloadProps })}
          />
        </>
      )}
    </section>
  );
}

const buttonClass =
  'rounded border border-slate-300 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50';
