import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Layer3DNode, Layer3DSnapshot } from '@csspicker/shared';
import { create3DNode, create3DSnapshot } from '../../lib/testing/layer-3d';
import { cleanupDom, render } from '../../lib/testing/render';
import { ComponentTreePanel, type ComponentTreePanelProps } from './ComponentTreePanel';

afterEach(() => {
  cleanupDom();
  vi.restoreAllMocks();
});

const snapshotOf = (): Layer3DSnapshot =>
  create3DSnapshot({
    nodes: [
      create3DNode({ nodeId: 'app', componentName: 'App', depth: 0, childIds: ['header', 'body'] }),
      create3DNode({
        nodeId: 'header',
        componentName: 'Header',
        depth: 1,
        parentId: 'app',
        childIds: ['nav'],
      }),
      create3DNode({ nodeId: 'nav', componentName: 'NavBar', depth: 2, parentId: 'header' }),
      create3DNode({
        nodeId: 'body',
        componentName: 'Body',
        depth: 1,
        parentId: 'app',
        childIds: ['card'],
      }),
      create3DNode({
        nodeId: 'card',
        componentName: 'MuiCard',
        depth: 2,
        parentId: 'body',
        isLibrary: true,
      }),
      create3DNode({
        nodeId: 'dialog',
        componentName: 'Dialog',
        depth: 1,
        portalGroupId: 'p1',
        isPortalRoot: true,
      }),
    ],
  });

const baseProps = (overrides: Partial<ComponentTreePanelProps> = {}): ComponentTreePanelProps => ({
  snapshot: snapshotOf(),
  selectedNodeId: null,
  onSelectNode: () => undefined,
  ...overrides,
});

const setSearch = (input: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

const rowIds = (container: HTMLElement): string[] =>
  [...container.querySelectorAll<HTMLElement>('[data-tree-node]')].map(
    (row) => row.getAttribute('data-tree-node') ?? '',
  );

/** NFR-05 — useDeferredValue 로 지연 반영된 행 렌더가 정착할 때까지 짧게 대기한다. */
const waitForRows = async (container: HTMLElement, expected: number): Promise<void> => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (rowIds(container).length === expected) {
      return;
    }
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  throw new Error(`행 렌더가 정착하지 않았습니다: ${rowIds(container).length} (기대 ${expected})`);
};

const SCALE_NODE_COUNT = 250;
const SCALE_MAX_DEPTH = 12;

/** AC-12 — 부모-자식 체인(depth 0~12) + 형제 혼합 250 노드 스냅샷(가상화 없는 전량 렌더 상한). */
const scaleSnapshotOf = (): Layer3DSnapshot => {
  const parentIdByNode = new Map<string, string | null>();
  const depthByNode = new Map<string, number>();
  const childIdsByParent = new Map<string, string[]>();

  const register = (nodeId: string, parentId: string | null, depth: number): void => {
    parentIdByNode.set(nodeId, parentId);
    depthByNode.set(nodeId, depth);
    if (parentId === null) {
      return;
    }
    const siblings = childIdsByParent.get(parentId);
    if (siblings === undefined) {
      childIdsByParent.set(parentId, [nodeId]);
    } else {
      siblings.push(nodeId);
    }
  };

  for (let depth = 0; depth <= SCALE_MAX_DEPTH; depth += 1) {
    register(`chain-${depth}`, depth === 0 ? null : `chain-${depth - 1}`, depth);
  }
  for (let index = SCALE_MAX_DEPTH + 1; index < SCALE_NODE_COUNT; index += 1) {
    const parentDepth = index % (SCALE_MAX_DEPTH + 1);
    register(`sibling-${index}`, `chain-${parentDepth}`, parentDepth + 1);
  }

  const nodes: Layer3DNode[] = [...depthByNode.keys()].map((nodeId) => {
    const depth = depthByNode.get(nodeId) ?? 0;
    return create3DNode({
      nodeId,
      componentName: nodeId.startsWith('chain-') ? `ChainNode${depth}` : `SiblingNode${nodeId}`,
      depth,
      parentId: parentIdByNode.get(nodeId) ?? null,
      childIds: childIdsByParent.get(nodeId) ?? [],
    });
  });

  return create3DSnapshot({ nodes });
};

describe('ComponentTreePanel (FR-05)', () => {
  it('renders the parent/child hierarchy with depth indentation, aria-level and kind badges', () => {
    const { container } = render(<ComponentTreePanel {...baseProps()} />);

    expect(container.querySelector('[role="tree"]')).not.toBeNull();
    expect(rowIds(container)).toEqual(['app', 'header', 'nav', 'body', 'card', 'dialog']);

    const nav = container.querySelector('[data-tree-node="nav"]') as HTMLElement;
    expect(nav.getAttribute('role')).toBe('treeitem');
    expect(nav.getAttribute('aria-level')).toBe('3');
    expect(nav.style.paddingLeft).toBe(`${4 + 2 * 12}px`);
    expect(container.querySelector('[data-tree-node="app"]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(
      container.querySelector('[data-tree-node="card"] [data-tree-badge="lib"]')?.textContent,
    ).toBe('lib');
    expect(
      container.querySelector('[data-tree-node="dialog"] [data-tree-badge="portal"]')?.textContent,
    ).toBe('portal');
    expect(container.querySelector('[data-tree-node="nav"] [data-tree-badge]')).toBeNull();
  });

  it('collapses and expands a subtree with aria-expanded', () => {
    const { container } = render(<ComponentTreePanel {...baseProps()} />);

    const appRow = container.querySelector('[data-tree-node="app"]') as HTMLElement;
    act(() => {
      (appRow.querySelector('[data-tree-toggle]') as HTMLButtonElement).click();
    });

    expect(rowIds(container)).toEqual(['app', 'dialog']);
    expect(container.querySelector('[data-tree-node="app"]')?.getAttribute('aria-expanded')).toBe(
      'false',
    );

    act(() => {
      (
        container.querySelector('[data-tree-node="app"] [data-tree-toggle]') as HTMLButtonElement
      ).click();
    });
    expect(rowIds(container)).toEqual(['app', 'header', 'nav', 'body', 'card', 'dialog']);
  });

  it('filters by component name, auto-expands ancestors and reports an empty result', () => {
    const { container } = render(<ComponentTreePanel {...baseProps()} />);
    setSearch(container.querySelector('[data-tree-search]') as HTMLInputElement, 'mui');

    // 대소문자 무시 + 조상(App/Body) 경로만 남는다.
    expect(rowIds(container)).toEqual(['app', 'body', 'card']);
    expect(container.querySelector('[data-tree-node="app"]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );

    setSearch(container.querySelector('[data-tree-search]') as HTMLInputElement, 'zzz');
    expect(container.querySelector('[data-tree-node]')).toBeNull();
    expect(container.querySelector('[data-tree-empty]')?.textContent).toBe(
      '일치하는 컴포넌트가 없습니다.',
    );
  });

  it('selects exactly once per row click and marks the selected row', () => {
    const onSelectNode = vi.fn();
    const { container } = render(<ComponentTreePanel {...baseProps({ onSelectNode })} />);

    act(() => {
      (container.querySelector('[data-tree-node="card"]') as HTMLElement).click();
    });
    expect(onSelectNode).toHaveBeenCalledTimes(1);
    expect(onSelectNode).toHaveBeenCalledWith('card');

    // 토글 버튼 클릭은 선택을 유발하지 않는다.
    act(() => {
      (
        container.querySelector('[data-tree-node="body"] [data-tree-toggle]') as HTMLButtonElement
      ).click();
    });
    expect(onSelectNode).toHaveBeenCalledTimes(1);

    const selected = render(<ComponentTreePanel {...baseProps({ selectedNodeId: 'nav' })} />);
    const navRow = selected.container.querySelector('[data-tree-node="nav"]') as HTMLElement;
    expect(navRow.getAttribute('aria-selected')).toBe('true');
    expect(navRow.getAttribute('aria-pressed')).toBe('true');
    expect(
      selected.container.querySelector('[data-tree-node="app"]')?.getAttribute('aria-selected'),
    ).toBe('false');
  });

  it('selects a row with Enter and Space for keyboard access', () => {
    const onSelectNode = vi.fn();
    const { container } = render(<ComponentTreePanel {...baseProps({ onSelectNode })} />);
    const row = container.querySelector('[data-tree-node="header"]') as HTMLElement;
    expect(row.tabIndex).toBe(0);

    act(() => {
      row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    act(() => {
      row.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    });
    expect(onSelectNode).toHaveBeenNthCalledWith(1, 'header');
    expect(onSelectNode).toHaveBeenNthCalledWith(2, 'header');
    expect(onSelectNode).toHaveBeenCalledTimes(2);
  });

  it('scrolls the externally selected row into view once', () => {
    const scrollIntoView = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    const mounted = render(<ComponentTreePanel {...baseProps()} />);
    expect(scrollIntoView).not.toHaveBeenCalled();

    mounted.rerender(<ComponentTreePanel {...baseProps({ selectedNodeId: 'card' })} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });

    mounted.rerender(<ComponentTreePanel {...baseProps({ selectedNodeId: 'card' })} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);

    mounted.rerender(<ComponentTreePanel {...baseProps({ selectedNodeId: 'nav' })} />);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it('clears the search when it hides the selected node and announces it', () => {
    const { container } = render(<ComponentTreePanel {...baseProps({ selectedNodeId: 'card' })} />);
    setSearch(container.querySelector('[data-tree-search]') as HTMLInputElement, 'nav');

    const search = container.querySelector('[data-tree-search]') as HTMLInputElement;
    expect(search.value).toBe('');
    expect(container.querySelector('[data-tree-filter-cleared]')?.textContent).toContain(
      '검색어를 지웠습니다',
    );
    expect(rowIds(container)).toContain('card');
  });

  it('renders all 250 nodes without virtualization and filters a matched subset (AC-12)', async () => {
    const { container } = render(
      <ComponentTreePanel {...baseProps({ snapshot: scaleSnapshotOf() })} />,
    );

    const allRows = rowIds(container);
    expect(allRows).toHaveLength(SCALE_NODE_COUNT);
    expect(allRows.filter((nodeId) => nodeId.startsWith('sibling-'))).toHaveLength(
      SCALE_NODE_COUNT - (SCALE_MAX_DEPTH + 1),
    );

    const startedAt = performance.now();
    setSearch(container.querySelector('[data-tree-search]') as HTMLInputElement, 'chain');
    const elapsedMs = performance.now() - startedAt;

    // 검색 결과는 ChainNode 경로(체인 13건)만 남고 SiblingNode 는 제외된다.
    // 검색어는 useDeferredValue 로 지연 반영되므로 정착 후 단언한다(NFR-05).
    await waitForRows(container, SCALE_MAX_DEPTH + 1);
    const filteredRows = rowIds(container);
    expect(filteredRows).toHaveLength(SCALE_MAX_DEPTH + 1);
    expect(filteredRows.every((nodeId) => nodeId.startsWith('chain-'))).toBe(true);
    // CI 변동을 피해 측정값은 기록하지 않고 관대한 상한만 단언한다(입력 즉시 반응).
    expect(elapsedMs).toBeLessThan(2000);
  });

  it('renders the truncated banner and an empty state for an empty snapshot', () => {
    const truncated = render(
      <ComponentTreePanel
        {...baseProps({ snapshot: create3DSnapshot({ nodes: [], truncated: true }) })}
        truncated
      />,
    );
    expect(truncated.container.querySelector('[data-tree-truncated]')).not.toBeNull();
    expect(truncated.container.querySelector('[data-tree-empty]')?.textContent).toBe(
      '표시할 노드가 없습니다.',
    );

    const missing = render(<ComponentTreePanel {...baseProps({ snapshot: null })} />);
    expect(missing.container.querySelector('[data-tree-empty]')).not.toBeNull();
    expect(missing.container.querySelector('[data-tree-node]')).toBeNull();
  });

  it('renders only the stage-visible node set, count notice and re-parents orphaned children (AC-08)', () => {
    // header 는 스테이지에서 숨겨짐(래퍼 접힘·뷰포트 밖) — 자식 nav 는 가장 가까운 가시 조상 app 아래로 붙는다.
    const { container } = render(
      <ComponentTreePanel
        {...baseProps({ visibleNodeIds: new Set(['app', 'nav', 'body', 'dialog']) })}
      />,
    );

    expect(rowIds(container)).toEqual(['app', 'nav', 'body', 'dialog']);
    const nav = container.querySelector('[data-tree-node="nav"]') as HTMLElement;
    expect(nav.getAttribute('aria-level')).toBe('2');
    expect(nav.style.paddingLeft).toBe(`${4 + 1 * 12}px`);

    const notice = container.querySelector('[data-tree-hidden-count]');
    expect(notice?.getAttribute('data-tree-hidden-count')).toBe('2');
    expect(notice?.textContent).toContain('숨겼습니다');

    // 검색어가 있어도 숨김 안내·숨김 집합은 유지된다.
    setSearch(container.querySelector('[data-tree-search]') as HTMLInputElement, 'nav');
    expect(rowIds(container)).toEqual(['app', 'nav']);
    expect(container.querySelector('[data-tree-hidden-count]')).not.toBeNull();
  });

  it('announces a selection outside the stage-visible set without selection marking (AC-08)', () => {
    const { container } = render(
      <ComponentTreePanel
        {...baseProps({
          selectedNodeId: 'card',
          visibleNodeIds: new Set(['app', 'header', 'nav', 'body', 'dialog']),
        })}
      />,
    );

    expect(container.querySelector('[data-tree-node="card"]')).toBeNull();
    expect(container.querySelector('[data-tree-selected="true"]')).toBeNull();
    expect(container.querySelector('[data-tree-selection-hidden]')?.textContent).toContain(
      '표시되지 않습니다',
    );
    expect(container.querySelector('[data-tree-hidden-count]')?.getAttribute('data-tree-hidden-count')).toBe(
      '1',
    );

    // 가시 집합 밖 선택은 검색어를 지우지 않는다(검색 결과만 좁힌다).
    setSearch(container.querySelector('[data-tree-search]') as HTMLInputElement, 'nav');
    expect((container.querySelector('[data-tree-search]') as HTMLInputElement).value).toBe('nav');
    expect(rowIds(container)).toEqual(['app', 'header', 'nav']);
    expect(container.querySelector('[data-tree-filter-cleared]')).toBeNull();
  });

  it('hides no row when the stage-visible set is absent (backward compatible)', () => {
    const { container } = render(<ComponentTreePanel {...baseProps()} />);
    expect(container.querySelector('[data-tree-hidden-count]')).toBeNull();
    expect(container.querySelector('[data-tree-selection-hidden]')).toBeNull();
    expect(rowIds(container)).toHaveLength(6);
  });
});
