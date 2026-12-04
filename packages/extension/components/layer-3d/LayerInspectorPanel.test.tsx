import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../../lib/testing/render';
import { create3DNode, create3DSnapshot, test3DReactTarget } from '../../lib/testing/layer-3d';
import { TRUNCATED_BANNER_TEXT } from '../../lib/layer-3d/controller';
import { LayerInspectorPanel } from './LayerInspectorPanel';

afterEach(() => {
  cleanupDom();
});

const baseProps = {
  onHighlight: () => undefined,
  onEdit: () => undefined,
};

describe('LayerInspectorPanel', () => {
  it('shows the selected node contract fields and badges', () => {
    const node = create3DNode({
      nodeId: 'slot-1',
      componentName: 'MuiOutlinedInput',
      depth: 3,
      sourceHint: 'src/components/Input.tsx:18:7',
      slotSelector: ':scope > .outline',
      isLibrary: true,
      portalGroupId: 'p1',
      rect: { x: 12.4, y: 20.6, width: 80, height: 40 },
      reactTarget: test3DReactTarget,
    });
    const { container } = render(
      <LayerInspectorPanel
        {...baseProps}
        node={node}
        snapshot={create3DSnapshot({ nodes: [node] })}
      />,
    );

    expect(container.querySelector('[data-inspector-name]')?.textContent).toBe('MuiOutlinedInput');
    expect(container.querySelector('[data-inspector-depth]')?.textContent).toBe('3');
    expect(container.querySelector('[data-inspector-source]')?.textContent).toBe(
      'src/components/Input.tsx:18:7',
    );
    expect(container.querySelector('[data-inspector-slot-selector]')?.textContent).toBe(
      ':scope > .outline',
    );
    expect(container.querySelector('[data-inspector-rect]')?.textContent).toBe('12, 21 · 80×40');
    expect(container.querySelector('[data-inspector-portal]')?.textContent).toBe('Portal');
    expect(container.querySelector('[data-inspector-slot]')?.textContent).toBe('슬롯');
    expect(container.querySelector('[data-inspector-kind]')?.textContent).toBe('라이브러리');
  });

  it('triggers 2D highlight and this-layer editing', () => {
    const onHighlight = vi.fn();
    const onEdit = vi.fn();
    const node = create3DNode({ reactTarget: test3DReactTarget });
    const { container } = render(
      <LayerInspectorPanel
        node={node}
        snapshot={create3DSnapshot({ nodes: [node] })}
        onHighlight={onHighlight}
        onEdit={onEdit}
      />,
    );

    act(() => {
      (container.querySelector('[data-highlight-node]') as HTMLButtonElement).click();
      (container.querySelector('[data-edit-node]') as HTMLButtonElement).click();
    });
    expect(onHighlight).toHaveBeenCalledWith(node);
    expect(onEdit).toHaveBeenCalledWith(node);
  });

  it('explains the parent fallback when the node has no react target', () => {
    const parent = create3DNode({ nodeId: 'parent', reactTarget: test3DReactTarget });
    const child = create3DNode({ nodeId: 'child', depth: 1, parentId: 'parent', childIds: [] });
    const { container } = render(
      <LayerInspectorPanel
        {...baseProps}
        node={child}
        snapshot={create3DSnapshot({ nodes: [parent, child] })}
      />,
    );

    expect(container.querySelector('[data-edit-fallback]')?.textContent).toContain('상위 노드');
    expect((container.querySelector('[data-edit-node]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('disables editing when no react target exists in the whole chain', () => {
    const orphan = create3DNode({ nodeId: 'orphan' });
    const { container } = render(
      <LayerInspectorPanel
        {...baseProps}
        node={orphan}
        snapshot={create3DSnapshot({ nodes: [orphan] })}
      />,
    );

    expect(container.querySelector('[data-edit-unavailable]')).not.toBeNull();
    expect((container.querySelector('[data-edit-node]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('renders the truncated banner for full-page snapshots', () => {
    const { container } = render(
      <LayerInspectorPanel
        {...baseProps}
        node={null}
        snapshot={create3DSnapshot({ mode: 'full-page', truncated: true })}
        truncated
      />,
    );

    expect(container.querySelector('[data-truncated-banner]')?.textContent).toBe(
      TRUNCATED_BANNER_TEXT,
    );
  });
});
