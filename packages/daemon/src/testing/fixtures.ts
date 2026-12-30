import { randomUUID } from 'node:crypto';
import type {
  DomMoveMutation,
  DomMovePendingChange,
  DomMovePendingChangeDraftInput,
  StylePendingChange,
  StylePendingChangeDraftInput,
  TextChange,
  TextChangePendingChange,
  TextChangePendingChangeDraftInput,
} from '@csspicker/shared';

// 테스트 전용 fixture — 타입은 @csspicker/shared 에서 import(재정의 금지)
export const draftInput = (
  overrides: Partial<StylePendingChangeDraftInput> = {},
): StylePendingChangeDraftInput => ({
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

export const pendingChange = (overrides: Partial<StylePendingChange> = {}): StylePendingChange => ({
  ...draftInput(),
  id: randomUUID(),
  createdAt: new Date(0).toISOString(),
  status: 'pending',
  ...overrides,
});

export const domMoveDraftInput = (
  overrides: Partial<Omit<DomMovePendingChangeDraftInput, 'mutation'>> & {
    readonly mutation?: Partial<DomMoveMutation>;
  } = {},
): DomMovePendingChangeDraftInput => {
  const { mutation: mutationOverrides, ...rest } = overrides;
  return {
    kind: 'dom_move',
    clientChangeId: randomUUID(),
    origin: 'http://localhost:5173',
    pageUrl: 'http://localhost:5173/dashboard?tab=1',
    tabId: 101,
    reactTarget: {
      reactVersion: '19.0.0',
      fiberKey: '__reactFiber$',
      location: { file: 'src/components/Button.tsx', line: 42, column: 5, source: 'debugSource' },
      componentChain: [{ name: 'Button', isUserCode: true }],
      slotSelector: 'ul > li:nth-child(2)',
      scope: 'instance',
    },
    mutation: {
      kind: 'dom_move',
      action: 'reorder',
      movedElementSource: {
        file: 'src/components/Button.tsx',
        line: 42,
        column: 5,
        source: 'debugSource',
      },
      referenceElementSource: {
        file: 'src/components/Button.tsx',
        line: 50,
        column: 5,
        source: 'debugSource',
      },
      newPosition: 'before',
      parentSelector: 'ul.list',
      movedSelector: 'ul.list > li:nth-child(2)',
      referenceSelector: 'ul.list > li:nth-child(1)',
      fromIndex: 1,
      toIndex: 0,
      ...mutationOverrides,
    },
    ...rest,
  };
};

export const domMovePendingChange = (
  overrides: Partial<Omit<DomMovePendingChange, 'mutation'>> & {
    readonly mutation?: Partial<DomMoveMutation>;
  } = {},
): DomMovePendingChange => {
  const { mutation: mutationOverrides, ...rest } = overrides;
  return {
    ...domMoveDraftInput({
      ...(mutationOverrides === undefined ? {} : { mutation: mutationOverrides }),
    }),
    id: randomUUID(),
    createdAt: new Date(0).toISOString(),
    status: 'pending',
    ...rest,
  };
};

export const textChangeDraftInput = (
  overrides: Partial<Omit<TextChangePendingChangeDraftInput, 'textChange'>> & {
    readonly textChange?: Partial<TextChange>;
  } = {},
): TextChangePendingChangeDraftInput => {
  const { textChange: textChangeOverrides, ...rest } = overrides;
  return {
    kind: 'text_change',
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
        textSnippet: '로그인',
      },
    },
    textChange: {
      before: '로그인',
      after: '시작하기',
      origin: 'unknown',
      ...textChangeOverrides,
    },
    ...rest,
  };
};

export const textChangePendingChange = (
  overrides: Partial<Omit<TextChangePendingChange, 'textChange'>> & {
    readonly textChange?: Partial<TextChange>;
  } = {},
): TextChangePendingChange => {
  const { textChange: textChangeOverrides, ...rest } = overrides;
  return {
    ...textChangeDraftInput({
      ...(textChangeOverrides === undefined ? {} : { textChange: textChangeOverrides }),
    }),
    id: randomUUID(),
    createdAt: new Date(0).toISOString(),
    status: 'pending',
    ...rest,
  };
};
