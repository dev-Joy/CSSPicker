import { describe, expect, it } from 'vitest';
import { collectChanges, createBaseline } from './baseline';

describe('createBaseline / collectChanges', () => {
  it('uses authored before when present and computed otherwise', () => {
    const baseline = createBaseline(
      [
        {
          property: 'color',
          before: 'red',
          beforeComputed: 'rgb(255, 0, 0)',
        },
      ],
      [
        { property: 'color', beforeComputed: 'rgb(255, 0, 0)' },
        { property: 'width', beforeComputed: '342.5px' },
      ],
    );

    expect(baseline.get('color')).toEqual({
      before: 'red',
      beforeComputed: 'rgb(255, 0, 0)',
    });
    expect(baseline.get('width')).toEqual({
      before: null,
      beforeComputed: '342.5px',
    });
  });

  it('excludes untouched and reverted values and keeps beforeComputed', () => {
    const baseline = createBaseline(
      [
        {
          property: 'color',
          before: 'red',
          beforeComputed: 'rgb(255, 0, 0)',
          matchedToken: 'var(--danger)',
          resolvedTokenValue: '#ff0000',
        },
      ],
      [
        { property: 'color', beforeComputed: 'rgb(255, 0, 0)' },
        { property: 'width', beforeComputed: '342.5px' },
      ],
    );

    const changes = collectChanges(
      baseline,
      new Map([
        ['color', 'red'], // 원복 → 제외
        ['width', '342.5px'], // 미수정 computed → 제외
        ['margin', '8px'], // 신규 속성
      ]),
      (property) => (property === 'margin' ? 'px' : undefined),
    );

    expect(changes).toEqual([
      {
        property: 'margin',
        before: null,
        beforeComputed: '',
        after: '8px',
        unit: 'px',
      },
    ]);
  });

  it('includes a changed property diff with authored token metadata', () => {
    const baseline = createBaseline(
      [
        {
          property: 'background-color',
          before: 'var(--primary)',
          beforeComputed: 'rgb(59, 130, 246)',
          matchedToken: 'var(--primary)',
          resolvedTokenValue: '#3b82f6',
        },
      ],
      [],
    );

    const changes = collectChanges(
      baseline,
      new Map([['background-color', 'var(--secondary)']]),
      () => undefined,
    );

    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      property: 'background-color',
      before: 'var(--primary)',
      beforeComputed: 'rgb(59, 130, 246)',
      after: 'var(--secondary)',
      matchedToken: 'var(--primary)',
      resolvedTokenValue: '#3b82f6',
    });
  });

  it.each(['padding', 'margin'])('%s 뒤의 한쪽 값은 처음 값과 같아도 남긴다', (space) => {
    const baseline = createBaseline([], [{ property: `${space}-top`, beforeComputed: '5px' }]);
    const read = (...edits: [string, string][]): string[] =>
      collectChanges(baseline, new Map(edits), () => undefined).map(({ property }) => property);
    expect(read([space, '20px'], [`${space}-top`, '5px'])).toEqual([space, `${space}-top`]);
    expect(read([`${space}-top`, '9px'], [space, '20px'])).toEqual([`${space}-top`, space]);
    expect(read([`${space}-top`, '5px'])).toEqual([]);
  });
});
