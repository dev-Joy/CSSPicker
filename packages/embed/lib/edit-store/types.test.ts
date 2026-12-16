import type { DocumentTarget, StyleProps } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { createEditItem } from '../testing/edit-item';
import { draftInputOf } from './types';

const documentTarget: DocumentTarget = {
  kind: 'single-html',
  documentPath: '/',
  selector: '#cta',
  selectorUnique: true,
  matchCount: 1,
  classTokens: ['btn'],
  styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
};

describe('draftInputOf — documentTarget (spec §6.1.11, NFR-1)', () => {
  it('forwards documentTarget when present', () => {
    expect(draftInputOf(createEditItem({ documentTarget })).documentTarget).toEqual(documentTarget);
  });

  it('omits the key when absent', () => {
    expect('documentTarget' in draftInputOf(createEditItem())).toBe(false);
  });
});

describe('draftInputOf — styleProps (spec §6.1.12, INT-20261211-140650 AC-7)', () => {
  const styleProps: StyleProps = { componentName: 'Button', variant: 'outlined', sx: { p: 2 } };

  it('forwards styleProps when present', () => {
    const built = draftInputOf(createEditItem({ styleProps }));
    expect(built.kind !== 'dom_move' && built.styleProps).toEqual(styleProps);
  });

  it('omits the key when absent', () => {
    expect('styleProps' in draftInputOf(createEditItem())).toBe(false);
  });
});
