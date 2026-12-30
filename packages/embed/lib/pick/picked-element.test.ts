import { describe, expect, it } from 'vitest';
import type { SourceLocation } from '@csspicker/shared';
import { pickedElementOf, rememberPickedElement } from './picked-element';

// INT-20261225-011042 §6.3 — 문서당 마지막 선택 요소 1건 기억·조회.

const LOCATION: SourceLocation = {
  file: 'src/Button.tsx',
  line: 12,
  column: 4,
  source: 'debugSource',
};

describe('picked-element', () => {
  it('remembers only the latest picked element per document and matches by pickId', () => {
    const doc = document.implementation.createHTMLDocument('first');
    const otherDoc = document.implementation.createHTMLDocument('second');
    const one = doc.createElement('button');
    const two = doc.createElement('span');
    const other = otherDoc.createElement('div');

    expect(pickedElementOf(doc, 'pick-1')).toBeUndefined();

    rememberPickedElement(doc, { pickId: 'pick-1', element: one });
    expect(pickedElementOf(doc, 'pick-1')).toEqual({ pickId: 'pick-1', element: one });
    expect(pickedElementOf(doc, 'pick-2')).toBeUndefined();

    rememberPickedElement(doc, { pickId: 'pick-2', element: two, location: LOCATION });
    expect(pickedElementOf(doc, 'pick-1')).toBeUndefined();
    expect(pickedElementOf(doc, 'pick-2')).toEqual({
      pickId: 'pick-2',
      element: two,
      location: LOCATION,
    });

    rememberPickedElement(otherDoc, { pickId: 'pick-other', element: other });
    expect(pickedElementOf(otherDoc, 'pick-other')).toEqual({
      pickId: 'pick-other',
      element: other,
    });
    expect(pickedElementOf(doc, 'pick-2')?.element).toBe(two);
  });
});
