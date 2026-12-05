import { describe, expect, it } from 'vitest';
import {
  VITE_JSX_RUNTIME_URL,
  createComponentFiber,
  reactDevStack,
} from '../testing/synthetic-fiber';
import { componentTokenOf, hash12, mountTokenOf, sourceKeyOfFiber, typeKeyOf } from './source-key';

describe('source key', () => {
  it('uses _debugSource coordinates for React 16~18', () => {
    const fiber = createComponentFiber('Row', {
      source: { fileName: '/repo/src/List.tsx', lineNumber: 12, columnNumber: 5 },
    });
    expect(sourceKeyOfFiber(fiber)).toBe('/repo/src/List.tsx:12:5');
  });

  it('falls back to the top user frame of _debugStack for React 19', () => {
    const fiber = createComponentFiber('Panel', {
      stack: reactDevStack(
        ['Panel (http://localhost:5173/src/Panel.tsx?t=1:12:7)'],
        VITE_JSX_RUNTIME_URL,
      ),
    });
    expect(sourceKeyOfFiber(fiber)).toBe('http://localhost:5173/src/Panel.tsx?t=1:12:7');
  });

  it('returns null when no source information exists (unresolved)', () => {
    expect(sourceKeyOfFiber(createComponentFiber('Anonymous'))).toBeNull();
  });

  it('returns null when line/column are not positive integers (NEW-08)', () => {
    expect(
      sourceKeyOfFiber(
        createComponentFiber('ZeroLine', {
          source: { fileName: '/repo/src/List.tsx', lineNumber: 0, columnNumber: 5 },
        }),
      ),
    ).toBeNull();
    expect(
      sourceKeyOfFiber(
        createComponentFiber('ZeroColumn', {
          source: { fileName: '/repo/src/List.tsx', lineNumber: 12, columnNumber: 0 },
        }),
      ),
    ).toBeNull();
  });

  it('hash12 is deterministic and 12 chars long', () => {
    expect(hash12('abc')).toBe(hash12('abc'));
    expect(hash12('abc')).toHaveLength(12);
    expect(hash12('abc')).not.toBe(hash12('abd'));
  });

  it('builds stable instance and component tokens', () => {
    expect(mountTokenOf('/repo/src/List.tsx:12:5', 0)).toBe(
      mountTokenOf('/repo/src/List.tsx:12:5', 0),
    );
    expect(mountTokenOf('/repo/src/List.tsx:12:5', 0)).toMatch(/^i-[0-9a-f]{12}$/);
    expect(mountTokenOf('/repo/src/List.tsx:12:5', 1)).not.toBe(
      mountTokenOf('/repo/src/List.tsx:12:5', 0),
    );
    const type = () => null;
    expect(typeKeyOf(type)).toBe(typeKeyOf(type));
    expect(componentTokenOf('t1')).toMatch(/^c-[0-9a-f]{12}$/);
    expect(typeKeyOf('host-tag')).toBeNull();
  });
});
