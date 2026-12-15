import { BRIDGE_NS } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import type { BridgeWindowWithEvents } from '../messages/bridge';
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

  it('re-collects styleProps for the re-selected layer (INT-20261211-140650 E-6)', () => {
    const win = createBridgeWindow();
    const scenario = createLayerChainScenario(document);
    scenario.custom.memoizedProps = { variant: 'custom' };
    scenario.paper.memoizedProps = { sx: { p: 2 } };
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
      payload: { pickId: 'pick-style', point: { x: 4, y: 6 } },
    });
    expect(results(win).at(-1)?.styleProps).toEqual({
      componentName: 'CustomButton',
      variant: 'custom',
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-style', point: { x: 4, y: 6 }, layerIndex: 1 },
    });
    expect(results(win).at(-1)?.styleProps).toEqual({ componentName: 'MuiPaper', sx: { p: 2 } });

    uninstall();
  });

  it("keeps pickId-scoped fibers so another pick's point request does not corrupt Breadcrumb layers (F-01)", () => {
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
    // 다른 pickId 의 point 요청은 자기 pickId 항목만 바인딩한다.
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-b', point: { x: 200, y: 6 } },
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
    const pickBindings = createLruMap<string, PickBinding>(20);
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      pickBindings,
      elementsAt: () => (overlayPresent ? [overlay, scenario.target] : [scenario.target]),
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'open', point: { x: 4, y: 6 } },
    });
    const withOverlay = results(win).at(-1);

    overlayPresent = false;
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'closed', point: { x: 4, y: 6 } },
    });
    const withoutOverlay = results(win).at(-1);

    expect(pickBindings.get('open')?.element).toBe(scenario.target);
    expect(pickBindings.get('closed')?.element).toBe(scenario.target);
    expect(withOverlay?.targetKeySet).toEqual(withoutOverlay?.targetKeySet);

    // 후속 층 재선택도 overlay 가 아닌 페이지 Fiber 기준이어야 한다(FR-03 시나리오: layerIndex 1 = MuiPaper).
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'open', point: { x: 4, y: 6 }, layerIndex: 1 },
    });
    expect(results(win).at(-1)?.reactTarget?.componentChain[0]?.name).toBe('MuiPaper');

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
    expect(res?.reactTarget).toBeUndefined();

    uninstall();
  });

  it('returns a reactTarget when layerIndex and fromLayerSelection are sent together (AC-4)', () => {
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
      payload: { pickId: 'pick-both', point: { x: 4, y: 6 } },
    });
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: {
        pickId: 'pick-both',
        point: { x: 4, y: 6 },
        layerIndex: 1,
        fromLayerSelection: true,
      },
    });
    const both = results(win).at(-1);
    expect(both?.pickId).toBe('pick-both');
    expect(both?.reactTarget).toBeDefined();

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

  it('responds normally to EDIT_CONTEXT_REQUEST for non-Fiber elements with data-source (FR-07)', () => {
    const win = createBridgeWindow();
    const button = document.createElement('button');
    button.setAttribute('data-source', 'src/pages/Home.tsx:11:5');
    button.textContent = 'Plain';
    document.body.append(button);

    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementAt: () => button,
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'pick-ds', point: { x: 4, y: 6 } },
    });

    const result = results(win).at(-1);
    expect(result?.pickId).toBe('pick-ds');
    expect(result?.styleProps).toBeUndefined();
    expect(result?.rootFontSizePx).toBeGreaterThan(0);
    expect(result?.reactTarget).toBeUndefined();

    uninstall();
  });
});
