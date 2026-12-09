import { describe, expect, it } from 'vitest';
import { DEFAULT_VALUES } from './catalog';
import {
  createInitialPlaygroundState,
  deriveInitialValues,
  derivePlaygroundTarget,
} from './initial-values';
import { PLAYGROUND_CONTROL_KEYS } from './types';
import type { PlaygroundSelection } from './types';

// AC-4 — 선택 요소 정보로 대상 명칭·파일·초기값을 채우고, 미수집 컨트롤은 기본값 + 폴백 키.

const selection: PlaygroundSelection = {
  reactTarget: {
    fiberKey: 'unknown',
    location: { file: 'src/pages/user/Login.tsx', line: 10, column: 3, source: 'debugSource' },
    componentChain: [
      { name: 'button', isUserCode: false },
      {
        name: 'ZBCFieldWrapper',
        isUserCode: true,
        location: { file: 'src/pages/user/Login.tsx', line: 21, column: 5, source: 'debugSource' },
        definitionLocation: {
          file: 'src/components/ZBCField.tsx',
          line: 8,
          column: 1,
          source: 'debugSource',
        },
      },
      { name: 'LoginPage', isUserCode: true },
    ],
  },
  styleContext: {
    cssVariables: [
      { name: '--zbc-primary-bg', value: '#4F46E5', scope: 'root' },
      { name: '--zbc-primary-fg', value: '#ffffff', scope: 'root' },
    ],
  },
};

describe('derivePlaygroundTarget', () => {
  it('uses the active chain node name and definition file (FR-4·AC-4)', () => {
    const target = derivePlaygroundTarget(selection, 1);
    expect(target.screenLabel).toBe('ZBCFieldWrapper');
    expect(target.file).toBe('src/components/ZBCField.tsx');
    expect(target.cssVariables).toEqual([
      { name: '--zbc-primary-bg', value: '#4F46E5' },
      { name: '--zbc-primary-fg', value: '#ffffff' },
    ]);
  });

  it('falls back to location then reactTarget.location file', () => {
    expect(derivePlaygroundTarget(selection, 0).file).toBe('src/pages/user/Login.tsx');
    expect(derivePlaygroundTarget(selection, 2).file).toBe('src/pages/user/Login.tsx');
  });

  it('falls back to the leaf name when there is no active chain index', () => {
    expect(derivePlaygroundTarget(selection, null).screenLabel).toBe('button');
  });

  it('returns the unspecified target for a null selection', () => {
    const target = derivePlaygroundTarget(null, null);
    expect(target.screenLabel).toBeNull();
    expect(target.file).toBeNull();
    expect(target.cssVariables).toEqual([]);
    expect(target.groups).toEqual({});
    expect(target.fallbackKeys).toEqual([]);
  });
});

describe('deriveInitialValues', () => {
  it('returns catalog defaults with every control marked as fallback when nothing is collected', () => {
    const { values, fallbackKeys } = deriveInitialValues(null);
    expect(values).toEqual(DEFAULT_VALUES);
    expect([...fallbackKeys]).toEqual([...PLAYGROUND_CONTROL_KEYS]);
  });

  it('fills mapped controls from computed values and clears their fallback keys (FR-4)', () => {
    const { values, fallbackKeys } = deriveInitialValues({
      width: '612px',
      height: '44px',
      'padding-top': '24px',
      'margin-bottom': '18px',
      'border-top-width': '1px',
      'border-top-left-radius': '12px',
      'box-shadow': 'rgba(15, 23, 42, 0.22) 0px 20px 48px -8px',
    });
    expect(values.card).toEqual({
      widthPx: 612,
      paddingPx: 24,
      radiusPx: 12,
      shadow: 'strong',
      border: true,
      brandHeader: { enabled: true, title: '', subtitle: '' },
    });
    expect(values.field.gapPx).toBe(18);
    expect(values.field.inputHeightPx).toBe(44);
    expect(fallbackKeys).not.toContain('card.widthPx');
    expect(fallbackKeys).not.toContain('card.shadow');
    expect(fallbackKeys).not.toContain('card.border');
    expect(fallbackKeys).not.toContain('field.inputHeightPx');
    expect(fallbackKeys).toContain('field.labelMode');
    expect(fallbackKeys).toContain('action.accentHue');
    expect(fallbackKeys).toHaveLength(PLAYGROUND_CONTROL_KEYS.length - 7);
  });

  it('clamps out-of-range numbers and keeps the fallback for unparsable values', () => {
    const { values, fallbackKeys } = deriveInitialValues({
      width: '2000px',
      'border-top-width': '0px',
      'box-shadow': 'rgb(1, 2, 3) 1px 1px 1px 0px',
    });
    expect(values.card.widthPx).toBe(960);
    expect(values.card.border).toBe(false);
    expect(values.card.shadow).toBe(DEFAULT_VALUES.card.shadow);
    expect(fallbackKeys).toContain('card.shadow');
    expect(fallbackKeys).not.toContain('card.widthPx');
    expect(fallbackKeys).not.toContain('card.border');
  });
});

describe('createInitialPlaygroundState', () => {
  it('combines the derived target with initial values and fallback keys', () => {
    const state = createInitialPlaygroundState(selection, 1, { width: '500px' });
    expect(state.target.screenLabel).toBe('ZBCFieldWrapper');
    expect(state.target.file).toBe('src/components/ZBCField.tsx');
    expect(state.target.fallbackKeys).toEqual(state.fallbackKeys);
    expect(state.values.card.widthPx).toBe(500);
    expect(state.values.card.paddingPx).toBe(DEFAULT_VALUES.card.paddingPx);
  });
});
