import type { FiberKey } from '@csspicker/shared';
import type { DebugSourceLike, FiberLike } from '../fiber/find-fiber';

// 테스트 전용 합성 React Fiber Fixture(AC-11). entrypoints 에서 import 금지.
// React 16.x(`__reactInternalInstance$` + _debugSource), 17~18(`__reactFiber$` + _debugSource),
// 19+(`__reactFiber$` + _debugStack + _debugInfo), node_modules 경유 _debugOwner, Fiber 미탐지.

export type MutableFiber = { -readonly [K in keyof FiberLike]: FiberLike[K] };

export type FiberSpec = {
  readonly source?: DebugSourceLike;
  readonly stack?: string;
  readonly debugInfo?: unknown[];
};

const applySpec = (fiber: MutableFiber, spec: FiberSpec): MutableFiber => {
  if (spec.source !== undefined) {
    fiber._debugSource = spec.source;
  }
  if (spec.stack !== undefined) {
    const error = new Error('react-stack-top-frame');
    error.stack = spec.stack;
    fiber._debugStack = error;
  }
  if (spec.debugInfo !== undefined) {
    fiber._debugInfo = spec.debugInfo;
  }
  return fiber;
};

export const createComponentFiber = (name: string, spec: FiberSpec = {}): MutableFiber => {
  const type = Object.defineProperty(() => null, 'name', { value: name });
  return applySpec({ tag: 0, type, elementType: type }, spec);
};

export const createHostFiber = (element: Element, spec: FiberSpec = {}): MutableFiber =>
  applySpec({ tag: 5, type: element.tagName.toLowerCase(), stateNode: element }, spec);

/**
 * owners: 가까운 owner → 먼 owner 순. host._debugOwner = owners[0], owners[i]._debugOwner = owners[i+1].
 * withDebugOwner=false 면 return 링크만 설정(owner 근사 경로 검증용).
 */
export const linkOwners = (
  host: MutableFiber,
  owners: readonly MutableFiber[],
  withDebugOwner = true,
): void => {
  let child = host;
  for (const owner of owners) {
    child.return = owner;
    owner.child = child;
    if (withDebugOwner) {
      child._debugOwner = owner;
    }
    child = owner;
  }
  if (withDebugOwner) {
    child._debugOwner = null;
  }
  child.return = null;
};

export const attachFiber = (
  element: Element,
  fiber: FiberLike,
  fiberKey: Exclude<FiberKey, 'unknown'>,
): void => {
  Object.defineProperty(element, `${fiberKey}abc123xyz`, {
    value: fiber,
    enumerable: true,
    configurable: true,
  });
};

/** React 19 dev 스택(V8): jsxDEV 라이브러리 프레임 → 사용자 컴포넌트 프레임. */
export const reactDevStack = (userFrames: readonly string[], libraryUrl: string): string =>
  [
    'Error: react-stack-top-frame',
    `    at exports.jsxDEV (${libraryUrl}:250:33)`,
    ...userFrames.map((frame) => `    at ${frame}`),
  ].join('\n');

export const VITE_JSX_RUNTIME_URL =
  'http://localhost:5173/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=1a2b3c';
export const NEXT_JSX_RUNTIME_URL =
  'webpack-internal:///(app-pages-browser)/./node_modules/next/dist/compiled/react/cjs/react-jsx-dev-runtime.development.js';

export type Scenario = {
  readonly root: HTMLElement;
  readonly target: HTMLElement;
};

const mount = (doc: Document, html: string, selector: string): Scenario => {
  const root = doc.createElement('div');
  root.innerHTML = html;
  doc.body.append(root);
  const target = root.querySelector<HTMLElement>(selector);
  if (target === null) {
    throw new Error(`fixture target not found: ${selector}`);
  }
  return { root, target };
};

/** React 16.x: `__reactInternalInstance$` + _debugSource. */
export const createReact16Scenario = (doc: Document): Scenario => {
  const scenario = mount(
    doc,
    '<section class="card"><button class="btn primary">Save</button></section>',
    'button',
  );
  const app = createComponentFiber('App', {
    source: { fileName: '/repo/src/index.js', lineNumber: 8 },
  });
  const card = createComponentFiber('Card', {
    source: { fileName: '/repo/src/App.js', lineNumber: 14, columnNumber: 5 },
  });
  const sectionHost = createHostFiber(scenario.target.parentElement as Element, {
    source: { fileName: '/repo/src/Card.js', lineNumber: 4, columnNumber: 3 },
  });
  const buttonHost = createHostFiber(scenario.target, {
    source: { fileName: '/repo/src/Card.js', lineNumber: 6 }, // columnNumber 미제공(구버전 Babel)
  });
  linkOwners(buttonHost, [card, app]);
  sectionHost._debugOwner = card;
  card.child = sectionHost;
  sectionHost.child = buttonHost;
  attachFiber(scenario.target, buttonHost, '__reactInternalInstance$');
  attachFiber(scenario.target.parentElement as Element, sectionHost, '__reactInternalInstance$');
  return scenario;
};

/** React 17~18: `__reactFiber$` + _debugSource. 클릭 요소(span)에는 키가 없어 상위로 상승한다. */
export const createReact18Scenario = (doc: Document): Scenario => {
  const scenario = mount(
    doc,
    '<nav><a class="link"><span class="label">Docs</span></a></nav>',
    'span',
  );
  const app = createComponentFiber('App', {
    source: { fileName: '/repo/src/main.tsx', lineNumber: 6, columnNumber: 3 },
  });
  const nav = createComponentFiber('NavBar', {
    source: { fileName: '/repo/src/App.tsx', lineNumber: 21, columnNumber: 7 },
  });
  const anchorHost = createHostFiber(scenario.target.parentElement as Element, {
    source: { fileName: '/repo/src/NavBar.tsx', lineNumber: 12, columnNumber: 9 },
  });
  linkOwners(anchorHost, [nav, app]);
  attachFiber(scenario.target.parentElement as Element, anchorHost, '__reactFiber$');
  return scenario;
};

/** React 19+: `__reactFiber$` + _debugStack(Vite). */
export const createReact19StackScenario = (doc: Document): Scenario => {
  const scenario = mount(doc, '<div class="panel"><p class="title">Hello world</p></div>', 'p');
  const app = createComponentFiber('App', {
    stack: reactDevStack(
      ['http://localhost:5173/src/main.tsx?t=1700000000:9:5'],
      VITE_JSX_RUNTIME_URL,
    ),
  });
  const panel = createComponentFiber('Panel', {
    stack: reactDevStack(
      ['App (http://localhost:5173/src/App.tsx?t=1700000000:30:11)'],
      VITE_JSX_RUNTIME_URL,
    ),
  });
  const pHost = createHostFiber(scenario.target, {
    stack: reactDevStack(
      ['Panel (http://localhost:5173/src/components/Panel.tsx?t=1700000000:12:7)'],
      VITE_JSX_RUNTIME_URL,
    ),
  });
  linkOwners(pHost, [panel, app]);
  attachFiber(scenario.target, pHost, '__reactFiber$');
  return scenario;
};

/** React 19 RSC: _debugSource·_debugStack 없이 _debugInfo(ReactComponentInfo.debugStack)만 존재. */
export const createReact19DebugInfoScenario = (doc: Document): Scenario => {
  const scenario = mount(doc, '<article><h2 class="heading">Server</h2></article>', 'h2');
  const host = createHostFiber(scenario.target, {
    debugInfo: [
      {
        name: 'Page',
        env: 'Server',
        debugStack: {
          stack: [
            'Error: react-stack-top-frame',
            `    at jsxDEV (${NEXT_JSX_RUNTIME_URL}:10:5)`,
            '    at Page (webpack-internal:///(rsc)/./src/app/page.tsx:7:9)',
          ].join('\n'),
        },
      },
    ],
  });
  const page = { name: 'Page' } as MutableFiber; // ReactComponentInfo owner(type 없음)
  host._debugOwner = page;
  host.return = null;
  attachFiber(scenario.target, host, '__reactFiber$');
  return scenario;
};

/** React 19 RSC: _debugInfo 에 `about://React/Server/` 서버 프레임만 존재. */
export const createReact19ServerDebugInfoScenario = (doc: Document): Scenario => {
  const scenario = mount(doc, '<article><h2 class="heading">Server</h2></article>', 'h2');
  const host = createHostFiber(scenario.target, {
    debugInfo: [
      {
        name: 'ServerShell',
        env: 'Server',
        debugStack: {
          stack: [
            'Error: react-stack-top-frame',
            '    at ServerShell (about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4:5:3)',
          ].join('\n'),
        },
      },
    ],
  });
  const page = { name: 'Page' } as MutableFiber; // ReactComponentInfo owner(type 없음)
  host._debugOwner = page;
  host.return = null;
  attachFiber(scenario.target, host, '__reactFiber$');
  return scenario;
};

/** node_modules 라이브러리(MUI 유사) 내부 요소 → 사용자 컴포넌트(Toolbar)로 스냅. */
export const createLibraryOwnerScenario = (doc: Document): Scenario => {
  const scenario = mount(
    doc,
    '<div class="toolbar"><button class="MuiButtonBase-root MuiButton-root css-1x2y3z">Send</button></div>',
    'button',
  );
  const app = createComponentFiber('App', {
    source: { fileName: '/repo/src/main.tsx', lineNumber: 5, columnNumber: 3 },
  });
  const toolbar = createComponentFiber('Toolbar', {
    source: { fileName: '/repo/src/App.tsx', lineNumber: 40, columnNumber: 5 },
  });
  const toolbarHost = createHostFiber(scenario.target.parentElement as Element, {
    source: { fileName: '/repo/src/Toolbar.tsx', lineNumber: 10, columnNumber: 5 },
  });
  const button = createComponentFiber('Button', {
    source: { fileName: '/repo/src/Toolbar.tsx', lineNumber: 18, columnNumber: 7 },
  });
  const buttonBase = createComponentFiber('ButtonBase', {
    source: {
      fileName: '/repo/node_modules/@mui/material/Button/Button.js',
      lineNumber: 300,
      columnNumber: 9,
    },
  });
  const buttonHost = createHostFiber(scenario.target, {
    source: {
      fileName: '/repo/node_modules/@mui/material/ButtonBase/ButtonBase.js',
      lineNumber: 120,
      columnNumber: 3,
    },
  });
  linkOwners(buttonHost, [buttonBase, button, toolbar, app]);
  toolbarHost._debugOwner = toolbar;
  toolbar.child = toolbarHost;
  toolbarHost.child = button;
  attachFiber(scenario.target, buttonHost, '__reactFiber$');
  return scenario;
};

/** Fiber 키가 없는 DOM(Non-React, E-01). */
export const createNonReactScenario = (doc: Document): Scenario =>
  mount(doc, '<div class="static"><em class="note">plain</em></div>', 'em');
