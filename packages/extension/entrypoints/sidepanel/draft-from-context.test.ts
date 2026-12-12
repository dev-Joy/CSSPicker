import type { StyleProps } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import type { EditContextResult } from '../../lib/messages/types';
import { draftFromContext, type Selection } from './draft-from-context';

const selection: Selection = {
  pickId: 'pick-1',
  tabId: 101,
  frameId: 0,
  pageUrl: 'http://localhost:5173/cart',
  reactTarget: {
    fiberKey: '__reactFiber$',
    location: { file: '/repo/src/CartCta.tsx', line: 4, column: 5, source: 'debugSource' },
    componentChain: [],
    slotSelector: '',
    scope: 'instance',
  },
  styleContext: {
    detectedSystem: 'plain-css',
    cssLayers: [],
    hasUnlayeredConflict: false,
    recommendedEdit: 'plain-css-file',
  },
  warnings: [],
};

const context: EditContextResult = {
  pickId: 'pick-1',
  viewportWidth: 1280,
  colorScheme: 'light',
  rootFontSizePx: 16,
  cssVariables: [],
  instanceCount: 1,
  instanceCountTruncated: false,
  authored: [],
  portalBoundaryIndexes: [],
  targetKeySet: ['i-abc'],
};

describe('draftFromContext (INT-20261211-140650 AC-7)', () => {
  it('copies context.styleProps into the draft item', () => {
    const styleProps: StyleProps = { componentName: 'Paper', sx: { p: 2 } };
    const item = draftFromContext(selection, { ...context, styleProps }, 101, 0, 'instance');
    expect(item.styleProps).toEqual(styleProps);
    expect(item.origin).toBe('http://localhost:5173');
    expect(item.status).toBe('draft');
  });

  it('omits the key when context.styleProps is absent', () => {
    const item = draftFromContext(selection, context, 101, 0, 'instance');
    expect('styleProps' in item).toBe(false);
  });
});
