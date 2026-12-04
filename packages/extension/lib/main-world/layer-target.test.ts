import { afterEach, describe, expect, it } from 'vitest';
import { componentNameOf } from '../fiber/resolve-react-target';
import { createLayerChainScenario } from '../testing/layer-chain-scenario';
import { layerElementOf, ownerAtLayer } from './layer-target';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('layer target (FR-03)', () => {
  it('resolves the host element and owner for each componentChain index', () => {
    const scenario = createLayerChainScenario(document);

    expect(layerElementOf(scenario.targetHostFiber, 0)).toBe(scenario.target);
    expect(layerElementOf(scenario.targetHostFiber, 1)).toBe(scenario.inner);
    expect(layerElementOf(scenario.targetHostFiber, 2)).toBe(scenario.outermost);

    expect(componentNameOf(ownerAtLayer(scenario.targetHostFiber, 0) ?? {})).toBe('CustomButton');
    expect(componentNameOf(ownerAtLayer(scenario.targetHostFiber, 1) ?? {})).toBe('MuiPaper');
    expect(componentNameOf(ownerAtLayer(scenario.targetHostFiber, 2) ?? {})).toBe('Page');
  });

  it('returns null for out-of-range or invalid layer indexes', () => {
    const scenario = createLayerChainScenario(document);
    expect(layerElementOf(scenario.targetHostFiber, 3)).toBeNull();
    expect(layerElementOf(scenario.targetHostFiber, -1)).toBeNull();
    expect(layerElementOf(scenario.targetHostFiber, 1.5)).toBeNull();
  });
});
