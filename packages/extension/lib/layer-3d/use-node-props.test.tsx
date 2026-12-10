import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NodePropsResultPayload } from '../messages/types';
import { create3DNode } from '../testing/layer-3d';
import { cleanupDom, render } from '../testing/render';
import { NODE_PROPS_ERROR_TEXT, useNodeProps, type UseNodePropsInput } from './use-node-props';

// INT-20261210-003123 FR-06·FR-07 — 선택 노드 1건 조회 훅: 1회 조회·stale 폐기·재요청 1회 제한·diff 베이스라인.

afterEach(() => {
  cleanupDom();
});

const flush = async (): Promise<void> => {
  await act(async () => {
    for (let index = 0; index < 8; index += 1) {
      await Promise.resolve();
    }
  });
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
};

const resultOf = (
  overrides: Partial<NodePropsResultPayload> & { snapshotId: string; nodeId: string },
): NodePropsResultPayload => ({
  type: 'node-props-result',
  truncated: false,
  ...overrides,
});

const Probe = ({
  snapshotId,
  nodeId,
  request,
  enabled = true,
}: {
  readonly snapshotId: string | null;
  readonly nodeId: string | null;
  readonly request: UseNodePropsInput['request'];
  readonly enabled?: boolean;
}) => {
  const node = nodeId === null ? null : create3DNode({ nodeId });
  const { state, reload } = useNodeProps({ snapshotId, node, request, enabled });
  const diffCount =
    state.kind === 'ready'
      ? Object.keys(state.diff.props).length + Object.keys(state.diff.style).length
      : -1;
  return (
    <div data-probe="" data-kind={state.kind} data-diff-count={diffCount}>
      <span data-message={state.kind === 'error' ? state.message : ''} />
      <button type="button" data-reload="" onClick={reload}>
        reload
      </button>
    </div>
  );
};

const kindOf = (container: HTMLElement): string | null =>
  container.querySelector('[data-probe]')?.getAttribute('data-kind') ?? null;

describe('useNodeProps', () => {
  it('requests exactly once per (snapshotId, nodeId) even when the request identity changes', async () => {
    const request = vi.fn(async () =>
      resultOf({
        snapshotId: 's1',
        nodeId: 'a',
        props: [{ name: 'tone', kind: 'string', preview: 'calm', truncated: false }],
        computedStyle: { display: 'block' },
      }),
    );
    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} />);
    await flush();
    expect(request).toHaveBeenCalledTimes(1);
    expect(kindOf(mounted.container)).toBe('ready');

    // 매 렌더 새 함수여도 재조회되지 않는다.
    mounted.rerender(<Probe snapshotId="s1" nodeId="a" request={async () => null} />);
    await flush();
    expect(request).toHaveBeenCalledTimes(1);
    expect(kindOf(mounted.container)).toBe('ready');
  });

  it('stays idle and issues no request when there is no selection', async () => {
    const request = vi.fn(async () => null);
    const mounted = render(<Probe snapshotId="s1" nodeId={null} request={request} />);
    await flush();
    expect(request).not.toHaveBeenCalled();
    expect(kindOf(mounted.container)).toBe('idle');
  });

  it('shows loading first and falls back to an error state when the request fails', async () => {
    const pending = deferred<NodePropsResultPayload | null>();
    const request = vi.fn(() => pending.promise);
    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} />);
    await flush();
    expect(kindOf(mounted.container)).toBe('loading');

    await act(async () => {
      pending.resolve(null);
    });
    await flush();
    expect(kindOf(mounted.container)).toBe('error');
  });

  it('discards a stale response when the selection moved on', async () => {
    const first = deferred<NodePropsResultPayload | null>();
    const second = deferred<NodePropsResultPayload | null>();
    const request = vi
      .fn<UseNodePropsInput['request']>()
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => second.promise);

    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} />);
    await flush();

    mounted.rerender(<Probe snapshotId="s1" nodeId="b" request={request} />);
    await flush();
    expect(request).toHaveBeenCalledTimes(2);

    await act(async () => {
      second.resolve(resultOf({ snapshotId: 's1', nodeId: 'b', props: [] }));
    });
    await flush();
    expect(kindOf(mounted.container)).toBe('ready');

    // 늦게 도착한 a 응답은 무시된다.
    await act(async () => {
      first.resolve(resultOf({ snapshotId: 's1', nodeId: 'a', props: [] }));
    });
    await flush();
    expect(kindOf(mounted.container)).toBe('ready');
    expect(mounted.container.querySelector('[data-probe]')?.getAttribute('data-diff-count')).toBe(
      '0',
    );
  });

  it('retries once when the response identity mismatches, then stops', async () => {
    const request = vi
      .fn<UseNodePropsInput['request']>()
      .mockResolvedValueOnce(resultOf({ snapshotId: 'stale', nodeId: 'a' }))
      .mockResolvedValueOnce(resultOf({ snapshotId: 's1', nodeId: 'a', props: [] }));
    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} />);
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
    expect(kindOf(mounted.container)).toBe('ready');
  });

  it('gives up after the single retry when the identity keeps mismatching', async () => {
    const request = vi.fn(async () => resultOf({ snapshotId: 'other', nodeId: 'x' }));
    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} />);
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
    expect(kindOf(mounted.container)).toBe('error');

    const message = mounted.container.querySelector('[data-message]')?.getAttribute('data-message');
    expect(message).toBe(NODE_PROPS_ERROR_TEXT);
  });

  it('diffs the same node against the previous baseline and never diffs the first load', async () => {
    const request = vi
      .fn<UseNodePropsInput['request']>()
      .mockResolvedValueOnce(
        resultOf({
          snapshotId: 's1',
          nodeId: 'a',
          props: [{ name: 'tone', kind: 'string', preview: 'calm', truncated: false }],
          computedStyle: { display: 'block' },
        }),
      )
      .mockResolvedValueOnce(
        resultOf({
          snapshotId: 's2',
          nodeId: 'a',
          props: [{ name: 'tone', kind: 'string', preview: 'bold', truncated: false }],
          computedStyle: { display: 'flex' },
        }),
      );

    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} />);
    await flush();
    expect(mounted.container.querySelector('[data-probe]')?.getAttribute('data-diff-count')).toBe(
      '0',
    );

    // 재캡처(snapshotId 변경) → 같은 노드 재조회 → 변경된 2건만 diff.
    mounted.rerender(<Probe snapshotId="s2" nodeId="a" request={request} />);
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
    expect(mounted.container.querySelector('[data-probe]')?.getAttribute('data-diff-count')).toBe(
      '2',
    );
  });

  it('re-requests when reload is invoked', async () => {
    const request = vi.fn(async () => resultOf({ snapshotId: 's1', nodeId: 'a', props: [] }));
    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} />);
    await flush();
    expect(request).toHaveBeenCalledTimes(1);

    await act(async () => {
      mounted.container.querySelector<HTMLButtonElement>('[data-reload]')?.click();
    });
    await flush();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('renders idle without requesting when disabled', async () => {
    const request = vi.fn(async () => null);
    const mounted = render(<Probe snapshotId="s1" nodeId="a" request={request} enabled={false} />);
    await flush();
    expect(request).not.toHaveBeenCalled();
    expect(kindOf(mounted.container)).toBe('idle');
  });
});
