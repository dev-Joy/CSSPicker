import { useCallback, useEffect, useRef, useState } from 'react';
import type { Layer3DNode } from '@csspicker/shared';
import type {
  NodePropsEntry,
  NodePropsInclude,
  NodePropsRequestPayload,
  NodePropsResultPayload,
} from '../messages/types';
import { diffNodeProps, type NodePropsDiff } from './node-props';

// INT-20261210-003123 §6.2·FR-06·FR-07 — 선택 노드 1건 props/computed style 온디맨드 조회 훅.
// (snapshotId, nodeId) 가 바뀔 때만 1회 요청하고, 응답은 최신 요청 id 만 반영한다(stale 폐기).
// snapshotId/nodeId 불일치 응답은 재요청 1회로 제한하고, 그 뒤에는 폴백 문구로 끝낸다(자동 재시도 금지).

export type NodePropsViewState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'error'; readonly message: string }
  | {
      readonly kind: 'ready';
      readonly props: readonly NodePropsEntry[];
      readonly computedStyle: Readonly<Record<string, string>>;
      readonly truncated: boolean;
      readonly diff: NodePropsDiff;
    };

export type UseNodePropsInput = {
  readonly snapshotId: string | null;
  readonly node: Layer3DNode | null;
  readonly enabled?: boolean;
  readonly include?: NodePropsInclude;
  readonly request: (payload: NodePropsRequestPayload) => Promise<NodePropsResultPayload | null>;
};

export type UseNodePropsResult = {
  readonly state: NodePropsViewState;
  readonly reload: () => void;
};

/** 수집 실패 공통 문구 — 재선택·재시도 안내는 패널이 담당한다. */
export const NODE_PROPS_ERROR_TEXT = 'props를 가져올 수 없습니다' as const;

type NodePropsBaseline = {
  readonly props: readonly NodePropsEntry[];
  readonly computedStyle: Readonly<Record<string, string>>;
};

const EMPTY_DIFF: NodePropsDiff = { props: {}, style: {} };

export const useNodeProps = ({
  snapshotId,
  node,
  enabled = true,
  include = 'props+style',
  request,
}: UseNodePropsInput): UseNodePropsResult => {
  const [state, setState] = useState<NodePropsViewState>({ kind: 'idle' });
  const [reloadToken, setReloadToken] = useState(0);
  // request identity 가 매 렌더 바뀌어도 재조회되지 않도록 ref 로 보관한다.
  const requestRef = useRef(request);
  useEffect(() => {
    requestRef.current = request;
  }, [request]);
  // nodeId 별 직전 결과 — 같은 노드의 새 결과에서만 diff 를 만든다(최초 조회는 diff 없음).
  const baselinesRef = useRef<Map<string, NodePropsBaseline>>(new Map());
  // 최신 요청 id 만 상태에 반영한다(언마운트·경합 응답 폐기).
  const requestIdRef = useRef(0);
  // snapshotId/nodeId 불일치 응답에 대한 재요청을 1회로 제한한다.
  const retriedRef = useRef(false);

  const nodeId = node?.nodeId ?? null;

  useEffect(() => {
    if (!enabled || snapshotId === null || nodeId === null) {
      // 진행 중 요청도 무효화한다.
      requestIdRef.current += 1;
      retriedRef.current = false;
      setState({ kind: 'idle' });
      return undefined;
    }

    let cancelled = false;
    const requestId = (requestIdRef.current += 1);
    retriedRef.current = false;
    setState({ kind: 'loading' });

    const isCurrent = (): boolean => !cancelled && requestId === requestIdRef.current;

    const run = async (): Promise<void> => {
      const payload: NodePropsRequestPayload = {
        type: 'node-props-request',
        snapshotId,
        nodeId,
        include,
      };
      const result = await requestRef.current(payload);
      if (!isCurrent()) {
        return;
      }
      if (result === null) {
        setState({ kind: 'error', message: NODE_PROPS_ERROR_TEXT });
        return;
      }
      if (result.snapshotId !== snapshotId || result.nodeId !== nodeId) {
        if (retriedRef.current) {
          setState({ kind: 'error', message: NODE_PROPS_ERROR_TEXT });
          return;
        }
        retriedRef.current = true;
        await run();
        return;
      }
      const props = result.props ?? [];
      const computedStyle = result.computedStyle ?? {};
      const previous = baselinesRef.current.get(nodeId);
      const diff =
        previous === undefined ? EMPTY_DIFF : diffNodeProps(previous, { props, computedStyle });
      baselinesRef.current.set(nodeId, { props, computedStyle });
      if (!isCurrent()) {
        return;
      }
      setState({ kind: 'ready', props, computedStyle, truncated: result.truncated, diff });
    };

    void run().catch(() => {
      if (isCurrent()) {
        setState({ kind: 'error', message: NODE_PROPS_ERROR_TEXT });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [snapshotId, nodeId, enabled, include, reloadToken]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { state, reload };
};
