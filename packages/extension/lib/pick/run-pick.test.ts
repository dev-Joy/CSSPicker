import { afterEach, describe, expect, it, vi } from 'vitest';
import { STYLE_FIXTURES } from '../testing/synthetic-style-sheets';
import { createReact18Scenario } from '../testing/synthetic-fiber';
import { createLayerChainScenario } from '../testing/layer-chain-scenario';
import { isPickRequestPayload, isPickResultPayload, runPick } from './run-pick';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('runPick', () => {
  it('combines reactTarget, styleContext and warnings', () => {
    const { target } = createReact18Scenario(document);
    const onResolved = vi.fn();
    const result = runPick(
      { requestId: 'r1', x: 1, y: 2, scope: 'slot' },
      {
        doc: document,
        elementAt: () => target,
        onResolved,
        sheets: STYLE_FIXTURES.plainCss(),
        devtoolsHook: undefined,
      },
    );
    expect(isPickResultPayload(result)).toBe(true);
    expect(onResolved).toHaveBeenCalledWith('r1', target);
    expect(result).toMatchObject({
      requestId: 'r1',
      ok: true,
      reactTarget: { scope: 'slot', fiberKey: '__reactFiber$' },
      styleContext: { detectedSystem: 'plain-css' },
      warnings: [],
    });
  });

  it('reports element-not-found', () => {
    expect(
      runPick({ requestId: 'r', x: 0, y: 0 }, { doc: document, elementAt: () => null }),
    ).toEqual({
      requestId: 'r',
      ok: false,
      error: 'element-not-found',
    });
  });

  it('attaches documentTarget only when the Fiber is not found (spec §6.1.11)', () => {
    document.body.innerHTML = '<button id="cta" class="btn">Go</button>';
    const button = document.getElementById('cta')!;
    const result = runPick(
      { requestId: 'd1', x: 0, y: 0 },
      { doc: document, elementAt: () => button, devtoolsHook: undefined },
    );
    expect(isPickResultPayload(result)).toBe(true);
    expect(result).toMatchObject({
      ok: true,
      reactTarget: { fiberKey: 'unknown' },
      documentTarget: { kind: 'single-html', selector: '#cta', selectorUnique: true },
    });
    const skipped = runPick(
      { requestId: 'd2', x: 0, y: 0 },
      {
        doc: document,
        elementAt: () => button,
        devtoolsHook: undefined,
        collectDocumentTarget: false,
      },
    );
    expect('documentTarget' in skipped).toBe(false);
  });

  it('passes ReactTargetSchema and keeps dataSource location on non-Fiber elements (FR-07)', () => {
    document.body.innerHTML =
      '<button id="ds-btn" data-source="src/components/Hero.tsx:18:7">Start</button>';
    const button = document.getElementById('ds-btn')!;
    const result = runPick(
      { requestId: 'ds-1', x: 0, y: 0 },
      { doc: document, elementAt: () => button, devtoolsHook: undefined },
    );
    expect(isPickResultPayload(result)).toBe(true);
    expect(result).toMatchObject({
      ok: true,
      reactTarget: {
        fiberKey: 'unknown',
        location: {
          file: 'src/components/Hero.tsx',
          line: 18,
          column: 7,
          source: 'dataSource',
        },
      },
      warnings: [{ code: 'react-fiber-not-found' }],
    });
  });

  it('omits documentTarget for React targets (NFR-1)', () => {
    const { target } = createReact18Scenario(document);
    const result = runPick(
      { requestId: 'd3', x: 0, y: 0 },
      { doc: document, elementAt: () => target, devtoolsHook: undefined },
    );
    expect(result.ok).toBe(true);
    expect('documentTarget' in result).toBe(false);
  });

  it('preserves selected chain ancestor and invokes onResolved without coordinate fallback (AC-3)', () => {
    const scenario = createLayerChainScenario(document);
    const parent = scenario.target.parentElement as HTMLElement;
    const onResolved = vi.fn();

    const result = runPick(
      {
        requestId: 'chain-1',
        x: 5,
        y: 5,
        layerSelection: { source: 'chain', index: 1 },
      },
      {
        doc: document,
        elementsAt: () => [scenario.target],
        onResolved,
      },
    );

    expect(result.ok).toBe(true);
    expect(onResolved).toHaveBeenCalledWith('chain-1', parent);
  });

  it('preserves selected stack element and rejects out-of-range without fallback (FR-3·AC-7)', () => {
    const top = document.createElement('button');
    const under = document.createElement('div');
    document.body.append(top, under);
    const onResolved = vi.fn();

    const okResult = runPick(
      {
        requestId: 'stack-1',
        x: 5,
        y: 5,
        layerSelection: { source: 'stack', index: 1 },
      },
      {
        doc: document,
        elementsAt: () => [top, under],
        elementAt: () => top,
        onResolved,
      },
    );
    expect(okResult.ok).toBe(true);
    expect(onResolved).toHaveBeenCalledWith('stack-1', under);

    onResolved.mockClear();
    const failed = runPick(
      {
        requestId: 'stack-oob',
        x: 5,
        y: 5,
        layerSelection: { source: 'stack', index: 5 },
      },
      {
        doc: document,
        elementsAt: () => [top, under],
        elementAt: () => top,
        onResolved,
      },
    );
    expect(failed).toEqual({
      requestId: 'stack-oob',
      ok: false,
      error: 'invalid-layer-selection',
    });
    expect(isPickResultPayload(failed)).toBe(true);
    expect(onResolved).not.toHaveBeenCalled();
  });
});

describe('payload guards', () => {
  it('validates PICK_REQUEST payload including layerSelection boundaries', () => {
    expect(isPickRequestPayload({ requestId: 'a', x: 1, y: 2 })).toBe(true);
    expect(
      isPickRequestPayload({
        requestId: 'a',
        x: 1,
        y: 2,
        layerSelection: { source: 'chain', index: 0 },
      }),
    ).toBe(true);
    expect(
      isPickRequestPayload({
        requestId: 'a',
        x: 1,
        y: 2,
        layerSelection: { source: 'stack', index: 63 },
      }),
    ).toBe(true);
    expect(
      isPickRequestPayload({
        requestId: 'a',
        x: 1,
        y: 2,
        layerSelection: { source: 'chain', index: -1 },
      }),
    ).toBe(false);
    expect(
      isPickRequestPayload({
        requestId: 'a',
        x: 1,
        y: 2,
        layerSelection: { source: 'chain', index: 64 },
      }),
    ).toBe(false);
    expect(
      isPickRequestPayload({
        requestId: 'a',
        x: 1,
        y: 2,
        layerSelection: { source: 'bogus', index: 0 },
      }),
    ).toBe(false);
    expect(isPickRequestPayload({ requestId: 'a', x: 1, y: 2, scope: 'bogus' })).toBe(false);
    expect(isPickRequestPayload({ requestId: '', x: 1, y: 2 })).toBe(false);
    expect(isPickRequestPayload({ requestId: 'a', x: Number.NaN, y: 2 })).toBe(false);
  });

  it('rejects PICK_RESULT with an invalid documentTarget', () => {
    document.body.innerHTML = '<p id="p">x</p>';
    const p = document.getElementById('p')!;
    const result = runPick(
      { requestId: 'g', x: 0, y: 0 },
      { doc: document, elementAt: () => p, devtoolsHook: undefined },
    );
    expect(isPickResultPayload(result)).toBe(true);
    expect(isPickResultPayload({ ...result, documentTarget: { kind: 'vue' } })).toBe(false);
  });
});
