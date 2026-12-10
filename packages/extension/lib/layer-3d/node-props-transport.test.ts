import { describe, expect, it, vi } from 'vitest';
import type { NodePropsRequestPayload, NodePropsResultPayload } from '../messages/types';
import type { DirectTabsTransport } from './direct-transport';
import {
  DIRECT_NODE_PROPS_MESSAGE_TYPE,
  NODE_PROPS_TIMEOUT_MS,
  isDirectNodePropsErrorReason,
  requestNodePropsDirect,
} from './node-props-transport';

const request: NodePropsRequestPayload = {
  type: 'node-props-request',
  snapshotId: 'snap-1',
  nodeId: 'layer-1',
  include: 'props+style',
};

const result: NodePropsResultPayload = {
  type: 'node-props-result',
  snapshotId: 'snap-1',
  nodeId: 'layer-1',
  props: [{ name: 'label', kind: 'string', preview: 'Save', truncated: false }],
  computedStyle: { display: 'flex' },
  truncated: false,
};

const tabsWith = (
  response: unknown,
): DirectTabsTransport & {
  readonly sendMessage: ReturnType<typeof vi.fn>;
} => ({
  sendMessage: vi.fn(() => Promise.resolve(response)),
});

describe('requestNodePropsDirect', () => {
  it('top frame 요청을 frameId 0 으로 보내고 ok 응답을 파싱한다', async () => {
    const tabs = tabsWith({ kind: 'ok', result });
    const parsed = await requestNodePropsDirect(tabs, 7, request);

    expect(parsed).toEqual(result);
    expect(tabs.sendMessage).toHaveBeenCalledTimes(1);
    const [tabId, message, options] = tabs.sendMessage.mock.calls[0] as [
      number,
      { type?: string; requestId?: string; payload?: NodePropsRequestPayload },
      { frameId?: number },
    ];
    expect(tabId).toBe(7);
    expect(options).toEqual({ frameId: 0 });
    expect(message.type).toBe(DIRECT_NODE_PROPS_MESSAGE_TYPE);
    expect(typeof message.requestId).toBe('string');
    expect(message.payload).toEqual(request);
  });

  it('error 응답·무효 결과·전송 예외는 null 로 축약한다', async () => {
    expect(
      await requestNodePropsDirect(
        tabsWith({ kind: 'error', reason: 'stale-snapshot' }),
        1,
        request,
      ),
    ).toBeNull();
    expect(
      await requestNodePropsDirect(tabsWith({ kind: 'ok', result: { type: 'nope' } }), 1, request),
    ).toBeNull();
    const failing: DirectTabsTransport = {
      sendMessage: () => Promise.reject(new Error('no receiver')),
    };
    expect(await requestNodePropsDirect(failing, 1, request)).toBeNull();
  });

  it('응답이 없으면 타임아웃 후 null 을 반환한다', async () => {
    const hanging: DirectTabsTransport = {
      sendMessage: () => new Promise(() => undefined),
    };
    const started = Date.now();
    const parsed = await requestNodePropsDirect(hanging, 1, request, 20);
    expect(parsed).toBeNull();
    expect(Date.now() - started).toBeGreaterThanOrEqual(10);
  });

  it('3초 타임아웃 상수와 error reason 허용 목록을 노출한다', () => {
    expect(NODE_PROPS_TIMEOUT_MS).toBe(3_000);
    expect(isDirectNodePropsErrorReason('timeout')).toBe(true);
    expect(isDirectNodePropsErrorReason('destroyed')).toBe(false);
  });
});
