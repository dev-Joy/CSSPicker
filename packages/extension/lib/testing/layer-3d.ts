import type { Layer3DNode, Layer3DSnapshot, ReactTarget } from '@csspicker/shared';

// 테스트 전용 3D 스냅샷 Fixture. 실제 계약 타입을 그대로 쓰고 값만 채운다.

export const test3DReactTarget: ReactTarget = {
  fiberKey: 'unknown',
  location: { file: '/repo/src/Card.tsx', line: 42, column: 5, source: 'debugSource' },
  componentChain: [{ name: 'Card', isUserCode: true }],
  slotSelector: ':scope > .slot',
  scope: 'instance',
};

export const create3DNode = (overrides: Partial<Layer3DNode> = {}): Layer3DNode => ({
  nodeId: 'n1',
  componentName: 'Card',
  depth: 0,
  rect: { x: 0, y: 0, width: 100, height: 80 },
  isOffscreen: false,
  isLibrary: false,
  isLibrarySource: 'heuristic',
  isHost: false,
  parentId: null,
  childIds: [],
  ...overrides,
});

export const create3DSnapshot = (overrides: Partial<Layer3DSnapshot> = {}): Layer3DSnapshot => ({
  mode: 'subtree-focus',
  nodes: [],
  wrapperClusters: [],
  portalGroupIds: [],
  viewport: { width: 1280, height: 720, devicePixelRatio: 1 },
  viewportOnlyBase: true,
  truncated: false,
  snapshotDirty: false,
  ...overrides,
});
