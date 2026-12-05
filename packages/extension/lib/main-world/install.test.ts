import { BRIDGE_NS } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import type { BridgeMessageEventLike } from '../bridge/envelope';
import type { BridgeWindowWithEvents } from '../messages/bridge';
import type { EditContextResult } from '../messages/types';
import { createLayerChainScenario } from '../testing/layer-chain-scenario';
import { OVERLAY_HOST_ID } from '../overlay/host';
import { installMainWorldCollector } from './install';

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
    let overlayOpen = true;
    const uninstall = installMainWorldCollector({
      win,
      doc: document,
      nonce: () => NONCE,
      elementsAt: () => (overlayOpen ? [overlay, scenario.target] : [scenario.target]),
    });

    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'open', point: { x: 4, y: 6 }, includeTarget: true },
    });
    const withOverlay = results(win).at(-1);

    overlayOpen = false;
    win.emit({
      ns: BRIDGE_NS,
      nonce: NONCE,
      type: 'EDIT_CONTEXT_REQUEST',
      payload: { pickId: 'closed', point: { x: 4, y: 6 }, includeTarget: true },
    });
    const withoutOverlay = results(win).at(-1);

    expect(withOverlay?.reactTarget?.componentChain[0]?.name).toBe('CustomButton');
    expect(withOverlay?.reactTarget?.location.file).toBe(withoutOverlay?.reactTarget?.location.file);
    expect(withOverlay?.targetKeySet).toEqual(withoutOverlay?.targetKeySet);

    uninstall();
  });
});
