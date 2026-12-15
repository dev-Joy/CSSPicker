import { ReactTargetSchema } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createLibraryOwnerScenario,
  createNonReactScenario,
  createReact16Scenario,
  createReact18Scenario,
  createReact19DebugInfoScenario,
  createReact19ServerDebugInfoScenario,
  createReact19StackScenario,
} from '../testing/synthetic-fiber';
import { reactVersionOf, resolveReactTarget } from './resolve-react-target';

afterEach(() => {
  document.body.innerHTML = '';
});

const NO_HOOK = { devtoolsHook: undefined };

describe('resolveReactTarget', () => {
  it('React 16.x: __reactInternalInstance$ + _debugSource (column defaults to 1)', () => {
    const { target } = createReact16Scenario(document);
    const { reactTarget, warnings } = resolveReactTarget(target, NO_HOOK);
    expect(ReactTargetSchema.parse(reactTarget)).toEqual(reactTarget);
    expect(warnings).toEqual([]);
    expect(reactTarget.fiberKey).toBe('__reactInternalInstance$');
    expect(reactTarget.location).toEqual({
      file: '/repo/src/Card.js',
      line: 6,
      column: 1,
      source: 'debugSource',
    });
    expect(reactTarget.componentChain.map((node) => node.name)).toEqual(['Card', 'App']);
    expect(reactTarget.slotSelector).toBe(':scope > button.btn.primary');
    expect(reactTarget.scope).toBe('instance');
    expect(reactTarget.fingerprint).toEqual({
      ownerComponentName: 'Card',
      jsxTagHint: 'button',
      staticClassTokens: ['btn', 'primary'],
      textSnippet: 'Save',
    });
    expect(reactTarget.reactVersion).toBeUndefined();
  });

  it('React 17~18: __reactFiber$ + _debugSource found on an ancestor', () => {
    const { target } = createReact18Scenario(document);
    const { reactTarget } = resolveReactTarget(target, { ...NO_HOOK, scope: 'component' });
    expect(reactTarget.fiberKey).toBe('__reactFiber$');
    expect(reactTarget.location).toEqual({
      file: '/repo/src/NavBar.tsx',
      line: 12,
      column: 9,
      source: 'debugSource',
    });
    expect(reactTarget.scope).toBe('component');
    expect(reactTarget.componentChain[0]).toMatchObject({ name: 'NavBar', isUserCode: true });
  });

  it('React 19+: _debugStack → unresolved location with bundle rawFile (daemon reverse-maps)', () => {
    const { target } = createReact19StackScenario(document);
    const { reactTarget, warnings } = resolveReactTarget(target, NO_HOOK);
    const url = 'http://localhost:5173/src/components/Panel.tsx?t=1700000000';
    expect(warnings).toEqual([]);
    expect(reactTarget.location).toEqual({
      file: url,
      line: 12,
      column: 7,
      source: 'unresolved',
      rawFile: url,
    });
    expect(reactTarget.componentChain.map((node) => node.name)).toEqual(['Panel', 'App']);
    expect(reactTarget.fingerprint?.ownerComponentName).toBe('Panel');
  });

  it('React 19 RSC: falls back to _debugInfo', () => {
    const { target } = createReact19DebugInfoScenario(document);
    const { reactTarget } = resolveReactTarget(target, NO_HOOK);
    expect(reactTarget.location).toMatchObject({
      file: 'webpack-internal:///(rsc)/./src/app/page.tsx',
      line: 7,
      column: 9,
      source: 'debugInfo',
    });
    expect(reactTarget.componentChain).toEqual([
      { name: 'Page', isUserCode: true, location: reactTarget.location },
    ]);
  });

  it('React 19 RSC: server-only _debugInfo falls back to the RSC server user frame (raw url kept)', () => {
    const { target } = createReact19ServerDebugInfoScenario(document);
    const { reactTarget } = resolveReactTarget(target, NO_HOOK);
    const frame = 'about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4';
    expect(reactTarget.location).toEqual({
      file: frame,
      line: 5,
      column: 3,
      source: 'debugInfo',
      rawFile: frame,
    });
    expect(reactTarget.componentChain).toEqual([
      { name: 'Page', isUserCode: true, location: reactTarget.location },
    ]);
  });

  it('snaps through node_modules owners to the first user component (_debugOwner)', () => {
    const { target } = createLibraryOwnerScenario(document);
    const { reactTarget } = resolveReactTarget(target, NO_HOOK);
    expect(reactTarget.location).toEqual({
      file: '/repo/src/Toolbar.tsx',
      line: 18,
      column: 7,
      source: 'debugSource',
    });
    expect(reactTarget.componentChain.map((node) => [node.name, node.isUserCode])).toEqual([
      ['ButtonBase', false],
      ['Button', false],
      ['Toolbar', true],
      ['App', true],
    ]);
    expect(reactTarget.slotSelector).toBe(':scope > button.MuiButtonBase-root.MuiButton-root');
    expect(reactTarget.fingerprint).toMatchObject({
      ownerComponentName: 'Toolbar',
      staticClassTokens: ['MuiButtonBase-root', 'MuiButton-root'],
    });
  });

  it('E-01: non-React DOM → fiberKey unknown, unresolved location, react-fiber-not-found', () => {
    const { target } = createNonReactScenario(document);
    const { reactTarget, warnings } = resolveReactTarget(target, NO_HOOK);
    expect(ReactTargetSchema.safeParse(reactTarget).success).toBe(true);
    expect(reactTarget.fiberKey).toBe('unknown');
    expect(reactTarget.location).toEqual({ file: '', line: 1, column: 1, source: 'unresolved' });
    expect(reactTarget.componentChain).toEqual([]);
    expect(warnings.map((warning) => warning.code)).toEqual(['react-fiber-not-found']);
  });

  it('reads reactVersion only when __REACT_DEVTOOLS_GLOBAL_HOOK__.renderers exists', () => {
    const { target } = createReact18Scenario(document);
    const hook = { renderers: new Map([[1, { version: '18.3.1' }]]) };
    expect(resolveReactTarget(target, { devtoolsHook: hook }).reactTarget.reactVersion).toBe(
      '18.3.1',
    );
    expect(reactVersionOf({})).toBeUndefined();
    expect(reactVersionOf(undefined)).toBeUndefined();
  });

  it('FR-06: prefers direct data-source attribute over React Fiber while keeping componentChain', () => {
    const { target } = createReact18Scenario(document);
    target.setAttribute('data-source', 'src/components/NavBar.tsx:24:9');
    const { reactTarget, warnings } = resolveReactTarget(target, NO_HOOK);
    expect(ReactTargetSchema.safeParse(reactTarget).success).toBe(true);
    expect(warnings).toEqual([]);
    expect(reactTarget.fiberKey).toBe('__reactFiber$');
    expect(reactTarget.location).toEqual({
      file: 'src/components/NavBar.tsx',
      line: 24,
      column: 9,
      source: 'dataSource',
    });
    expect(reactTarget.componentChain[0]).toMatchObject({ name: 'NavBar', isUserCode: true });
  });

  it('FR-06: resolves data-source from nearest ancestor via closest()', () => {
    const { target } = createReact18Scenario(document);
    const parent = target.parentElement as HTMLElement;
    parent.setAttribute('data-source', 'src/components/NavBar.tsx:10:5');
    const { reactTarget, warnings } = resolveReactTarget(target, NO_HOOK);
    expect(warnings).toEqual([]);
    expect(reactTarget.location).toEqual({
      file: 'src/components/NavBar.tsx',
      line: 10,
      column: 5,
      source: 'dataSource',
    });
  });

  it('FR-06: falls back to React Fiber when data-source is malformed or unsafe', () => {
    const unsafeValues = [
      '../../etc/passwd:1:1',
      '/abs/path/App.tsx:1:1',
      'C:\\repo\\App.tsx:1:1',
      'src/App\u0000.tsx:1:1',
      'not-a-location',
      'src/App.tsx:0:1',
      'src/App.tsx:1:0',
    ];
    for (const bad of unsafeValues) {
      document.body.innerHTML = '';
      const { target } = createReact18Scenario(document);
      target.setAttribute('data-source', bad);
      const { reactTarget } = resolveReactTarget(target, NO_HOOK);
      expect(reactTarget.location).toEqual({
        file: '/repo/src/NavBar.tsx',
        line: 12,
        column: 9,
        source: 'debugSource',
      });
    }
  });

  it('FR-07: resolves data-source on non-Fiber DOM while keeping fiberKey unknown and react-fiber-not-found warning', () => {
    const { target } = createNonReactScenario(document);
    target.setAttribute('data-source', 'src/pages/Landing.tsx:15:3');
    const { reactTarget, warnings } = resolveReactTarget(target, NO_HOOK);
    expect(ReactTargetSchema.safeParse(reactTarget).success).toBe(true);
    expect(reactTarget.fiberKey).toBe('unknown');
    expect(reactTarget.componentChain).toEqual([]);
    expect(reactTarget.location).toEqual({
      file: 'src/pages/Landing.tsx',
      line: 15,
      column: 3,
      source: 'dataSource',
    });
    expect(warnings.map((warning) => warning.code)).toEqual(['react-fiber-not-found']);
  });
});
