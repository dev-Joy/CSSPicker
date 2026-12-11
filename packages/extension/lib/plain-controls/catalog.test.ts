import { describe, expect, it } from 'vitest';
import { DEFAULT_VALUES, NUMBER_CONTROLS, SHADOW_BY_LABEL } from '../playground/catalog';
import {
  PLAIN_CONTROLS,
  PLAIN_CONTROL_FALLBACKS,
  PLAIN_CONTROL_KEYS,
  numberRangeOf,
} from './catalog';
import type { PlainControlKey } from './catalog';

// AC-2 — 12키 카탈로그가 spec §6.1 표와 일치하고 라벨·범위·그림자 값이 공유 카탈로그(`lib/playground/catalog`)와 동일하다.

type ExpectedRow = {
  readonly key: PlainControlKey;
  readonly group: 'card' | 'field' | 'action';
  readonly label: string;
  readonly kind: 'number' | 'shadow' | 'boolean';
  readonly properties: readonly string[];
  readonly unit: 'px' | '°' | null;
};

const EXPECTED: readonly ExpectedRow[] = [
  {
    key: 'card.widthPx',
    group: 'card',
    label: '폭',
    kind: 'number',
    properties: ['width', 'max-width'],
    unit: 'px',
  },
  {
    key: 'card.paddingPx',
    group: 'card',
    label: '패딩',
    kind: 'number',
    properties: ['padding', 'padding-top'],
    unit: 'px',
  },
  {
    key: 'card.radiusPx',
    group: 'card',
    label: '모서리',
    kind: 'number',
    properties: ['border-radius', 'border-top-left-radius'],
    unit: 'px',
  },
  {
    key: 'card.shadow',
    group: 'card',
    label: '그림자',
    kind: 'shadow',
    properties: ['box-shadow'],
    unit: null,
  },
  {
    key: 'card.border',
    group: 'card',
    label: '테두리 표시',
    kind: 'boolean',
    properties: ['border', 'border-width'],
    unit: null,
  },
  {
    key: 'field.gapPx',
    group: 'field',
    label: '필드 간격',
    kind: 'number',
    properties: ['margin-bottom'],
    unit: 'px',
  },
  {
    key: 'field.inputHeightPx',
    group: 'field',
    label: '입력 높이',
    kind: 'number',
    properties: ['height', 'min-height'],
    unit: 'px',
  },
  {
    key: 'field.inputRadiusPx',
    group: 'field',
    label: '입력 모서리',
    kind: 'number',
    properties: ['border-radius', 'border-top-left-radius'],
    unit: 'px',
  },
  {
    key: 'action.buttonRadiusPx',
    group: 'action',
    label: '버튼 모서리',
    kind: 'number',
    properties: ['border-radius', 'border-top-left-radius'],
    unit: 'px',
  },
  {
    key: 'action.accentHue',
    group: 'action',
    label: '강조색',
    kind: 'number',
    properties: ['background-color', 'color'],
    unit: '°',
  },
  {
    key: 'action.linkTopMarginPx',
    group: 'action',
    label: '링크 상단 여백',
    kind: 'number',
    properties: ['margin-top'],
    unit: 'px',
  },
  {
    key: 'action.buttonFullWidth',
    group: 'action',
    label: '버튼 전체 폭',
    kind: 'boolean',
    properties: ['width'],
    unit: null,
  },
];

const NUMBER_KEYS = Object.keys(NUMBER_CONTROLS) as PlainControlKey[];

describe('PLAIN_CONTROLS', () => {
  it('defines exactly the 12 spec keys without duplicates', () => {
    expect(PLAIN_CONTROL_KEYS).toHaveLength(12);
    expect(new Set(PLAIN_CONTROL_KEYS).size).toBe(12);
    expect([...PLAIN_CONTROL_KEYS]).toEqual(EXPECTED.map((row) => row.key));
    expect(new Set(PLAIN_CONTROL_KEYS)).toEqual(new Set(Object.keys(PLAIN_CONTROLS)));
  });

  it('matches the spec §6.1 table (group·label·kind·properties·unit)', () => {
    for (const row of EXPECTED) {
      const spec = PLAIN_CONTROLS[row.key];
      expect(spec.group).toBe(row.group);
      expect(spec.label).toBe(row.label);
      expect(spec.kind).toBe(row.kind);
      expect([...spec.properties]).toEqual([...row.properties]);
      expect(spec.unit).toBe(row.unit);
    }
  });

  it('reuses the playground number ranges without duplicating values', () => {
    for (const row of EXPECTED) {
      const spec = PLAIN_CONTROLS[row.key];
      if (row.kind === 'number') {
        expect(spec.range).toEqual(NUMBER_CONTROLS[row.key as keyof typeof NUMBER_CONTROLS]);
        expect(numberRangeOf(row.key)).toBe(
          NUMBER_CONTROLS[row.key as keyof typeof NUMBER_CONTROLS],
        );
      } else {
        expect(spec.range).toBeNull();
        expect(numberRangeOf(row.key)).toBeNull();
      }
    }
  });

  it('reuses the playground default values as fallbacks', () => {
    expect(PLAIN_CONTROL_FALLBACKS['card.widthPx']).toBe(DEFAULT_VALUES.card.widthPx);
    expect(PLAIN_CONTROL_FALLBACKS['card.paddingPx']).toBe(DEFAULT_VALUES.card.paddingPx);
    expect(PLAIN_CONTROL_FALLBACKS['card.radiusPx']).toBe(DEFAULT_VALUES.card.radiusPx);
    expect(PLAIN_CONTROL_FALLBACKS['card.shadow']).toBe(DEFAULT_VALUES.card.shadow);
    expect(PLAIN_CONTROL_FALLBACKS['card.border']).toBe(DEFAULT_VALUES.card.border);
    expect(PLAIN_CONTROL_FALLBACKS['field.gapPx']).toBe(DEFAULT_VALUES.field.gapPx);
    expect(PLAIN_CONTROL_FALLBACKS['field.inputHeightPx']).toBe(DEFAULT_VALUES.field.inputHeightPx);
    expect(PLAIN_CONTROL_FALLBACKS['field.inputRadiusPx']).toBe(DEFAULT_VALUES.field.inputRadiusPx);
    expect(PLAIN_CONTROL_FALLBACKS['action.buttonRadiusPx']).toBe(
      DEFAULT_VALUES.action.buttonRadiusPx,
    );
    expect(PLAIN_CONTROL_FALLBACKS['action.accentHue']).toBe(DEFAULT_VALUES.action.accentHue);
    expect(PLAIN_CONTROL_FALLBACKS['action.linkTopMarginPx']).toBe(
      DEFAULT_VALUES.action.linkTopMarginPx,
    );
    expect(PLAIN_CONTROL_FALLBACKS['action.buttonFullWidth']).toBe(
      DEFAULT_VALUES.action.buttonFullWidth,
    );
    // 그림자 단계 라벨은 공유 카탈로그 SHADOW_LABELS 키 집합과 동일해야 한다.
    expect(Object.keys(SHADOW_BY_LABEL)).toEqual(['없음', '약함', '보통', '강함']);
    expect(SHADOW_BY_LABEL['강함']).toBe('strong');
  });

  it('keeps nine px/hue numeric keys aligned with the playground catalog', () => {
    expect(NUMBER_KEYS).toHaveLength(9);
    for (const key of NUMBER_KEYS) {
      expect(PLAIN_CONTROLS[key].kind).toBe('number');
    }
    expect(NUMBER_KEYS).not.toContain('card.shadow');
    expect(NUMBER_KEYS).not.toContain('card.border');
  });
});
