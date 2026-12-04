import { afterEach, describe, expect, it } from 'vitest';
import {
  createNonReactScenario,
  createReact16Scenario,
  createReact18Scenario,
  createReact19StackScenario,
} from '../testing/synthetic-fiber';
import { findFiber } from './find-fiber';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('findFiber', () => {
  it('finds React 16.x __reactInternalInstance$ on the element', () => {
    const { target } = createReact16Scenario(document);
    const found = findFiber(target);
    expect(found?.fiberKey).toBe('__reactInternalInstance$');
    expect(found?.hostElement).toBe(target);
  });

  it('ascends parentElement to find React 17~18 __reactFiber$', () => {
    const { target } = createReact18Scenario(document);
    const found = findFiber(target);
    expect(found?.fiberKey).toBe('__reactFiber$');
    expect(found?.hostElement).toBe(target.parentElement);
  });

  it('finds React 19 __reactFiber$', () => {
    const { target } = createReact19StackScenario(document);
    expect(findFiber(target)?.fiberKey).toBe('__reactFiber$');
  });

  it('returns null for non-React DOM (E-01)', () => {
    const { target } = createNonReactScenario(document);
    expect(findFiber(target)).toBeNull();
    expect(findFiber(null)).toBeNull();
  });
});
