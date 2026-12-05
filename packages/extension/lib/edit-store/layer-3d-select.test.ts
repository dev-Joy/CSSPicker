import type { Layer3DNode, Layer3DSnapshot, ReactTarget, WrapperCluster } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import type { EditContextResult } from '../messages/types';
import { draftFrom3DNode, resolve3DReactTarget } from './layer-3d-select';

const reactTarget: ReactTarget = {
  fiberKey: 'unknown',
  location: { file: '/repo/src/App.tsx', line: 12, column: 5, source: 'debugSource' },
  componentChain: [{ name: 'App', isUserCode: true }],
  slotSelector: ':scope > .outline',
  scope: 'instance',
};

const node = (overrides: Partial<Layer3DNode> & Pick<Layer3DNode, 'nodeId'>): Layer3DNode => ({
  componentName: overrides.nodeId,
  depth: 0,
  rect: { x: 0, y: 0, width: 10, height: 10 },
  isOffscreen: false,
  isLibrary: false,
  isLibrarySource: 'heuristic',
  isHost: false,
  parentId: null,
  childIds: [],
  ...overrides,
});

const snapshotOf = (nodes: Layer3DNode[], clusters: WrapperCluster[] = []): Layer3DSnapshot => ({
  mode: 'subtree-focus',
  nodes,
  wrapperClusters: clusters,
  portalGroupIds: [],
  viewport: { width: 1280, height: 720, devicePixelRatio: 1 },
  viewportOnlyBase: true,
  truncated: false,
  snapshotDirty: false,
});

const input = (selected: Layer3DNode, snapshot: Layer3DSnapshot) =>
  ({
    node: selected,
    snapshot,
    tabId: 101,
    frameId: 0,
    origin: 'http://localhost:5173',
    pageUrl: 'http://localhost:5173/',
  }) as const;

describe('draftFrom3DNode (FR-15)', () => {
  it('creates a normal EditItem draft with slot scope when the node has a slotSelector', () => {
    const parent = node({ nodeId: 'parent', reactTarget });
    const selected = node({
      nodeId: 'slot',
      parentId: 'parent',
      slotSelector: '.MuiOutlinedInput-notchedOutline',
    });
    const draft = draftFrom3DNode(input(selected, snapshotOf([parent, selected])));

    expect(draft).not.toBeNull();
    expect(draft?.status).toBe('draft');
    expect(draft?.changeId.length).toBeGreaterThan(8);
    expect(draft?.tabId).toBe(101);
    expect(draft?.pageUrl).toBe('http://localhost:5173/');
    expect(draft?.changes).toEqual([]);
    expect(draft?.previewEnabled).toBe(true);
    expect(draft?.previewTargets).toEqual({
      scope: 'slot',
      slotSelector: '.MuiOutlinedInput-notchedOutline',
    });
    expect(draft?.reactTarget.location.file).toBe('/repo/src/App.tsx');
    expect(draft?.reactTarget.scope).toBe('slot');
    expect(draft?.baseline.size).toBe(0);
    expect(draft?.styleContext.pseudoState).toBe('default');
  });

  it('falls back to the nearest ancestor reactTarget and keeps instance scope', () => {
    const grand = node({ nodeId: 'grand', reactTarget });
    const parent = node({ nodeId: 'parent', parentId: 'grand' });
    const selected = node({ nodeId: 'selected', parentId: 'parent' });
    const snapshot = snapshotOf([grand, parent, selected]);

    expect(resolve3DReactTarget(selected, snapshot)).toEqual(reactTarget);
    const draft = draftFrom3DNode(input(selected, snapshot));
    expect(draft?.previewTargets).toEqual({
      scope: 'instance',
      slotSelector: ':scope > .outline',
    });
    expect(draft?.reactTarget.scope).toBe('instance');
  });

  it('uses a node reactTarget first', () => {
    const own: ReactTarget = { ...reactTarget, location: { ...reactTarget.location, line: 99 } };
    const selected = node({ nodeId: 'own', reactTarget: own });
    const draft = draftFrom3DNode(input(selected, snapshotOf([selected])));
    expect(draft?.reactTarget.location.line).toBe(99);
  });

  it('returns null when neither the node nor its ancestors have a reactTarget', () => {
    const selected = node({ nodeId: 'plain', slotSelector: '.item' });
    expect(draftFrom3DNode(input(selected, snapshotOf([selected])))).toBeNull();
  });

  it('forwards mount tokens and instance metadata', () => {
    const selected = node({ nodeId: 'n', reactTarget });
    const draft = draftFrom3DNode({
      ...input(selected, snapshotOf([selected])),
      mountTokens: ['i-a', 'c-b'],
      instanceCount: 3,
      instanceCountTruncated: true,
    });
    expect(draft?.previewTargets.mountTokens).toEqual(['i-a', 'c-b']);
    expect(draft?.instanceCount).toBe(3);
    expect(draft?.instanceCountTruncated).toBe(true);
    expect(draft?.instanceConfirmed).toBe(false);
  });

  it('fills baseline and mount tokens from the EDIT_CONTEXT_RESULT (NEW-03)', () => {
    const selected = node({
      nodeId: 'slot',
      reactTarget,
      slotSelector: '.MuiOutlinedInput-notchedOutline',
    });
    const context: EditContextResult = {
      pickId: '3d-1',
      viewportWidth: 1440,
      colorScheme: 'dark',
      rootFontSizePx: 18,
      cssVariables: [{ name: '--primary', value: '#3b82f6', scope: 'root' }],
      instanceCount: 4,
      instanceCountTruncated: false,
      authored: [
        { property: 'width', before: '10px', beforeComputed: '10px' },
        { property: 'color', before: 'var(--primary)', beforeComputed: 'rgb(59, 130, 246)' },
      ],
      portalBoundaryIndexes: [],
      targetKeySet: ['i-a', 'i-b'],
      reactTarget: { ...reactTarget, slotSelector: ':scope > .from-context' },
    };

    const draft = draftFrom3DNode({
      ...input(selected, snapshotOf([selected])),
      context,
    });

    expect(draft).not.toBeNull();
    expect(draft?.status).toBe('draft');
    expect(draft?.baseline.size).toBeGreaterThan(0);
    expect(draft?.previewTargets.mountTokens).toEqual(['i-a', 'i-b']);
    // 노드 슬롯 선택자를 유지한다(컨텍스트의 leaf 셀렉터로 덮어쓰지 않음).
    expect(draft?.previewTargets.slotSelector).toBe('.MuiOutlinedInput-notchedOutline');
    expect(draft?.rootFontSizePx).toBe(18);
    expect(draft?.instanceCount).toBe(4);
    expect(draft?.styleContext.viewportWidth).toBe(1440);
    expect(draft?.styleContext.colorScheme).toBe('dark');
  });
});
