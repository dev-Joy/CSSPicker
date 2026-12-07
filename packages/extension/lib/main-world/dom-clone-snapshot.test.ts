import { afterEach, describe, expect, it } from 'vitest';
import {
  REACT_CLONE_MIN_VERSION,
  collectDomCloneBundle,
  isReactVersionSupportedForClone,
  parseReactSemver,
} from './dom-clone-snapshot';

afterEach(() => {
  document.body.innerHTML = '';
});

const styleOf = (overrides: Record<string, string> = {}): CSSStyleDeclaration => {
  const map: Record<string, string> = {
    display: 'block',
    position: 'static',
    'background-color': 'rgba(0, 0, 0, 0)',
    'background-image': 'none',
    'border-top-width': '0px',
    'border-right-width': '0px',
    'border-bottom-width': '0px',
    'border-left-width': '0px',
    'border-top-style': 'none',
    'border-right-style': 'none',
    'border-bottom-style': 'none',
    'border-left-style': 'none',
    'box-shadow': 'none',
    'outline-style': 'none',
    color: 'rgb(0, 0, 0)',
    'font-size': '16px',
    'font-weight': '400',
    opacity: '1',
    ...overrides,
  };
  return {
    getPropertyValue: (prop: string) => map[prop] ?? '',
  } as unknown as CSSStyleDeclaration;
};

describe('React version gating (18.2+)', () => {
  it('parses semver major/minor and gates < 18.2 or legacy __reactInternalInstance$', () => {
    expect(REACT_CLONE_MIN_VERSION).toEqual([18, 2]);
    expect(parseReactSemver('18.2.0')).toEqual([18, 2]);
    expect(parseReactSemver('19.3.1-canary-1')).toEqual([19, 3]);
    expect(parseReactSemver(undefined)).toBeNull();
    expect(parseReactSemver('invalid')).toBeNull();

    expect(isReactVersionSupportedForClone('18.2.0', '__reactFiber$abc')).toBe(true);
    expect(isReactVersionSupportedForClone('19.3.1', '__reactFiber$abc')).toBe(true);
    expect(isReactVersionSupportedForClone(undefined, '__reactFiber$abc')).toBe(true);
    expect(isReactVersionSupportedForClone(undefined)).toBe(true);
    expect(isReactVersionSupportedForClone('18.1.0', '__reactFiber$abc')).toBe(false);
    expect(isReactVersionSupportedForClone('16.8.6', '__reactInternalInstance$abc')).toBe(false);
    expect(isReactVersionSupportedForClone('18.2.0', '__reactInternalInstance$')).toBe(false);
    expect(isReactVersionSupportedForClone(undefined, '__reactInternalInstance$')).toBe(false);
    expect(isReactVersionSupportedForClone(undefined, '__reactInternalInstance$abc')).toBe(false);
    expect(isReactVersionSupportedForClone('invalid', '__reactFiber$abc')).toBe(false);
  });

  it('allows cloning without DevTools hook when __reactFiber$ is present', () => {
    const box = document.createElement('div');
    box.textContent = 'No DevTools Hook';
    document.body.append(box);

    const bundle = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      hasFiber: true,
      fiberKey: '__reactFiber$abc',
      devtoolsHook: undefined,
      getComputedStyle: () => styleOf({ 'background-color': 'rgb(255, 255, 255)' }),
      targets: [{ nodeId: 'layer-1', element: box, rect: { width: 120, height: 40 } }],
    });

    expect(bundle.fallbackReason).toBeUndefined();
    expect(bundle.planes).toHaveLength(1);
    expect(bundle.planes[0]?.root).toBeDefined();
  });

  it('returns fallbackReason for non-react and React 16.8~18.1', () => {
    const nonReact = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      targets: [],
      hasFiber: false,
      reactVersion: '19.0.0',
    });
    expect(nonReact.fallbackReason).toBe('non-react');
    expect(nonReact.planes).toEqual([]);

    const oldReact = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      targets: [],
      hasFiber: true,
      fiberKey: '__reactFiber$',
      reactVersion: '18.1.0',
    });
    expect(oldReact.fallbackReason).toBe('react-version-below-18.2');

    const react16 = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      targets: [],
      hasFiber: true,
      fiberKey: '__reactInternalInstance$',
      devtoolsHook: { renderers: new Map([[1, { version: '16.14.0' }]]) },
    });
    expect(react16.fallbackReason).toBe('react-version-below-18.2');
  });
});

describe('collectDomCloneBundle', () => {
  it('clones only own box and never duplicates descendant layer elements (D-12)', () => {
    const parent = document.createElement('div');
    parent.append(document.createTextNode('Parent Title'));
    const inlineBadge = document.createElement('span');
    inlineBadge.textContent = 'NEW';
    parent.append(inlineBadge);

    const childLayer = document.createElement('section');
    childLayer.textContent = 'Child Layer Content';
    parent.append(childLayer);
    document.body.append(parent);

    const styles = new Map<Element, CSSStyleDeclaration>([
      [parent, styleOf({ 'background-color': 'rgb(255, 255, 255)' })],
      [
        inlineBadge,
        styleOf({ 'background-color': 'rgb(37, 99, 235)', color: 'rgb(255, 255, 255)' }),
      ],
      [childLayer, styleOf({ 'background-color': 'rgb(241, 245, 249)' })],
    ]);

    const bundle = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      hasFiber: true,
      reactVersion: '19.3.1',
      getComputedStyle: (el) => styles.get(el) ?? styleOf(),
      targets: [
        { nodeId: 'layer-1', element: parent, rect: { width: 300, height: 200 } },
        { nodeId: 'layer-2', element: childLayer, rect: { width: 260, height: 100 } },
      ],
    });

    expect(bundle.fallbackReason).toBeUndefined();
    expect(bundle.planes).toHaveLength(2);

    const parentRoot = bundle.planes[0]?.root;
    expect(parentRoot?.kind).toBe('element');
    if (parentRoot?.kind === 'element') {
      const serialized = JSON.stringify(parentRoot);
      expect(serialized).toContain('Parent Title');
      expect(serialized).toContain('NEW');
      expect(serialized).not.toContain('Child Layer Content');
      expect(serialized).not.toContain('"tag":"section"');
    }

    const childRoot = bundle.planes[1]?.root;
    expect(childRoot?.kind).toBe('element');
    if (childRoot?.kind === 'element') {
      expect(JSON.stringify(childRoot)).toContain('Child Layer Content');
    }
  });

  it('diffs default styles and deduplicates identical style strings in styleTable', () => {
    const a = document.createElement('div');
    a.textContent = 'A';
    const b = document.createElement('div');
    b.textContent = 'B';
    document.body.append(a, b);

    const sharedStyle = styleOf({
      display: 'flex',
      'background-color': 'rgb(15, 23, 42)',
      color: 'rgb(255, 255, 255)',
      'border-top-width': '0px',
    });

    const bundle = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      hasFiber: true,
      reactVersion: '18.2.0',
      getComputedStyle: () => sharedStyle,
      targets: [
        { nodeId: 'a', element: a, rect: { width: 100, height: 40 } },
        { nodeId: 'b', element: b, rect: { width: 100, height: 40 } },
      ],
    });

    const rootA = bundle.planes[0]?.root;
    const rootB = bundle.planes[1]?.root;
    expect(rootA?.kind === 'element' && rootB?.kind === 'element').toBe(true);
    if (rootA?.kind === 'element' && rootB?.kind === 'element') {
      expect(rootA.styleIdx).toBe(rootB.styleIdx);
      const css = bundle.styleTable[rootA.styleIdx] ?? '';
      expect(css).toContain('display:flex');
      expect(css).toContain('background-color:rgb(15, 23, 42)');
      expect(css).not.toContain('border-top-width:0px');
      expect(css).not.toContain('opacity:1');
    }
    // styleTable[0] = '' + 1 shared style entry
    expect(bundle.styleTable).toHaveLength(2);
  });

  it('skips transparent wrappers and offscreen/collapsed planes', () => {
    const wrapper = document.createElement('div');
    const childLayer = document.createElement('div');
    childLayer.textContent = 'Visible';
    wrapper.append(childLayer);
    const offscreen = document.createElement('div');
    offscreen.textContent = 'Offscreen';
    document.body.append(wrapper, offscreen);

    const bundle = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      hasFiber: true,
      reactVersion: '18.3.0',
      getComputedStyle: (el) =>
        el === childLayer ? styleOf({ 'background-color': 'rgb(255, 255, 255)' }) : styleOf(),
      targets: [
        { nodeId: 'wrap', element: wrapper, rect: { width: 200, height: 100 } },
        { nodeId: 'child', element: childLayer, rect: { width: 180, height: 80 } },
        { nodeId: 'off', element: offscreen, rect: { width: 100, height: 50 }, isOffscreen: true },
      ],
    });

    expect(bundle.planes[0]?.skippedReason).toBe('transparent-wrapper');
    expect(bundle.planes[0]?.root).toBeUndefined();
    expect(bundle.planes[1]?.skippedReason).toBeUndefined();
    expect(bundle.planes[1]?.root).toBeDefined();
    expect(bundle.planes[2]?.skippedReason).toBe('offscreen');
    expect(bundle.planes[2]?.root).toBeUndefined();
  });

  it('masks sensitive form fields and omits data-* attributes', () => {
    const container = document.createElement('div');
    container.setAttribute('data-secret-token', 'tok_123');

    const input = document.createElement('input');
    input.type = 'password';
    input.setAttribute('value', 'super-secret');
    input.setAttribute('placeholder', 'Enter password');
    input.setAttribute('data-field', 'pw');

    const textarea = document.createElement('textarea');
    textarea.textContent = 'private note';
    textarea.setAttribute('placeholder', 'Write note');

    const select = document.createElement('select');
    const opt = document.createElement('option');
    opt.textContent = 'VIP Account';
    select.append(opt);

    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    editable.textContent = 'confidential draft';

    container.append(input, textarea, select, editable);
    document.body.append(container);

    const bundle = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      hasFiber: true,
      reactVersion: '19.0.0',
      getComputedStyle: () => styleOf({ 'background-color': 'rgb(255, 255, 255)' }),
      targets: [{ nodeId: 'form-1', element: container, rect: { width: 320, height: 240 } }],
    });

    const json = JSON.stringify(bundle.planes[0]?.root);
    expect(json).not.toContain('tok_123');
    expect(json).not.toContain('data-secret-token');
    expect(json).not.toContain('data-field');
    expect(json).not.toContain('super-secret');
    expect(json).not.toContain('Enter password');
    expect(json).not.toContain('private note');
    expect(json).not.toContain('Write note');
    expect(json).not.toContain('VIP Account');
    expect(json).not.toContain('confidential draft');
    expect(json).toContain('••••');
  });

  it('demotes remaining planes to budget-exceeded when time or byte budget is exceeded', () => {
    const el1 = document.createElement('div');
    el1.textContent = 'A'.repeat(200);
    const el2 = document.createElement('div');
    el2.textContent = 'B'.repeat(200);
    document.body.append(el1, el2);

    // Byte budget cut
    const byteCut = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      hasFiber: true,
      reactVersion: '19.0.0',
      maxBytes: 600,
      getComputedStyle: () => styleOf({ 'background-color': 'rgb(255, 255, 255)' }),
      targets: [
        { nodeId: 'n1', element: el1, rect: { width: 100, height: 50 } },
        { nodeId: 'n2', element: el2, rect: { width: 100, height: 50 } },
      ],
    });
    expect(byteCut.planes[1]?.skippedReason).toBe('budget-exceeded');

    // Time budget cut
    let tick = 0;
    const timeCut = collectDomCloneBundle({
      targetOrigin: 'http://localhost:5173',
      hasFiber: true,
      reactVersion: '19.0.0',
      maxTimeMs: 100,
      now: () => {
        const current = tick;
        tick += 120;
        return current;
      },
      getComputedStyle: () => styleOf({ 'background-color': 'rgb(255, 255, 255)' }),
      targets: [
        { nodeId: 'n1', element: el1, rect: { width: 100, height: 50 } },
        { nodeId: 'n2', element: el2, rect: { width: 100, height: 50 } },
      ],
    });
    expect(timeCut.planes[0]?.skippedReason).toBe('budget-exceeded');
    expect(timeCut.planes[1]?.skippedReason).toBe('budget-exceeded');
  });
});
