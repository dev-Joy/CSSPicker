import { describe, expect, it } from 'vitest';
import {
  parseStack,
  pickClientUserFrame,
  pickUserFrame,
  stackTextOf,
  stripServerFrameWrapper,
} from './debug-stack-parser';

describe('parseStack', () => {
  it('parses V8 frames with and without function names', () => {
    const frames = parseStack(
      [
        'Error: react-stack-top-frame',
        '    at exports.jsxDEV (http://localhost:5173/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=abc:250:33)',
        '    at App (http://localhost:5173/src/App.tsx?t=1700000000:12:5)',
        '    at http://localhost:5173/src/main.tsx:4:1',
        '    at async Loader (http://localhost:5173/src/Loader.tsx:2:3)',
        'not a frame',
      ].join('\n'),
    );
    expect(frames).toEqual([
      {
        functionName: 'exports.jsxDEV',
        url: 'http://localhost:5173/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=abc',
        line: 250,
        column: 33,
      },
      {
        functionName: 'App',
        url: 'http://localhost:5173/src/App.tsx?t=1700000000',
        line: 12,
        column: 5,
      },
      { functionName: null, url: 'http://localhost:5173/src/main.tsx', line: 4, column: 1 },
      { functionName: 'Loader', url: 'http://localhost:5173/src/Loader.tsx', line: 2, column: 3 },
    ]);
  });

  it.each([
    ['/@fs/', 'http://localhost:5173/@fs/C:/Users/dev/app/src/App.tsx?t=1:3:9'],
    ['/_next/static/', 'http://localhost:3000/_next/static/chunks/app/page.js:120:17'],
    ['webpack-internal://', 'webpack-internal:///(app-pages-browser)/./src/app/page.tsx:7:9'],
  ])('supports %s URLs', (_label, location) => {
    const [frame] = parseStack(`Error\n    at Page (${location})`);
    const match = /^(.*):(\d+):(\d+)$/.exec(location);
    expect(frame).toEqual({
      functionName: 'Page',
      url: match?.[1],
      line: Number(match?.[2]),
      column: Number(match?.[3]),
    });
  });
});

describe('pickUserFrame', () => {
  it('skips react-dom, jsx-dev-runtime, node_modules, .vite/deps and Next framework chunks', () => {
    const frames = parseStack(
      [
        '    at jsxDEV (http://localhost:5173/node_modules/.vite/deps/react_jsx-dev-runtime.js:1:1)',
        '    at renderWithHooks (http://localhost:5173/node_modules/.vite/deps/react-dom_client.js:2:2)',
        '    at x (http://localhost:3000/_next/static/chunks/framework-abc.js:3:3)',
        '    at y (http://localhost:3000/_next/static/chunks/main-app-abc.js:4:4)',
        '    at z (webpack-internal:///(app-pages-browser)/./node_modules/next/dist/client/a.js:5:5)',
        '    at Card (http://localhost:3000/_next/static/chunks/src_components_Card_tsx._.js:6:6)',
      ].join('\n'),
    );
    expect(pickUserFrame(frames)?.functionName).toBe('Card');
  });

  it('returns null when all frames are library frames', () => {
    expect(
      pickUserFrame(parseStack('    at a (http://localhost/node_modules/react-dom/index.js:1:1)')),
    ).toBeNull();
  });

  it('skips RSC server frames (about://React/Server/) and picks the client Widget frame', () => {
    const frames = parseStack(
      [
        '    at Widget (webpack-internal:///(app-pages-browser)/./app/widget.tsx:29:95)',
        '    at ServerShell (about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4:5:3)',
      ].join('\n'),
    );
    expect(pickUserFrame(frames)).toMatchObject({
      functionName: 'Widget',
      url: 'webpack-internal:///(app-pages-browser)/./app/widget.tsx',
      line: 29,
      column: 95,
    });
  });

  it('falls back to the RSC server user frame (raw url kept) when no client user frame exists', () => {
    expect(
      pickUserFrame(
        parseStack(
          [
            '    at jsxDEV (http://localhost/node_modules/react/jsx-dev-runtime.js:1:1)',
            '    at ServerShell (about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4:5:3)',
          ].join('\n'),
        ),
      ),
    ).toEqual({
      functionName: 'ServerShell',
      url: 'about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4',
      line: 5,
      column: 3,
    });
  });

  it('skips node_modules RSC server frames and returns null when no user frame remains', () => {
    expect(
      pickUserFrame(
        parseStack(
          '    at Layout (about://React/Server/file:///repo/node_modules/next/dist/layout.js:1:1)',
        ),
      ),
    ).toBeNull();
    const frames = parseStack(
      [
        '    at Layout (about://React/Server/file:///repo/node_modules/next/dist/layout.js:1:1)',
        '    at Page (about://React/Server/webpack-internal:///(rsc)/./src/app/page.tsx:7:9)',
      ].join('\n'),
    );
    expect(pickUserFrame(frames)?.functionName).toBe('Page');
  });

  it('pickClientUserFrame never returns RSC server frames', () => {
    expect(
      pickClientUserFrame(
        parseStack(
          '    at ServerShell (about://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx?4:5:3)',
        ),
      ),
    ).toBeNull();
  });

  it('stripServerFrameWrapper removes nested about:// / rsc:// wrappers only', () => {
    expect(
      stripServerFrameWrapper(
        'about://React/Server/rsc://React/Server/webpack-internal:///(rsc)/./a.tsx',
      ),
    ).toBe('webpack-internal:///(rsc)/./a.tsx');
    expect(stripServerFrameWrapper('http://localhost/a.js')).toBe('http://localhost/a.js');
  });

  it('skips defensive rsc:// server frames and picks the client Widget frame', () => {
    const frames = parseStack(
      [
        '    at Widget (webpack-internal:///(app-pages-browser)/./app/widget.tsx:29:95)',
        '    at ServerShell (rsc://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx:16:3)',
      ].join('\n'),
    );
    expect(pickUserFrame(frames)?.functionName).toBe('Widget');
  });

  it('falls back to a defensive rsc:// server user frame when no client user frame exists', () => {
    expect(
      pickUserFrame(
        parseStack(
          '    at ServerShell (rsc://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx:16:3)',
        ),
      ),
    ).toMatchObject({
      functionName: 'ServerShell',
      url: 'rsc://React/Server/webpack-internal:///(rsc)/./app/server-shell.tsx',
      line: 16,
      column: 3,
    });
  });

  it('parses Turbopack chunk URLs (http://127.0.0.1:3003/_next/static/chunks)', () => {
    const url = 'http://127.0.0.1:3003/_next/static/chunks/_204244hhbx-ns._.js';
    const [frame] = parseStack(`    at Widget (${url}:32:384)`);
    expect(frame).toEqual({ functionName: 'Widget', url, line: 32, column: 384 });
    expect(pickUserFrame(parseStack(`Error\n    at Widget (${url}:32:384)`))).toEqual(frame);
  });
});

describe('stackTextOf', () => {
  it('reads Error.stack or a string', () => {
    expect(stackTextOf('abc')).toBe('abc');
    expect(stackTextOf({ stack: 'def' })).toBe('def');
    expect(stackTextOf({})).toBeNull();
    expect(stackTextOf(null)).toBeNull();
  });
});
