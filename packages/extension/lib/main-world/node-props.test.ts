import { afterEach, describe, expect, it } from 'vitest';
import { PROPS_SERIALIZE_MAX_BYTES, byteLengthOf } from '../layer-3d/node-props';
import type { NodePropsInclude } from '../messages/types';
import { collectNodeProps } from './node-props';

const STYLE_PROPS = ['color', 'display', 'font-size'] as const;

const createDoc = (values: Readonly<Record<string, string>>): Document =>
  ({
    defaultView: {
      getComputedStyle: () =>
        ({
          getPropertyValue: (name: string) => values[name] ?? '',
        }) as unknown as CSSStyleDeclaration,
    },
  }) as unknown as Document;

const mountElement = (): HTMLElement => {
  const element = document.createElement('div');
  document.body.append(element);
  return element;
};

const sampleProps = {
  label: 'Save',
  count: 3,
  disabled: false,
  onClick: function handleClick() {
    return null;
  },
  password: 'hunter2',
} as const;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('collectNodeProps', () => {
  it('include props — props 만 담고 computedStyle 은 생략한다', () => {
    const element = mountElement();
    const result = collectNodeProps({
      nodeId: 'layer-1',
      snapshotId: 'snap-1',
      include: 'props',
      memoizedProps: sampleProps,
      element,
      doc: createDoc({ color: 'rgb(1, 2, 3)' }),
      visualStyleProps: STYLE_PROPS,
    });
    expect(result.type).toBe('node-props-result');
    expect(result.props?.length).toBeGreaterThan(0);
    expect(result.computedStyle).toBeUndefined();
    expect(result.truncated).toBe(false);
    expect(result.props?.find((entry) => entry.name === 'password')?.preview).toBe('••••');
    expect(result.props?.find((entry) => entry.name === 'label')?.preview).toBe('Save');
  });

  it('include style — computedStyle 만 담고 props 는 생략한다', () => {
    const element = mountElement();
    const result = collectNodeProps({
      nodeId: 'layer-1',
      snapshotId: 'snap-1',
      include: 'style',
      memoizedProps: sampleProps,
      element,
      doc: createDoc({ color: 'rgb(1, 2, 3)', display: 'flex' }),
      visualStyleProps: STYLE_PROPS,
    });
    expect(result.props).toBeUndefined();
    expect(result.computedStyle).toEqual({ color: 'rgb(1, 2, 3)', display: 'flex' });
    expect(result.truncated).toBe(false);
  });

  it('include props+style — 둘 다 담는다', () => {
    const element = mountElement();
    const result = collectNodeProps({
      nodeId: 'layer-1',
      snapshotId: 'snap-1',
      include: 'props+style',
      memoizedProps: sampleProps,
      element,
      doc: createDoc({ display: 'block' }),
      visualStyleProps: STYLE_PROPS,
    });
    expect(result.props?.length).toBeGreaterThan(0);
    expect(result.computedStyle).toEqual({ display: 'block' });
  });

  it('element 가 없거나 연결되지 않았으면 식별 필드만 반환한다', () => {
    const include: NodePropsInclude = 'props+style';
    const missing = collectNodeProps({
      nodeId: 'layer-9',
      snapshotId: 'snap-1',
      include,
      memoizedProps: sampleProps,
      element: null,
      doc: createDoc({}),
      visualStyleProps: STYLE_PROPS,
    });
    expect(missing).toEqual({
      type: 'node-props-result',
      snapshotId: 'snap-1',
      nodeId: 'layer-9',
      truncated: false,
    });

    const detached = document.createElement('div');
    const disconnected = collectNodeProps({
      nodeId: 'layer-9',
      snapshotId: 'snap-1',
      include,
      memoizedProps: sampleProps,
      element: detached,
      doc: createDoc({}),
      visualStyleProps: STYLE_PROPS,
    });
    expect(disconnected.props).toBeUndefined();
    expect(disconnected.computedStyle).toBeUndefined();
    expect(disconnected.truncated).toBe(false);
  });

  it('memoizedProps 가 plain object 가 아니면 props 를 생략한다(throw 금지)', () => {
    const element = mountElement();
    for (const memoizedProps of [null, undefined, ['a'], 'text', element]) {
      const result = collectNodeProps({
        nodeId: 'layer-1',
        snapshotId: 'snap-1',
        include: 'props',
        memoizedProps,
        element,
        doc: createDoc({}),
        visualStyleProps: STYLE_PROPS,
      });
      expect(result.props).toBeUndefined();
      expect(result.truncated).toBe(false);
    }
  });

  it('64KB 초과 시 props 항목을 절반으로 줄여 재계산하고 truncated 를 남긴다', () => {
    const element = mountElement();
    const longText = 'x'.repeat(600);
    const props: Record<string, string> = {};
    const style: Record<string, string> = {};
    const styleNames: string[] = [];
    for (let index = 0; index < 64; index += 1) {
      props[`prop-${String(index).padStart(2, '0')}`] = `${longText}${index}`;
      const styleName = `style-prop-${String(index).padStart(2, '0')}`;
      style[styleName] = longText;
      styleNames.push(styleName);
    }

    const result = collectNodeProps({
      nodeId: 'layer-1',
      snapshotId: 'snap-1',
      include: 'props+style',
      memoizedProps: props,
      element,
      doc: createDoc(style),
      visualStyleProps: styleNames,
    });

    expect(result.truncated).toBe(true);
    expect(byteLengthOf(result)).toBeLessThanOrEqual(PROPS_SERIALIZE_MAX_BYTES);
    expect(result.props?.length).toBeGreaterThan(0);
    expect(result.props?.length).toBeLessThan(64);
  });
});
