import { describe, expect, it } from 'vitest';
import { PANE_BREAKPOINTS, applyPaneBand, paneBandOf, type PanePrefs } from './pane-layout';

const BOTH_OPEN: PanePrefs = { treeOpen: true, inspectorOpen: true };
const BOTH_CLOSED: PanePrefs = { treeOpen: false, inspectorOpen: false };

describe('paneBandOf (FR-09)', () => {
  it('exposes the 1180/900/720 breakpoints', () => {
    expect(PANE_BREAKPOINTS).toEqual({ wide: 1180, medium: 900, narrow: 720 });
  });

  it('maps widths to bands at the exact boundaries', () => {
    expect(paneBandOf(1180)).toBe('wide');
    expect(paneBandOf(1179)).toBe('medium');
    expect(paneBandOf(900)).toBe('medium');
    expect(paneBandOf(899)).toBe('narrow');
    expect(paneBandOf(720)).toBe('narrow');
    expect(paneBandOf(719)).toBe('tiny');
    expect(paneBandOf(480)).toBe('tiny');
  });

  it('treats non-finite widths as the narrowest band', () => {
    expect(paneBandOf(Number.NaN)).toBe('tiny');
    expect(paneBandOf(Number.POSITIVE_INFINITY)).toBe('tiny');
    expect(paneBandOf(0)).toBe('tiny');
  });
});

describe('applyPaneBand (FR-09)', () => {
  it('opens both panels in the wide band', () => {
    expect(applyPaneBand('wide', BOTH_CLOSED)).toEqual({ treeOpen: true, inspectorOpen: true });
  });

  it('auto-collapses only the inspector in the medium band', () => {
    expect(applyPaneBand('medium', BOTH_OPEN)).toEqual({ treeOpen: true, inspectorOpen: false });
    expect(applyPaneBand('medium', BOTH_CLOSED)).toEqual({ treeOpen: false, inspectorOpen: false });
  });

  it('keeps only the tree in the narrow band', () => {
    expect(applyPaneBand('narrow', BOTH_CLOSED)).toEqual({ treeOpen: true, inspectorOpen: false });
  });

  it('collapses both panels in the tiny band', () => {
    expect(applyPaneBand('tiny', BOTH_OPEN)).toEqual({ treeOpen: false, inspectorOpen: false });
  });
});
