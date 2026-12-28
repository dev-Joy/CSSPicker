import { describe, expect, it } from 'vitest';
import { sanitizeLlmDeclarations, withoutLocallyCovered } from './llm-declarations';

describe('llm declarations (INT-20261224-123630 FR-15·FR-16)', () => {
  it('drops only unsafe declarations and keeps normalized last-wins values', () => {
    expect(
      sanitizeLlmDeclarations([
        { property: 'Display', value: ' grid ' },
        { property: 'gap', value: '4px' },
        { property: 'gap', value: '8px' },
        { property: 'position', value: 'fixed' },
        { property: 'color', value: 'var(--x)' },
      ]),
    ).toEqual({
      declarations: [
        { property: 'display', value: 'grid' },
        { property: 'gap', value: '8px' },
      ],
      droppedCount: 2,
    });
  });

  it('removes declarations covered by a local property but keeps border-radius (AC-12)', () => {
    const llm = [
      { property: 'padding-top', value: '1px' },
      { property: 'color', value: 'red' },
      { property: 'border-width', value: '2px' },
      { property: 'border-radius', value: '3px' },
      { property: 'gap', value: '4px' },
    ];
    const local = [
      { property: 'padding', value: '10px' },
      { property: 'color', value: 'blue' },
      { property: 'border', value: '1px solid red' },
    ];
    expect(withoutLocallyCovered(llm, local).map(({ property }) => property)).toEqual([
      'border-radius',
      'gap',
    ]);
  });

  it('lets a local gap cover row-gap and column-gap (INT-20261225-011031)', () => {
    const llm = ['row-gap', 'column-gap', 'gap'].map((property) => ({ property, value: '4px' }));
    expect(withoutLocallyCovered(llm, [{ property: 'gap', value: '8px' }])).toEqual([]);
    expect(withoutLocallyCovered(llm, [{ property: 'row-gap', value: '8px' }])).toHaveLength(2);
  });

  it('선택 요소의 flex 는 그 상자의 방향·줄바꿈을 덮지 않는다 (INT-20261225-011033)', () => {
    const llm = ['flex-grow', 'flex-direction', 'flex-wrap'].map((property) => ({
      property,
      value: 'x',
    }));
    expect(
      withoutLocallyCovered(llm, [{ property: 'flex', value: '1' }]).map(
        ({ property }) => property,
      ),
    ).toEqual(['flex-direction', 'flex-wrap']);
  });
});
