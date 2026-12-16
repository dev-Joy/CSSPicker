import type {
  CssDeclarationDiff,
  ReactTarget,
  StyleContext,
  StylePendingChange,
  StylePendingChangeDraftInput,
} from '../index.js';

// 테스트 전용 fixture (빌드 제외: tsconfig.build.json exclude src/testing/**)
export const CLIENT_CHANGE_ID_A = '3f1c2b7e-8a4d-4e2f-9b6a-1c2d3e4f5a6b';
export const CLIENT_CHANGE_ID_B = '7d9e0f1a-2b3c-4d5e-8f60-718293a4b5c6';

export const sampleReactTarget = (): ReactTarget => ({
  reactVersion: '19.0.0',
  fiberKey: '__reactFiber$',
  location: { file: 'src/components/Button.tsx', line: 42, column: 5, source: 'debugSource' },
  componentChain: [
    { name: 'button', isUserCode: false },
    {
      name: 'Button',
      isUserCode: true,
      location: { file: 'src/components/Button.tsx', line: 42, column: 5, source: 'debugSource' },
    },
  ],
  slotSelector: 'button',
  scope: 'instance',
  fingerprint: {
    ownerComponentName: 'Button',
    jsxTagHint: 'button',
    staticClassTokens: ['btn', 'btn-primary'],
    textSnippet: 'Save',
  },
});

export const sampleStyleContext = (): StyleContext => ({
  detectedSystem: 'tailwind-v4',
  cssLayers: ['theme', 'base', 'components', 'utilities'],
  hasUnlayeredConflict: false,
  recommendedEdit: 'jsx-classname',
});

export const sampleDiff = (): CssDeclarationDiff => ({
  property: 'padding',
  before: '8px',
  beforeComputed: '8px',
  after: '12px',
  unit: 'px',
});

export const sampleDraftInput = (
  overrides: Partial<StylePendingChangeDraftInput> = {},
): StylePendingChangeDraftInput => ({
  clientChangeId: CLIENT_CHANGE_ID_A,
  origin: 'http://127.0.0.1:5173',
  pageUrl: 'http://localhost:5173/',
  tabId: 7,
  reactTarget: sampleReactTarget(),
  styleContext: sampleStyleContext(),
  changes: [sampleDiff()],
  ...overrides,
});

export const samplePendingChange = (
  overrides: Partial<StylePendingChange> = {},
): StylePendingChange => ({
  ...sampleDraftInput(),
  id: 'c2a7f0d4-5b6e-4c1d-8e9f-0a1b2c3d4e5f',
  createdAt: '2026-12-04T01:02:03.000Z',
  status: 'pending',
  ...overrides,
});
