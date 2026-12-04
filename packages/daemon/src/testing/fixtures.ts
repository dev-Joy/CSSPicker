import { randomUUID } from 'node:crypto';
import type { PendingChange, PendingChangeDraftInput } from '@csspicker/shared';

// 테스트 전용 fixture — 타입은 @csspicker/shared 에서 import(재정의 금지)
export const draftInput = (
  overrides: Partial<PendingChangeDraftInput> = {},
): PendingChangeDraftInput => ({
  clientChangeId: randomUUID(),
  origin: 'http://localhost:5173',
  pageUrl: 'http://localhost:5173/dashboard?tab=1',
  tabId: 101,
  reactTarget: {
    reactVersion: '19.0.0',
    fiberKey: '__reactFiber$',
    location: { file: 'src/components/Button.tsx', line: 42, column: 5, source: 'debugSource' },
    componentChain: [{ name: 'Button', isUserCode: true }],
    slotSelector: 'button',
    scope: 'instance',
    fingerprint: {
      ownerComponentName: 'Button',
      jsxTagHint: 'button',
      staticClassTokens: ['btn'],
      textSnippet: 'Save',
    },
  },
  styleContext: {
    detectedSystem: 'tailwind-v4',
    cssLayers: ['theme', 'base', 'components', 'utilities'],
    hasUnlayeredConflict: false,
    recommendedEdit: 'jsx-classname',
  },
  changes: [
    { property: 'padding', before: null, beforeComputed: '8px', after: '12px', unit: 'px' },
  ],
  ...overrides,
});

export const pendingChange = (overrides: Partial<PendingChange> = {}): PendingChange => ({
  ...draftInput(),
  id: randomUUID(),
  createdAt: new Date(0).toISOString(),
  status: 'pending',
  ...overrides,
});
