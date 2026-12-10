import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NODE_PROPS_MASKED_TEXT, PROPS_MAX_ENTRIES } from '../../lib/layer-3d/node-props';
import type { NodePropsViewState } from '../../lib/layer-3d/use-node-props';
import { cleanupDom, render } from '../../lib/testing/render';
import { NodePropsPanel, type NodePropsPanelProps } from './NodePropsPanel';

// INT-20261210-003123 FR-06·FR-07 — props/computed style 4상태·그룹 접이식·diff·마스킹·truncated 표시.

afterEach(() => {
  cleanupDom();
});

const ready = (
  overrides: Partial<Extract<NodePropsViewState, { kind: 'ready' }>> = {},
): NodePropsViewState => ({
  kind: 'ready',
  props: [
    { name: 'tone', kind: 'string', preview: 'calm', truncated: false },
    { name: 'count', kind: 'number', preview: '3', truncated: false },
  ],
  computedStyle: {
    display: 'flex',
    'margin-top': '4px',
    color: 'rgb(15, 23, 42)',
    'font-size': '12px',
    'border-radius': '4px',
  },
  truncated: false,
  diff: { props: {}, style: {} },
  ...overrides,
});

const baseProps = (overrides: Partial<NodePropsPanelProps> = {}): NodePropsPanelProps => ({
  nodeId: 'node-1',
  state: { kind: 'idle' },
  ...overrides,
});

describe('NodePropsPanel', () => {
  it('renders the idle guidance when nothing is selected', () => {
    const { container } = render(<NodePropsPanel {...baseProps()} />);
    expect(container.querySelector('[data-props-idle]')?.textContent).toBe(
      '노드를 선택하면 props와 스타일이 표시됩니다.',
    );
    expect(container.querySelector('[data-props-row]')).toBeNull();
  });

  it('renders a loading state', () => {
    const { container } = render(<NodePropsPanel {...baseProps({ state: { kind: 'loading' } })} />);
    expect(container.querySelector('[data-props-loading]')).not.toBeNull();
  });

  it('renders an error message with an optional retry button', () => {
    const onReload = vi.fn();
    const { container } = render(
      <NodePropsPanel
        {...baseProps({
          state: { kind: 'error', message: 'props를 가져올 수 없습니다' },
          onReload,
        })}
      />,
    );
    expect(container.querySelector('[data-props-error]')?.textContent).toBe(
      'props를 가져올 수 없습니다',
    );

    act(() => {
      (container.querySelector('[data-props-reload]') as HTMLButtonElement).click();
    });
    expect(onReload).toHaveBeenCalledTimes(1);

    const withoutReload = render(
      <NodePropsPanel {...baseProps({ state: { kind: 'error', message: 'x' } })} />,
    );
    expect(withoutReload.container.querySelector('[data-props-reload]')).toBeNull();
  });

  it('renders props rows and computed style groups as collapsible details', () => {
    const { container } = render(<NodePropsPanel {...baseProps({ state: ready() })} />);

    expect(container.querySelector('[data-props-row="tone"]')?.textContent).toContain('calm');
    expect(container.querySelector('[data-props-row="count"]')?.textContent).toContain('number');
    expect(container.querySelector('[data-style-row="display"]')?.textContent).toContain('flex');

    // 레이아웃·박스·색상·타이포·보더 그룹이 <details> 접이식으로 나온다.
    const groups = [...container.querySelectorAll('[data-style-group]')].map((group) =>
      group.getAttribute('data-style-group'),
    );
    expect(groups).toEqual(['layout', 'box', 'color', 'typography', 'border']);
    expect(container.querySelector('details[data-style-group="layout"] summary')).not.toBeNull();
    expect(container.querySelector('[data-node-props]')?.getAttribute('data-props-node')).toBe(
      'node-1',
    );
  });

  it('caps rendered props at PROPS_MAX_ENTRIES', () => {
    const many = Array.from({ length: PROPS_MAX_ENTRIES + 6 }, (_, index) => ({
      name: `prop-${index}`,
      kind: 'string' as const,
      preview: String(index),
      truncated: false,
    }));
    const { container } = render(
      <NodePropsPanel {...baseProps({ state: ready({ props: many }) })} />,
    );
    expect(container.querySelectorAll('[data-props-row]')).toHaveLength(PROPS_MAX_ENTRIES);
  });

  it('marks masked previews without exposing the raw value', () => {
    const { container } = render(
      <NodePropsPanel
        {...baseProps({
          state: ready({
            props: [
              {
                name: 'password',
                kind: 'string',
                preview: NODE_PROPS_MASKED_TEXT,
                truncated: false,
              },
            ],
          }),
        })}
      />,
    );
    const preview = container.querySelector('[data-props-row="password"] [data-props-preview]');
    expect(preview?.getAttribute('data-props-masked')).toBe('true');
    expect(preview?.textContent).toBe(NODE_PROPS_MASKED_TEXT);
  });

  it('shows the truncated notice and ellipsis for truncated rows', () => {
    const { container } = render(
      <NodePropsPanel
        {...baseProps({
          state: ready({
            truncated: true,
            props: [{ name: 'long', kind: 'string', preview: 'abc', truncated: true }],
          }),
        })}
      />,
    );
    expect(container.querySelector('[data-props-truncated]')).not.toBeNull();
    expect(
      container.querySelector('[data-props-row="long"] [data-props-preview]')?.textContent,
    ).toBe('abc…');
  });

  it('renders the previous value only for changed rows', () => {
    const { container } = render(
      <NodePropsPanel
        {...baseProps({
          state: ready({
            diff: { props: { tone: 'calm' }, style: { display: 'block' } },
          }),
        })}
      />,
    );

    const changedProp = container.querySelector('[data-props-row="tone"]');
    expect(changedProp?.getAttribute('data-diff')).toBe('changed');
    expect(changedProp?.querySelector('del')?.textContent).toBe('calm');

    const unchangedProp = container.querySelector('[data-props-row="count"]');
    expect(unchangedProp?.hasAttribute('data-diff')).toBe(false);
    expect(unchangedProp?.querySelector('del')).toBeNull();

    const changedStyle = container.querySelector('[data-style-row="display"]');
    expect(changedStyle?.getAttribute('data-diff')).toBe('changed');
    expect(changedStyle?.querySelector('del')?.textContent).toBe('block');
  });

  it('falls back to empty-state copy when nothing was collected', () => {
    const { container } = render(
      <NodePropsPanel {...baseProps({ state: ready({ props: [], computedStyle: {} }) })} />,
    );
    expect(container.querySelector('[data-props-empty]')).not.toBeNull();
    expect(container.querySelector('[data-style-empty]')).not.toBeNull();
  });
});
