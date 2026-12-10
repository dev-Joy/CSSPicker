import { isRecord } from '../is-record';
import { parseNodePropsResult } from '../messages/schemas';
import type { NodePropsRequestPayload, NodePropsResultPayload } from '../messages/types';
import type { DirectTabsTransport } from './direct-transport';

// INT-20261210-003123 §6.2 — 확장 페이지 → content top frame(node-props 브리지 중계) 직접 요청 래퍼.
// 실패·타임아웃·error 응답은 null 로 축약해 호출부(선택 조회 훅)가 폴백 문구로 처리한다.

export const DIRECT_NODE_PROPS_MESSAGE_TYPE = 'DIRECT_NODE_PROPS_REQUEST' as const;
export const NODE_PROPS_TIMEOUT_MS = 3_000 as const;

export type DirectNodePropsRequest = {
  readonly type: typeof DIRECT_NODE_PROPS_MESSAGE_TYPE;
  readonly requestId: string;
  readonly payload: NodePropsRequestPayload;
};

export type DirectNodePropsErrorReason =
  | 'stale-snapshot'
  | 'node-unmounted'
  | 'not-top-frame'
  | 'invalid-request'
  | 'timeout'
  | 'unsupported';

export type DirectNodePropsResponse =
  | { readonly kind: 'ok'; readonly result: NodePropsResultPayload }
  | { readonly kind: 'error'; readonly reason?: DirectNodePropsErrorReason };

const DIRECT_NODE_PROPS_ERROR_REASONS: readonly string[] = [
  'stale-snapshot',
  'node-unmounted',
  'not-top-frame',
  'invalid-request',
  'timeout',
  'unsupported',
];

/** content script 가 회신한 error reason 을 허용 목록으로 좁힌다. */
export const isDirectNodePropsErrorReason = (value: unknown): value is DirectNodePropsErrorReason =>
  typeof value === 'string' && DIRECT_NODE_PROPS_ERROR_REASONS.includes(value);

let requestIdSequence = 0;

const newRequestId = (): string => {
  const source = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof source?.randomUUID === 'function') {
    return source.randomUUID();
  }
  requestIdSequence += 1;
  return `node-props-${Date.now().toString(36)}-${requestIdSequence}`;
};

/**
 * 대상 탭 top frame(frameId: 0)에 props/style 1건을 요청한다.
 * 타임아웃·전송 실패·error 응답은 null 을 반환하며 throw 하지 않는다.
 */
export const requestNodePropsDirect = async (
  tabs: DirectTabsTransport,
  tabId: number,
  payload: NodePropsRequestPayload,
  timeoutMs: number = NODE_PROPS_TIMEOUT_MS,
): Promise<NodePropsResultPayload | null> => {
  const timers = globalThis as unknown as {
    setTimeout(callback: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
  };
  const message: DirectNodePropsRequest = {
    type: DIRECT_NODE_PROPS_MESSAGE_TYPE,
    requestId: newRequestId(),
    payload,
  };
  const timeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : NODE_PROPS_TIMEOUT_MS;
  let timer: unknown;
  try {
    const response = await Promise.race([
      Promise.resolve(tabs.sendMessage(tabId, message, { frameId: 0 })),
      new Promise<null>((resolve) => {
        timer = timers.setTimeout(() => resolve(null), timeout);
      }),
    ]);
    if (!isRecord(response) || response['kind'] !== 'ok') {
      return null;
    }
    return parseNodePropsResult(response['result']);
  } catch {
    return null;
  } finally {
    timers.clearTimeout(timer);
  }
};
