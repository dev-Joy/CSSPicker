import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type { Layer3DNode, Layer3DSnapshot } from '@csspicker/shared';
import { TRUNCATED_BANNER_TEXT } from '../../lib/layer-3d/controller';

// INT-20261210-003123 FR-05 — 좌측 컴포넌트 트리: parentId/childIds/depth 계층 + 컴포넌트명 검색 + 단일 선택.
// 250 노드 상한 전제이므로 가상화 없이 전부 렌더하되 행은 버튼 1개 + 텍스트로 경량 유지한다.
// 행 필터 계산은 검색어를 useDeferredValue 로 지연 반영한다(입력 필드는 즉시 반응, NFR-05).
// 선택 상태는 소유하지 않는다(controller.selectedNodeId 단일 소유) — 선택 이벤트만 위로 올린다.

export type ComponentTreePanelProps = {
  readonly snapshot: Layer3DSnapshot | null;
  readonly selectedNodeId: string | null;
  readonly truncated?: boolean;
  /**
   * AC-08 — 3D 스테이지와 동일한 가시 노드 집합(없으면 기존처럼 전량 렌더).
   * 주어지면 이 집합 밖의 노드는 행에서 숨기고, 숨김 수·선택 숨김을 안내한다.
   */
  readonly visibleNodeIds?: ReadonlySet<string>;
  readonly onSelectNode: (nodeId: string) => void;
};

type TreeRow = {
  readonly node: Layer3DNode;
  readonly depth: number;
  readonly hasChildren: boolean;
  readonly expanded: boolean;
};

const INDENT_PX = 12;
const MAX_INDENT_DEPTH = 16;

const ancestorsOf = (node: Layer3DNode, byId: ReadonlyMap<string, Layer3DNode>): string[] => {
  const ids: string[] = [];
  let current = node.parentId === null ? null : (byId.get(node.parentId) ?? null);
  let guard = 0;
  while (current !== null && guard <= byId.size) {
    ids.push(current.nodeId);
    current = current.parentId === null ? null : (byId.get(current.parentId) ?? null);
    guard += 1;
  }
  return ids;
};

/** 검색어가 있으면 매칭 노드 + 그 조상만 남기고, 조상 경로는 자동으로 펼친다. */
const visibleRowsOf = (
  nodes: readonly Layer3DNode[],
  query: string,
  collapsedIds: ReadonlySet<string>,
): readonly TreeRow[] => {
  const byId = new Map<string, Layer3DNode>();
  for (const node of nodes) {
    byId.set(node.nodeId, node);
  }

  const childrenOf = new Map<string | null, Layer3DNode[]>();
  for (const node of nodes) {
    const parentId = node.parentId !== null && byId.has(node.parentId) ? node.parentId : null;
    const siblings = childrenOf.get(parentId);
    if (siblings === undefined) {
      childrenOf.set(parentId, [node]);
    } else {
      siblings.push(node);
    }
  }

  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  const keep = new Set<string>();
  if (searching) {
    for (const node of nodes) {
      if (!node.componentName.toLowerCase().includes(needle)) {
        continue;
      }
      keep.add(node.nodeId);
      for (const ancestorId of ancestorsOf(node, byId)) {
        keep.add(ancestorId);
      }
    }
  } else {
    for (const node of nodes) {
      keep.add(node.nodeId);
    }
  }

  const rows: TreeRow[] = [];
  const walk = (parentId: string | null, depth: number): void => {
    for (const node of childrenOf.get(parentId) ?? []) {
      if (!keep.has(node.nodeId)) {
        continue;
      }
      const childNodes = childrenOf.get(node.nodeId) ?? [];
      const hasChildren = childNodes.some((child) => keep.has(child.nodeId));
      // 검색 중에는 매칭 경로를 항상 펼쳐 결과가 보이게 한다.
      const expanded = hasChildren && (searching || !collapsedIds.has(node.nodeId));
      rows.push({ node, depth, hasChildren, expanded });
      if (expanded) {
        walk(node.nodeId, depth + 1);
      }
    }
  };
  walk(null, 0);
  return rows;
};

const badgeStyle = (
  color: string,
  background: string,
): { readonly color: string; readonly background: string; readonly font: string } => ({
  color,
  background,
  font: '8px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
});

/**
 * AC-08 — 가시 집합이 주어지면 그 노드만 남기고, 부모가 숨겨진 노드는 가장 가까운 가시 조상 아래로
 * 다시 붙인다(행 계층·들여쓰기를 가시 집합 안에서 유지). 이상 parentId·순환에서도 루트로 귀결된다.
 */
const restrictToVisibleNodes = (
  nodes: readonly Layer3DNode[],
  visibleNodeIds: ReadonlySet<string>,
): readonly Layer3DNode[] => {
  const byId = new Map<string, Layer3DNode>();
  for (const node of nodes) {
    byId.set(node.nodeId, node);
  }

  const visible: Layer3DNode[] = [];
  for (const node of nodes) {
    if (!visibleNodeIds.has(node.nodeId)) {
      continue;
    }
    let parentId: string | null = node.parentId;
    let guard = 0;
    while (parentId !== null && !visibleNodeIds.has(parentId)) {
      if (guard >= byId.size) {
        parentId = null;
        break;
      }
      parentId = byId.get(parentId)?.parentId ?? null;
      guard += 1;
    }
    visible.push(parentId === node.parentId ? node : { ...node, parentId });
  }
  return visible;
};

export function ComponentTreePanel({
  snapshot,
  selectedNodeId,
  truncated = false,
  visibleNodeIds,
  onSelectNode,
}: ComponentTreePanelProps) {
  const [query, setQuery] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [filterCleared, setFilterCleared] = useState(false);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const lastScrolledRef = useRef<string | null>(null);

  const nodes = useMemo(() => snapshot?.nodes ?? [], [snapshot]);
  const visibleNodes = useMemo(
    () => (visibleNodeIds === undefined ? nodes : restrictToVisibleNodes(nodes, visibleNodeIds)),
    [nodes, visibleNodeIds],
  );
  // 검색어는 입력 즉시 반영하되, 250행 필터 계산은 지연 렌더로 분리한다(NFR-05).
  const deferredQuery = useDeferredValue(query);
  const rows = useMemo(
    () => visibleRowsOf(visibleNodes, deferredQuery, collapsedIds),
    [visibleNodes, deferredQuery, collapsedIds],
  );
  const hiddenCount = useMemo(() => {
    if (visibleNodeIds === undefined) {
      return 0;
    }
    let hidden = 0;
    for (const node of nodes) {
      if (!visibleNodeIds.has(node.nodeId)) {
        hidden += 1;
      }
    }
    return hidden;
  }, [nodes, visibleNodeIds]);

  const selectedExists =
    selectedNodeId !== null && nodes.some((node) => node.nodeId === selectedNodeId);
  // 스테이지 가시 집합 밖(래퍼 접힘·뷰포트 밖) 선택 — 행이 없으므로 별도 안내 1줄로 대신한다.
  const selectionOutsideStage =
    selectedNodeId !== null &&
    selectedExists &&
    visibleNodeIds !== undefined &&
    !visibleNodeIds.has(selectedNodeId);
  const selectedVisible =
    selectedNodeId !== null && rows.some((row) => row.node.nodeId === selectedNodeId);

  // 검색으로 선택 노드가 사라지면 무음 미표시 대신 검색어를 비우고 1회 안내한다.
  // (가시 집합 밖 선택은 검색과 무관하므로 검색어를 지우지 않는다.)
  useEffect(() => {
    if (deferredQuery === '' || !selectedExists || selectionOutsideStage || selectedVisible) {
      return;
    }
    setQuery('');
    setFilterCleared(true);
  }, [deferredQuery, selectedExists, selectionOutsideStage, selectedVisible]);

  // 외부(3D 스테이지) 선택 변경 시 해당 행을 보이는 위치로 스크롤한다.
  useEffect(() => {
    if (selectedNodeId === null) {
      lastScrolledRef.current = null;
      return;
    }
    if (lastScrolledRef.current === selectedNodeId) {
      return;
    }
    const row = rowRefs.current.get(selectedNodeId);
    if (row === undefined) {
      // 접힘·검색으로 행이 없으면 스크롤하지 않고 다음 기회로 미룬다.
      return;
    }
    lastScrolledRef.current = selectedNodeId;
    if (typeof row.scrollIntoView === 'function') {
      row.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedNodeId, rows]);

  const handleSearchChange = (event: ChangeEvent<HTMLInputElement>): void => {
    setQuery(event.target.value);
    setFilterCleared(false);
  };

  const toggleNode = (nodeId: string): void => {
    setCollapsedIds((current) => {
      const next = new Set(current);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  const handleRowKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>, nodeId: string): void => {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectNode(nodeId);
    }
  };

  const registerRow = (nodeId: string, element: HTMLDivElement | null): void => {
    if (element === null) {
      rowRefs.current.delete(nodeId);
    } else {
      rowRefs.current.set(nodeId, element);
    }
  };

  return (
    <section
      data-component-tree=""
      className="flex min-h-0 flex-col gap-1 p-2 text-xs"
      aria-label="컴포넌트 트리"
    >
      <input
        type="search"
        data-tree-search=""
        aria-label="컴포넌트 검색"
        placeholder="컴포넌트 검색"
        value={query}
        onChange={handleSearchChange}
        className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
      />

      {hiddenCount > 0 ? (
        <p
          data-tree-hidden-count={hiddenCount}
          role="status"
          className="rounded bg-slate-100 px-2 py-1 text-[11px] text-slate-600"
        >
          {`래퍼 접힘·뷰포트 밖 노드 ${hiddenCount}개는 3D 스테이지에 표시되지 않아 숨겼습니다.`}
        </p>
      ) : null}

      {truncated ? (
        <p
          data-tree-truncated=""
          className="rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800"
        >
          {TRUNCATED_BANNER_TEXT}
        </p>
      ) : null}

      {filterCleared ? (
        <p data-tree-filter-cleared="" role="status" className="px-1 text-[11px] text-amber-700">
          선택한 노드가 보이도록 검색어를 지웠습니다.
        </p>
      ) : null}

      {selectionOutsideStage ? (
        <p data-tree-selection-hidden="" role="status" className="px-1 text-[11px] text-slate-500">
          선택한 노드는 래퍼 접힘·뷰포트 밖이라 3D 스테이지에 표시되지 않습니다.
        </p>
      ) : null}

      {rows.length === 0 ? (
        <p data-tree-empty="" className="px-1 py-1 text-slate-500">
          {query.trim() === '' ? '표시할 노드가 없습니다.' : '일치하는 컴포넌트가 없습니다.'}
        </p>
      ) : (
        <div role="tree" aria-label="컴포넌트 트리" className="min-h-0 flex-1 overflow-auto">
          {rows.map((row) => {
            const selected = row.node.nodeId === selectedNodeId;
            const portal = row.node.portalGroupId !== undefined;
            return (
              <div
                key={row.node.nodeId}
                ref={(element) => registerRow(row.node.nodeId, element)}
                role="treeitem"
                aria-level={row.depth + 1}
                aria-selected={selected}
                aria-pressed={selected}
                {...(row.hasChildren ? { 'aria-expanded': row.expanded } : {})}
                data-tree-node={row.node.nodeId}
                data-tree-selected={selected ? 'true' : 'false'}
                tabIndex={0}
                onClick={() => onSelectNode(row.node.nodeId)}
                onKeyDown={(event) => handleRowKeyDown(event, row.node.nodeId)}
                className={
                  selected
                    ? 'flex cursor-pointer items-center gap-1 rounded bg-cyan-50 px-1 py-0.5 text-slate-900'
                    : 'flex cursor-pointer items-center gap-1 rounded px-1 py-0.5 text-slate-700 hover:bg-slate-100'
                }
                style={{
                  paddingLeft: `${4 + Math.min(row.depth, MAX_INDENT_DEPTH) * INDENT_PX}px`,
                }}
              >
                {row.hasChildren ? (
                  <button
                    type="button"
                    data-tree-toggle=""
                    aria-label={`${row.node.componentName} ${row.expanded ? '접기' : '펼치기'}`}
                    aria-expanded={row.expanded}
                    onClick={(event) => {
                      event.stopPropagation();
                      toggleNode(row.node.nodeId);
                    }}
                    className="w-3 shrink-0 text-slate-400"
                  >
                    {row.expanded ? '▾' : '▸'}
                  </button>
                ) : (
                  <span className="w-3 shrink-0" aria-hidden="true" />
                )}
                <span data-tree-name="" className="truncate">
                  {row.node.componentName}
                </span>
                {row.node.isLibrary ? (
                  <span data-tree-badge="lib" style={badgeStyle('#6d28d9', '#ede9fe')}>
                    lib
                  </span>
                ) : null}
                {portal ? (
                  <span data-tree-badge="portal" style={badgeStyle('#be185d', '#fce7f3')}>
                    portal
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
