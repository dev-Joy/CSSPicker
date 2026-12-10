import { BRIDGE_NS } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import type { BridgeWindowWithEvents } from '../messages/bridge';
import type { FiberLike } from '../fiber/find-fiber';
import type {
  EditContextErrorResult,
  EditContextResult,
  LayerStackResultPayload,
} from '../messages/types';
import { createLayerChainScenario } from '../testing/layer-chain-scenario';
import { OVERLAY_HOST_ID } from '../overlay/host';
import { createLruMap } from '../pick/lru-map';
import { installMainWorldCollector, type PickBinding } from './install';

const NONCE = 'n'.repeat(32);

type BridgeWindowDouble = BridgeWindowWithEvents & {
  readonly innerWidth: number;
  readonly posted: unknown[];
  emit(data: unknown): void;
};

const createBridgeWindow = (): BridgeWindowDouble => {
  const listeners = new Set<(event: BridgeMessageEventLike) => void>();
  const posted: unknown[] = [];
  const win = {
    location: { origin: 'http://localhost:5173' },
    innerWidth: 1280,
    postMessage(message: unknown) {
      posted.push(message);
    },
    addEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void) {
      if (type === 'message') {
        listeners.add(listener);
      }
    },
    removeEventListener(type: 'message', listener: (event: BridgeMessageEventLike) => void) {
      if (type === 'message') {
        listeners.delete(listener);
      }
    },
    emit(data: unknown) {
      for (const listener of listeners) {
        listener({ source: win, origin: win.location.origin, data });
      }
    },
    posted,
  };
  return win as unknown as BridgeWindowDouble;
};

const results = (win: BridgeWindowDouble): EditContextResult[] =>
  win.posted
    .map((message) => message as { type?: string; payload?: unknown })
    .filter((message) => message.type === 'EDIT_CONTEXT_RESULT')
    .map((message) => message.payload as EditContextResult);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('installMainWorldCollector — Breadcrumb layer re-selection (FR-03)', () => {
  it('returns a reactTarget only for layerIndex requests and re-collects that layer', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt: () => scenario.target,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-1', point: { x: 4, y: 6 } },
    });
    const first = results(win).at(-1);
    expect(first?.pickId).toBe('pick-1');
    expect(first?.reactTarget).toBeUndefined();
    expect(first?.rootFontSizePx).toBeGreaterThan(0);

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-1', point: { x: 4, y: 6 }, layerIndex: 1 },
    });
    const layered = results(win).at(-1);
    expect(layered?.reactTarget).toBeDefined();
    expect(layered?.reactTarget?.componentChain[0]?.name).toBe('MuiPaper');
    expect(layered?.reactTarget?.location.file).toBe('/repo/src/Page.tsx');

    uninstall();
  });

  it('returns a reactTarget for point-based includeTarget requests (NEW-03)', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt: () => scenario.target,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: '3d-1', point: { x: 4, y: 6 }, includeTarget: true },
    });
    const result = results(win).at(-1);
    expect(result?.pickId).toBe('3d-1');
    expect(result?.reactTarget).toBeDefined();
    expect(result?.targetKeySet.length).toBeGreaterThan(0);

    uninstall();
  });

  it('keeps pickId-scoped fibers so a 3D point request does not corrupt Breadcrumb layers (F-01)', () => {
    const win = createBridgeWindow();
    const scenarioA = createLayerChainScenario(document);
    const scenarioB = createLayerChainScenario(document);
    scenarioB.paper._debugSource = {
      fileName: '/repo/src/Other.tsx',
      lineNumber: 8,
      columnNumber: 5,
    };
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt: (x) => (x > 100 ? scenarioB.target : scenarioA.target),
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-a', point: { x: 4, y: 6 } },
    });
    // 3D 편집 point 요청은 자기 pickId 항목만 갱신한다.
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-b', point: { x: 200, y: 6 }, includeTarget: true },
    });
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-a', point: { x: 4, y: 6 }, layerIndex: 1 },
    });

    const layered = results(win).at(-1);
    expect(layered?.reactTarget?.componentChain[0]?.name).toBe('MuiPaper');
    expect(layered?.reactTarget?.location.file).toBe('/repo/src/Page.tsx');

    uninstall();
  });

  it('ignores the overlay host when resolving a point (F-02)', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    const overlay = document.createElement('div');
    overlay.id = OVERLAY_HOST_ID;
    document.body.append(overlay);
    let overlayPresent = true;
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementsAt: () => (overlayPresent ? [overlay, scenario.target] : [scenario.target]),
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'open', point: { x: 4, y: 6 }, includeTarget: true },
    });
    const withOverlay = results(win).at(-1);

    overlayPresent = false;
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'closed', point: { x: 4, y: 6 }, includeTarget: true },
    });
    const withoutOverlay = results(win).at(-1);

    expect(withOverlay?.reactTarget?.componentChain[0]?.name).toBe('CustomButton');
    expect(withOverlay?.reactTarget?.location.file).toBe(
      withoutOverlay?.reactTarget?.location.file,
    );
    expect(withOverlay?.targetKeySet).toEqual(withoutOverlay?.targetKeySet);

    uninstall();
  });

  it('uses bound element for EDIT_CONTEXT_REQUEST without coordinate re-hit-test (AC-3)', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    const parent = scenario.target.parentElement as HTMLElement;
    const pickBindings = createLruMap<string, PickBinding>(20);
    pickBindings.set('pick-bound', { element: parent, fiber: null });

    const elementAt = vi.fn(() => scenario.target);
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt,
      pickBindings,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: {
        pickId: 'pick-bound',
        point: { x: 4, y: 6 },
        fromLayerSelection: true,
      },
    });

    expect(elementAt).not.toHaveBeenCalled();
    const res = results(win).at(-1);
    expect(res?.pickId).toBe('pick-bound');
    expect(res?.rect).toEqual({ x: 0, y: 0, width: 0, height: 0 });

    uninstall();
  });

  it('evicts the oldest binding at LRU 20 and returns PICK_EXPIRED without fallback (AC-7·AC-9)', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    const pickBindings = createLruMap<string, PickBinding>(20);
    const elementAt = vi.fn(() => scenario.target);
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt,
      pickBindings,
    });

    for (let i = 0; i < 21; i += 1) {
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'EDIT_CONTEXT_REQUEST',
        payload: { pickId: `p-${i}`, point: { x: 4, y: 6 } },
      });
    }
    expect(pickBindings.size).toBe(20);
    expect(pickBindings.has('p-0')).toBe(false);
    expect(pickBindings.has('p-20')).toBe(true);

    elementAt.mockClear();
    // Evicted pickId with layerIndex must return PICK_EXPIRED without coordinate fallback.
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'p-0', point: { x: 4, y: 6 }, layerIndex: 1 },
    });
    const expiredLayer = win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'EDIT_CONTEXT_RESULT')
      .at(-1)?.payload as EditContextErrorResult | undefined;
    expect(expiredLayer).toEqual({ pickId: 'p-0', ok: false, error: 'PICK_EXPIRED' });
    expect(elementAt).not.toHaveBeenCalled();

    // Unknown pickId with fromLayerSelection must also return PICK_EXPIRED without fallback.
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'unknown-pick', point: { x: 4, y: 6 }, fromLayerSelection: true },
    });
    const expiredSelection = win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'EDIT_CONTEXT_RESULT')
      .at(-1)?.payload as EditContextErrorResult | undefined;
    expect(expiredSelection).toEqual({
      pickId: 'unknown-pick',
      ok: false,
      error: 'PICK_EXPIRED',
    });
    expect(elementAt).not.toHaveBeenCalled();

    uninstall();
  });

  it('attaches finite rect and viewportHeight to EditContextResult (FR-11)', () => {
    const win = createBridgeWindow();
    (win as unknown as { innerHeight: number }).innerHeight = 900;
    const scenario = createLayerChainScenario(document);
    scenario.target.getBoundingClientRect = () =>
      ({
        left: 12,
        top: 24,
        width: 120,
        height: 40,
        x: 12,
        y: 24,
        right: 132,
        bottom: 64,
        toJSON: () => ({}),
      }) as DOMRect;
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt: () => scenario.target,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-rect', point: { x: 4, y: 6 } },
    });
    const result = results(win).at(-1);
    expect(result?.rect).toEqual({ x: 12, y: 24, width: 120, height: 40 });
    expect(result?.viewportHeight).toBe(900);

    uninstall();
  });

  it('responds to LAYER_STACK_REQUEST with component names excluding own elements (AC-2)', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    const overlay = document.createElement('div');
    overlay.id = OVERLAY_HOST_ID;
    const plain = document.createElement('div');
    document.body.append(overlay, plain);

    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementsAt: () => [overlay, scenario.target, plain],
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'LAYER_STACK_REQUEST',
      payload: { requestId: 'stack-1', x: 15, y: 25 },
    });

    const stackResults = win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'LAYER_STACK_RESULT')
      .map((message) => message.payload as LayerStackResultPayload);

    expect(stackResults).toHaveLength(1);
    expect(stackResults[0]).toEqual({
      requestId: 'stack-1',
      items: [{ index: 0, componentName: 'CustomButton' }, { index: 1 }],
    });

    uninstall();
  });

  it('resolves snapshot-node bindings without hit-testing including offscreen/occluded nodes (AC-05)', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    // 뷰포트 밖 rect 시뮬레이션
    scenario.target.getBoundingClientRect = () =>
      ({
        left: 2000,
        top: 3000,
        width: 80,
        height: 32,
        x: 2000,
        y: 3000,
        right: 2080,
        bottom: 3032,
        toJSON: () => ({}),
      }) as DOMRect;
    const elementsAt = vi.fn(() => [scenario.target]);
    const elementAt = vi.fn(() => scenario.target);
    const snapshotBindings = createLruMap<string, ReadonlyMap<string, Element>>(20);

    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementsAt,
      elementAt,
      snapshotBindings,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'CAPTURE_3D_SNAPSHOT',
      payload: { mode: 'subtree-focus', targetPoint: { x: 4, y: 6 } },
    });

    const snapshotMsg = win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'SNAPSHOT_3D_RESULT')
      .at(-1)?.payload as
      | {
          snapshotId?: string;
          snapshot: { nodes: Array<{ nodeId: string; componentName: string }> };
        }
      | undefined;
    expect(snapshotMsg?.snapshotId).toBeTruthy();
    const snapshotId = snapshotMsg?.snapshotId as string;
    const targetNode = snapshotMsg?.snapshot.nodes.find(
      (node) => node.componentName === 'CustomButton',
    );
    expect(targetNode).toBeDefined();

    elementsAt.mockClear();
    elementAt.mockClear();

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: {
        pickId: '3d-snap-1',
        snapshotNode: { snapshotId, nodeId: targetNode?.nodeId ?? '' },
        includeTarget: true,
      },
    });

    expect(elementsAt).not.toHaveBeenCalled();
    expect(elementAt).not.toHaveBeenCalled();
    const res = results(win).at(-1);
    expect(res?.pickId).toBe('3d-snap-1');
    expect(res?.reactTarget?.componentChain[0]?.name).toBe('CustomButton');
    expect(res?.rect).toEqual({ x: 2000, y: 3000, width: 80, height: 32 });

    uninstall();
  });

  it('returns SNAPSHOT_NODE_EVICTED after 21 captures (LRU 20) and SNAPSHOT_NODE_UNMOUNTED when detached without hit-testing', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    scenario.target.getBoundingClientRect = () =>
      ({
        left: 10,
        top: 20,
        width: 80,
        height: 32,
        x: 10,
        y: 20,
        right: 90,
        bottom: 52,
        toJSON: () => ({}),
      }) as DOMRect;
    const elementsAt = vi.fn(() => [scenario.target]);
    const elementAt = vi.fn(() => scenario.target);
    const snapshotBindings = createLruMap<string, ReadonlyMap<string, Element>>(20);

    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementsAt,
      elementAt,
      snapshotBindings,
    });

    const snapshotIds: string[] = [];
    let lastNodeId = '';
    for (let i = 0; i < 21; i += 1) {
      win.emit({
        ns: BRIDGE_NS,
        nonce: NONCE,
        type: 'CAPTURE_3D_SNAPSHOT',
        payload: { mode: 'subtree-focus', targetPoint: { x: 4, y: 6 } },
      });
      const msg = win.posted
        .map((message) => message as { type?: string; payload?: unknown })
        .filter((message) => message.type === 'SNAPSHOT_3D_RESULT')
        .at(-1)?.payload as {
        snapshotId: string;
        snapshot: { nodes: Array<{ nodeId: string; componentName: string }> };
      };
      snapshotIds.push(msg.snapshotId);
      lastNodeId =
        msg.snapshot.nodes.find((node) => node.componentName === 'CustomButton')?.nodeId ?? '';
    }

    expect(snapshotBindings.size).toBe(20);
    expect(snapshotBindings.has(snapshotIds[0] as string)).toBe(false);

    elementsAt.mockClear();
    elementAt.mockClear();

    // 1. LRU 축출된 snapshotId → SNAPSHOT_NODE_EVICTED (좌표 재 hit-test 0회)
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: {
        pickId: '3d-evicted',
        snapshotNode: { snapshotId: snapshotIds[0] as string, nodeId: lastNodeId },
      },
    });
    const evicted = win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'EDIT_CONTEXT_RESULT')
      .at(-1)?.payload as EditContextErrorResult | undefined;
    expect(evicted).toEqual({
      pickId: '3d-evicted',
      ok: false,
      error: 'SNAPSHOT_NODE_EVICTED',
    });
    expect(elementsAt).not.toHaveBeenCalled();
    expect(elementAt).not.toHaveBeenCalled();

    // 2. DOM에서 제거된 요소 → SNAPSHOT_NODE_UNMOUNTED (좌표 재 hit-test 0회)
    scenario.target.remove();
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: {
        pickId: '3d-unmounted',
        snapshotNode: { snapshotId: snapshotIds[20] as string, nodeId: lastNodeId },
      },
    });
    const unmounted = win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'EDIT_CONTEXT_RESULT')
      .at(-1)?.payload as EditContextErrorResult | undefined;
    expect(unmounted).toEqual({
      pickId: '3d-unmounted',
      ok: false,
      error: 'SNAPSHOT_NODE_UNMOUNTED',
    });
    expect(elementsAt).not.toHaveBeenCalled();
    expect(elementAt).not.toHaveBeenCalled();

    uninstall();
  });
});

describe('installMainWorldCollector — node props (INT-20261210-003123)', () => {
  type NodePropsMessage = {
    requestId?: string;
    error?: string;
    result?: {
      props?: Array<{ name: string; kind: string; preview: string; truncated: boolean }>;
      computedStyle?: Record<string, string>;
      truncated?: boolean;
      nodeId?: string;
    };
  };

  const nodePropsMessages = (win: BridgeWindowDouble): NodePropsMessage[] =>
    win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'NODE_PROPS_RESULT')
      .map((message) => message.payload as NodePropsMessage);

  /** happy-dom 은 0×0 rect 라 스냅샷에서 제외되므로 대상만 유효 rect 로 고정한다. */
  const stubRect = (element: Element): void => {
    element.getBoundingClientRect = () =>
      ({
        left: 10,
        top: 20,
        width: 80,
        height: 32,
        x: 10,
        y: 20,
        right: 90,
        bottom: 52,
        toJSON: () => ({}),
      }) as DOMRect;
  };

  const capture = (win: BridgeWindowDouble): { snapshotId: string; nodeId: string } => {
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'CAPTURE_3D_SNAPSHOT',
      payload: { mode: 'subtree-focus', targetPoint: { x: 4, y: 6 } },
    });
    const payload = win.posted
      .map((message) => message as { type?: string; payload?: unknown })
      .filter((message) => message.type === 'SNAPSHOT_3D_RESULT')
      .at(-1)?.payload as
      | {
          snapshotId: string;
          snapshot: { nodes: Array<{ nodeId: string; componentName: string }> };
        }
      | undefined;
    const node = payload?.snapshot.nodes.find((item) => item.componentName === 'CustomButton');
    return { snapshotId: payload?.snapshotId ?? '', nodeId: node?.nodeId ?? '' };
  };

  it('collects memoizedProps/computed style for a snapshot node and replies with { requestId, result }', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    stubRect(scenario.target);
    scenario.custom.memoizedProps = {
      label: 'Save',
      count: 3,
      onClick: () => null,
      password: 'hunter2',
    };
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt: () => scenario.target,
    });

    const { snapshotId, nodeId } = capture(win);
    expect(snapshotId).not.toBe('');
    expect(nodeId).not.toBe('');

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'NODE_PROPS_REQUEST',
      payload: {
        requestId: 'np-1',
        type: 'node-props-request',
        snapshotId,
        nodeId,
        include: 'props+style',
      },
    });

    const message = nodePropsMessages(win).at(-1);
    expect(message?.requestId).toBe('np-1');
    expect(message?.error).toBeUndefined();
    expect(message?.result?.nodeId).toBe(nodeId);
    expect(message?.result?.props?.find((entry) => entry.name === 'label')?.preview).toBe('Save');
    expect(message?.result?.props?.find((entry) => entry.name === 'onClick')?.preview).toBe(
      'ƒ onClick',
    );
    expect(message?.result?.props?.find((entry) => entry.name === 'password')?.preview).toBe(
      '••••',
    );
    expect(typeof message?.result?.computedStyle).toBe('object');

    uninstall();
  });

  it('replies stale-snapshot for an unknown snapshotId and node-unmounted for a detached node', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    stubRect(scenario.target);
    const snapshotBindings = createLruMap<string, ReadonlyMap<string, Element>>(20);
    const snapshotFibers = createLruMap<string, ReadonlyMap<string, FiberLike>>(20);
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt: () => scenario.target,
      snapshotBindings,
      snapshotFibers,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'NODE_PROPS_REQUEST',
      payload: {
        requestId: 'np-stale',
        type: 'node-props-request',
        snapshotId: 'missing-snapshot',
        nodeId: 'layer-1',
        include: 'props',
      },
    });
    expect(nodePropsMessages(win).at(-1)).toEqual({
      requestId: 'np-stale',
      error: 'stale-snapshot',
    });

    const { snapshotId, nodeId } = capture(win);
    expect(snapshotBindings.has(snapshotId)).toBe(true);
    expect(snapshotFibers.has(snapshotId)).toBe(true);

    scenario.target.remove();
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'NODE_PROPS_REQUEST',
      payload: {
        requestId: 'np-unmounted',
        type: 'node-props-request',
        snapshotId,
        nodeId,
        include: 'props',
      },
    });
    expect(nodePropsMessages(win).at(-1)).toEqual({
      requestId: 'np-unmounted',
      error: 'node-unmounted',
    });

    uninstall();
  });
});
