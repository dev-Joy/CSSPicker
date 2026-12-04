import { afterEach, describe, expect, it } from 'vitest';
import { STYLE_FIXTURES } from '../testing/synthetic-style-sheets';
import { createReact18Scenario } from '../testing/synthetic-fiber';
import { isPickRequestPayload, isPickResultPayload, runPick } from './run-pick';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('runPick', () => {
  it('combines reactTarget, styleContext and warnings', () => {
    const { target } = createReact18Scenario(document);
    const result = runPick(
      { requestId: 'r1', x: 1, y: 2, scope: 'slot' },
      {
        doc: document,
        elementAt: () => target,
        sheets: STYLE_FIXTURES.plainCss(),
        devtoolsHook: undefined,
      },
    );
    expect(isPickResultPayload(result)).toBe(true);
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
});

describe('payload guards', () => {
  it('validates PICK_REQUEST payload', () => {
    expect(isPickRequestPayload({ requestId: 'a', x: 1, y: 2 })).toBe(true);
    expect(isPickRequestPayload({ requestId: 'a', x: 1, y: 2, scope: 'bogus' })).toBe(false);
    expect(isPickRequestPayload({ requestId: '', x: 1, y: 2 })).toBe(false);
    expect(isPickRequestPayload({ requestId: 'a', x: Number.NaN, y: 2 })).toBe(false);
  });
});
