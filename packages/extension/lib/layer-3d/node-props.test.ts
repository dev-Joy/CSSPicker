import { describe, expect, it } from 'vitest';
import type { NodePropsEntry } from '../messages/types';
import {
  COMPUTED_STYLE_MAX_PROPS,
  NODE_PROPS_MASKED_TEXT,
  PROPS_MAX_ENTRIES,
  PROPS_NAME_MAX,
  PROPS_SERIALIZE_MAX_BYTES,
  PROPS_VALUE_PREVIEW_MAX,
  byteLengthOf,
  diffNodeProps,
  isMaskedPropName,
  previewOf,
  serializeProps,
  serializeStyle,
  styleGroupsOf,
} from './node-props';

const entryOf = (overrides: Partial<NodePropsEntry> = {}): NodePropsEntry => ({
  name: 'label',
  kind: 'string',
  preview: 'Save',
  truncated: false,
  ...overrides,
});

describe('node-props 상한 상수', () => {
  it('확정 상한·마스킹 표기를 그대로 노출한다', () => {
    expect(PROPS_MAX_ENTRIES).toBe(64);
    expect(PROPS_NAME_MAX).toBe(128);
    expect(PROPS_VALUE_PREVIEW_MAX).toBe(512);
    expect(PROPS_SERIALIZE_MAX_BYTES).toBe(64 * 1024);
    expect(COMPUTED_STYLE_MAX_PROPS).toBe(64);
    expect(NODE_PROPS_MASKED_TEXT).toBe('••••');
  });
});

describe('isMaskedPropName', () => {
  it('민감 키 7계열과 value·placeholder 를 마스킹 대상으로 판정한다', () => {
    for (const name of [
      'password',
      'accessToken',
      'clientSecret',
      'authorization',
      'documentCookie',
      'apiKey',
      'value',
      'placeholder',
      'VALUE',
    ]) {
      expect(isMaskedPropName(name)).toBe(true);
    }
    expect(isMaskedPropName('label')).toBe(false);
    expect(isMaskedPropName('data-id')).toBe(false);
  });
});

describe('previewOf', () => {
  it('원시값 kind·preview 를 판정한다', () => {
    expect(previewOf('hello')).toEqual({ kind: 'string', preview: 'hello', truncated: false });
    expect(previewOf(42)).toEqual({ kind: 'number', preview: '42', truncated: false });
    expect(previewOf(true)).toEqual({ kind: 'boolean', preview: 'true', truncated: false });
    expect(previewOf(null)).toEqual({ kind: 'null', preview: 'null', truncated: false });
    expect(previewOf(undefined)).toEqual({
      kind: 'undefined',
      preview: 'undefined',
      truncated: false,
    });
  });

  it('문자열은 512자에서 절단하고 truncated 를 남긴다', () => {
    const preview = previewOf('x'.repeat(PROPS_VALUE_PREVIEW_MAX + 40));
    expect(preview.kind).toBe('string');
    expect(preview.preview).toHaveLength(PROPS_VALUE_PREVIEW_MAX);
    expect(preview.truncated).toBe(true);
  });

  it('함수는 ƒ 이름, 익명은 ƒ 로 축약한다', () => {
    const named = function Save() {
      return null;
    };
    const anonymous = Object.defineProperty(() => null, 'name', { value: '' });
    expect(previewOf(named)).toEqual({ kind: 'function', preview: 'ƒ Save', truncated: false });
    expect(previewOf(anonymous)).toEqual({ kind: 'function', preview: 'ƒ', truncated: false });
  });

  it('심볼·DOM 요소를 타입 요약으로 축약한다', () => {
    expect(previewOf(Symbol('x'))).toEqual({
      kind: 'symbol',
      preview: 'Symbol(x)',
      truncated: false,
    });
    const element = document.createElement('div');
    expect(previewOf(element)).toEqual({ kind: 'element', preview: '<div>', truncated: false });
  });

  it('배열·객체는 1-depth 앞 3개만 요약한다', () => {
    expect(previewOf([1, 2, 3, 4])).toEqual({
      kind: 'array',
      preview: '[4] 1, 2, 3',
      truncated: true,
    });
    expect(previewOf({ a: 1, b: 2, c: 3, d: 4 })).toEqual({
      kind: 'object',
      preview: '{a, b, c}',
      truncated: true,
    });
  });

  it('순환 참조를 [Circular] 로 대체한다', () => {
    const arr: unknown[] = [];
    arr.push(arr);
    expect(previewOf(arr).preview).toBe('[1] [Circular]');

    const self: Record<string, unknown> = {};
    self['self'] = self;
    expect(previewOf(self).preview).toBe('{self: [Circular]}');
  });

  it('getter·Proxy 예외를 [Unserializable] 로 흡수한다(throw 금지)', () => {
    const throwing = {
      get boom(): string {
        throw new Error('getter exploded');
      },
    };
    expect(() => previewOf(throwing)).not.toThrow();

    const proxy = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error('trap exploded');
        },
      },
    );
    expect(previewOf(proxy)).toEqual({
      kind: 'object',
      preview: '[Unserializable]',
      truncated: false,
    });
  });
});

describe('serializeProps', () => {
  it('키를 정렬하고 64건 상한에서 절단한다', () => {
    const props: Record<string, unknown> = {};
    for (let index = 0; index < PROPS_MAX_ENTRIES + 6; index += 1) {
      props[`k${String(index).padStart(2, '0')}`] = index;
    }
    const serialized = serializeProps(props);
    expect(serialized.entries).toHaveLength(PROPS_MAX_ENTRIES);
    expect(serialized.entries[0]?.name).toBe('k00');
    expect(serialized.truncated).toBe(true);
  });

  it('키 이름을 128자로 절단한다', () => {
    const name = 'x'.repeat(PROPS_NAME_MAX + 20);
    const serialized = serializeProps({ [name]: 1 });
    expect(serialized.entries[0]?.name).toHaveLength(PROPS_NAME_MAX);
    expect(serialized.truncated).toBe(true);
  });

  it('마스킹 키는 값을 읽지 않고 •••• 로 고정한다', () => {
    let reads = 0;
    const props = {
      password: 'hunter2',
      apiKey: 'sk-live',
      label: 'Save',
    };
    Object.defineProperty(props, 'password', {
      enumerable: true,
      get() {
        reads += 1;
        return 'hunter2';
      },
    });
    const serialized = serializeProps(props);
    const password = serialized.entries.find((entry) => entry.name === 'password');
    expect(password).toEqual({
      name: 'password',
      kind: 'string',
      preview: NODE_PROPS_MASKED_TEXT,
      truncated: false,
    });
    expect(reads).toBe(0);
    expect(serialized.entries.find((entry) => entry.name === 'apiKey')?.preview).toBe(
      NODE_PROPS_MASKED_TEXT,
    );
    expect(serialized.entries.find((entry) => entry.name === 'label')?.preview).toBe('Save');
  });
});

describe('styleGroupsOf / serializeStyle', () => {
  const style: Readonly<Record<string, string>> = {
    display: 'flex',
    transform: 'none',
    'margin-top': '4px',
    'border-top-width': '1px',
    'background-color': 'rgb(255, 255, 255)',
    'font-size': '14px',
    'border-top-style': 'solid',
    'weird-prop': 'x',
  };

  it('레이아웃·박스·색상·타이포·보더·기타로 분류한다', () => {
    const groups = styleGroupsOf(style);
    expect(groups.map((group) => group.group)).toEqual([
      'layout',
      'box',
      'color',
      'typography',
      'border',
      'other',
    ]);
    const byName = new Map<string, readonly string[]>();
    for (const group of groups) {
      byName.set(
        group.group,
        group.items.map((item) => item.name),
      );
    }
    expect(byName.get('layout')).toEqual(['display', 'transform']);
    expect(byName.get('box')).toEqual(['border-top-width', 'margin-top']);
    expect(byName.get('color')).toEqual(['background-color']);
    expect(byName.get('typography')).toEqual(['font-size']);
    expect(byName.get('border')).toEqual(['border-top-style']);
    expect(byName.get('other')).toEqual(['weird-prop']);
  });

  it('64건 상한을 적용하고 truncated 를 남긴다', () => {
    const many: Record<string, string> = {};
    for (let index = 0; index < COMPUTED_STYLE_MAX_PROPS + 5; index += 1) {
      many[`prop-${String(index).padStart(2, '0')}`] = 'v';
    }
    const serialized = serializeStyle(many);
    expect(Object.keys(serialized.map)).toHaveLength(COMPUTED_STYLE_MAX_PROPS);
    expect(serialized.truncated).toBe(true);
    const grouped = styleGroupsOf(many);
    const total = grouped.reduce((sum, group) => sum + group.items.length, 0);
    expect(total).toBe(COMPUTED_STYLE_MAX_PROPS);
  });
});

describe('byteLengthOf', () => {
  it('UTF-8 바이트 길이를 계산하고 직렬화 불가면 Infinity', () => {
    expect(byteLengthOf('a')).toBe(3);
    expect(byteLengthOf({ a: 1 })).toBe(7);
    expect(byteLengthOf(() => null)).toBe(Number.POSITIVE_INFINITY);
    const circular: Record<string, unknown> = {};
    circular['self'] = circular;
    expect(byteLengthOf(circular)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('diffNodeProps', () => {
  it('preview 가 바뀐 props 만 이전 값으로 담는다', () => {
    const diff = diffNodeProps(
      {
        props: [
          entryOf({ name: 'a', preview: '1' }),
          entryOf({ name: 'b', preview: 'same' }),
          entryOf({ name: 'c', preview: 'gone' }),
        ],
      },
      {
        props: [entryOf({ name: 'a', preview: '2' }), entryOf({ name: 'b', preview: 'same' })],
      },
    );
    expect(diff.props).toEqual({ a: '1', c: 'gone' });
    expect(diff.style).toEqual({});
  });

  it('양쪽 모두 마스킹된 항목은 diff 에서 제외한다', () => {
    const diff = diffNodeProps(
      { props: [entryOf({ name: 'token', preview: NODE_PROPS_MASKED_TEXT })] },
      { props: [entryOf({ name: 'token', preview: NODE_PROPS_MASKED_TEXT })] },
    );
    expect(diff.props).toEqual({});
  });

  it('computed style 변경분만 이전 값으로 담는다', () => {
    const diff = diffNodeProps(
      { computedStyle: { color: 'red', display: 'flex' } },
      { computedStyle: { color: 'blue', display: 'flex' } },
    );
    expect(diff.style).toEqual({ color: 'red' });
  });
});

describe('NFR-03 제어문자·비가시 문자 정제', () => {
  it('문자열 값의 BiDi·C0·Zero-Width 문자를 preview 에서 제거한다', () => {
    expect(previewOf('save\u202Etoken\u0007x\u200Bdone')).toEqual({
      kind: 'string',
      preview: 'savetokenxdone',
      truncated: false,
    });
    expect(serializeProps({ label: 'Sa\u202Eve\u0007' }).entries[0]?.preview).toBe('Save');
  });

  it('prop 이름의 제어문자를 제거한다', () => {
    const serialized = serializeProps({ 'la\u0007bel\u200B': 'Save' });
    expect(serialized.entries).toHaveLength(1);
    expect(serialized.entries[0]?.name).toBe('label');
    expect(serialized.entries[0]?.preview).toBe('Save');
  });

  it('computed style 값의 제어문자를 제거한다', () => {
    const serialized = serializeStyle({
      color: 'rgb(1, 2, 3)\u0007\u202E',
      display: 'flex\u200B',
    });
    expect(serialized.map['color']).toBe('rgb(1, 2, 3)');
    expect(serialized.map['display']).toBe('flex');

    const groups = styleGroupsOf({ color: 'rgb(1, 2, 3)\u202E' });
    const colorGroup = groups.find((group) => group.group === 'color');
    expect(colorGroup?.items).toEqual([{ name: 'color', value: 'rgb(1, 2, 3)' }]);
  });

  it('정제 후에도 확정 상한을 넘지 않는다', () => {
    const noisyValue = '\u202E\u0007a'.repeat(400);
    const preview = previewOf(noisyValue);
    expect(preview.truncated).toBe(true);
    expect(preview.preview.length).toBeLessThanOrEqual(PROPS_VALUE_PREVIEW_MAX);

    const noisyName = 'b\u0007'.repeat(200);
    const serialized = serializeProps({ [noisyName]: 'v' });
    expect(serialized.entries[0]?.name.length).toBeLessThanOrEqual(PROPS_NAME_MAX);
    expect(serialized.truncated).toBe(true);
  });
});
