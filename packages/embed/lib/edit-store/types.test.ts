import { MAX_SOURCE_PATH_HINTS, MAX_SOURCE_PATH_HINT_LENGTH } from '@csspicker/shared';
import type { DocumentTarget, DomMoveMutation, ReactTarget, StyleProps } from '@csspicker/shared';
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
    expect(built.kind !== 'dom_move' && built.kind !== 'text_change' && built.styleProps).toEqual(
      styleProps,
    );
  });

  it('omits the key when absent', () => {
    expect('styleProps' in draftInputOf(createEditItem())).toBe(false);
  });
});

describe('draftInputOf — sourcePathHints (INT-20261217-182318)', () => {
  const reactTargetWithHints: ReactTarget = {
    fiberKey: 'unknown',
    location: {
      file: 'src/App.tsx',
      rawFile: ' /repo/src/App.tsx ',
      line: 12,
      column: 5,
      source: 'debugSource',
    },
    componentChain: [
      {
        name: 'UpgradeButton',
        isUserCode: true,
        location: {
          file: 'src/components/UpgradeButton.tsx',
          line: 3,
          column: 1,
          source: 'debugSource',
        },
        definitionLocation: {
          file: 'src/components/UpgradeButton.tsx',
          line: 10,
          column: 1,
          source: 'debugSource',
        },
      },
      {
        name: 'App',
        isUserCode: true,
        location: { file: '   ', line: 1, column: 1, source: 'debugSource' },
      },
    ],
    slotSelector: ':scope > .slot',
    scope: 'instance',
  };

  it('collects trimmed unique hints from the target and component chain', () => {
    const built = draftInputOf(createEditItem({ reactTarget: reactTargetWithHints }));
    expect(built.sourcePathHints).toEqual([
      '/repo/src/App.tsx',
      'src/App.tsx',
      'src/components/UpgradeButton.tsx',
    ]);
  });

  it('omits the key when no hint path is present', () => {
    const built = draftInputOf(
      createEditItem({
        reactTarget: {
          ...reactTargetWithHints,
          location: { file: '   ', line: 1, column: 1, source: 'unresolved' },
          componentChain: [],
        },
      }),
    );
    expect('sourcePathHints' in built).toBe(false);
  });

  it('collects dom_move mutation element and target locations', () => {
    const mutation: DomMoveMutation = {
      kind: 'dom_move',
      action: 'reorder',
      movedElementSource: {
        file: 'src/Moved.tsx',
        rawFile: '/repo/src/Moved.tsx',
        line: 1,
        column: 1,
        source: 'debugSource',
      },
      referenceElementSource: null,
      newPosition: 'after',
      parentSelector: 'ul.list',
      movedSelector: '.item-a',
      referenceSelector: '.item-b',
      fromIndex: 0,
      toIndex: 1,
      movedReactTarget: {
        ...reactTargetWithHints,
        location: { file: 'src/MovedTarget.tsx', line: 2, column: 1, source: 'debugSource' },
        componentChain: [],
      },
      referenceReactTarget: {
        ...reactTargetWithHints,
        location: { file: 'src/ReferenceTarget.tsx', line: 2, column: 1, source: 'debugSource' },
        componentChain: [],
      },
    };
    const built = draftInputOf(
      createEditItem({
        kind: 'dom_move',
        domMove: mutation,
        changes: [],
        reactTarget: {
          ...reactTargetWithHints,
          location: { file: 'src/Moved.tsx', line: 1, column: 1, source: 'debugSource' },
          componentChain: [],
        },
      }),
    );
    expect(built.sourcePathHints).toEqual([
      'src/Moved.tsx',
      '/repo/src/Moved.tsx',
      'src/MovedTarget.tsx',
      'src/ReferenceTarget.tsx',
    ]);
  });

  it('bounds hint length and count', () => {
    const longFile = 'x'.repeat(MAX_SOURCE_PATH_HINT_LENGTH + 100);
    const chain = Array.from({ length: MAX_SOURCE_PATH_HINTS + 4 }, (_, index) => ({
      name: `C${index}`,
      isUserCode: true,
      location: {
        file: `src/file-${index}.tsx`,
        line: 1,
        column: 1,
        source: 'debugSource' as const,
      },
    }));
    const bounded = draftInputOf(
      createEditItem({
        reactTarget: {
          ...reactTargetWithHints,
          location: { file: longFile, line: 1, column: 1, source: 'debugSource' },
          componentChain: [],
        },
      }),
    );
    expect(bounded.sourcePathHints).toEqual([longFile.slice(0, MAX_SOURCE_PATH_HINT_LENGTH)]);

    const capped = draftInputOf(
      createEditItem({
        reactTarget: {
          ...reactTargetWithHints,
          location: { file: 'src/start.tsx', line: 1, column: 1, source: 'debugSource' },
          componentChain: chain,
        },
      }),
    );
    expect(capped.sourcePathHints).toHaveLength(MAX_SOURCE_PATH_HINTS);
    expect(capped.sourcePathHints?.[0]).toBe('src/start.tsx');
  });

  it('builds strict text_change draft input without style fields (INT-20261225-011038)', () => {
    const built = draftInputOf(
      createEditItem({
        kind: 'text_change',
        textChange: { before: '로그인', after: '시작하기', origin: 'unknown' },
        changes: [],
        styleRequest: 'ignored',
        rawCss: 'color: red',
        instanceCount: 2,
      }),
    );
    expect(built.kind).toBe('text_change');
    expect('styleContext' in built).toBe(false);
    expect('changes' in built).toBe(false);
    expect('rawCss' in built).toBe(false);
    expect('styleRequest' in built).toBe(false);
    if (built.kind === 'text_change') {
      expect(built.textChange).toEqual({ before: '로그인', after: '시작하기', origin: 'unknown' });
      expect(built.instanceCount).toBe(2);
    }
  });
});
