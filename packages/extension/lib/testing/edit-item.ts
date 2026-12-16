import type { ReactTarget, StyleContext, StylePendingChange } from '@csspicker/shared';
import { createBaseline } from '../diff/baseline';
import type { EditItem } from '../edit-store/types';

// 테스트 전용 편집 항목·데몬 응답 Fixture. 실제 계약 타입을 그대로 쓰고 값만 채운다.

export const testReactTarget: ReactTarget = {
  fiberKey: 'unknown',
  location: { file: '/repo/src/App.tsx', line: 12, column: 5, source: 'debugSource' },
  componentChain: [{ name: 'App', isUserCode: true }],
  slotSelector: ':scope > .slot',
  scope: 'instance',
};

export const testStyleContext: StyleContext = {
  detectedSystem: 'plain-css',
  cssLayers: [],
  hasUnlayeredConflict: false,
  recommendedEdit: 'plain-css-file',
};

export const UUID_A = '0f8fad5b-d9cb-469f-a165-70867728950e';
export const UUID_B = '9b2f6c1e-2d3a-4b5c-8d7e-1f2a3b4c5d6e';

export const createEditItem = (overrides: Partial<EditItem> = {}): EditItem => ({
  changeId: UUID_A,
  tabId: 101,
  frameId: 0,
  origin: 'http://localhost:5173',
  pageUrl: 'http://localhost:5173/',
  status: 'draft',
  reactTarget: testReactTarget,
  styleContext: testStyleContext,
  baseline: createBaseline([], []),
  edits: {},
  units: {},
  changes: [
    {
      property: 'color',
      before: null,
      beforeComputed: 'rgb(0, 0, 0)',
      after: 'red',
    },
  ],
  instanceCount: null,
  instanceConfirmed: true,
  previewEnabled: true,
  previewTargets: { scope: 'instance' },
  ...overrides,
});

export const createPendingChange = (
  overrides: Partial<StylePendingChange> = {},
): StylePendingChange => ({
  id: 'server-1',
  clientChangeId: UUID_A,
  createdAt: '2026-12-05T00:00:00.000Z',
  origin: 'http://localhost:5173',
  pageUrl: 'http://localhost:5173/',
  tabId: 101,
  status: 'pending',
  reactTarget: testReactTarget,
  styleContext: testStyleContext,
  changes: [
    {
      property: 'color',
      before: null,
      beforeComputed: 'rgb(0, 0, 0)',
      after: 'red',
    },
  ],
  ...overrides,
});
