import { describe, expect, it } from 'vitest';
import type { Layer3DCloneBundle } from './dom-clone-types';
import { buildStageCspMeta, buildStageSrcdoc } from './stage-srcdoc';

const sampleBundle = (overrides: Partial<Layer3DCloneBundle> = {}): Layer3DCloneBundle => ({
  schemaVersion: 1,
  targetOrigin: 'http://localhost:5173',
  styleTable: ['', 'background-color:rgb(37, 99, 235);color:rgb(255, 255, 255)'],
  planes: [
    {
      nodeId: 'n1',
      width: 240,
      height: 64,
      root: {
        kind: 'element',
        tag: 'button',
        styleIdx: 1,
        children: [{ kind: 'text', text: 'Save <Changes> & "Apply"' }],
      },
    },
    {
      nodeId: 'n2',
      width: 200,
      height: 100,
      skippedReason: 'transparent-wrapper',
    },
  ],
  byteLength: 256,
  captureMs: 4,
  ...overrides,
});

describe('buildStageCspMeta', () => {
  it('emits strict CSP with a single validated origin and data:, or data: only when invalid', () => {
    expect(buildStageCspMeta('http://localhost:5173')).toBe(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src http://localhost:5173 data:; font-src 'none'">`,
    );
    expect(buildStageCspMeta('http://localhost:*')).toBe(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src 'none'">`,
    );
  });
});

describe('buildStageSrcdoc', () => {
  it('builds a self-contained srcdoc with CSP, styleTable classes, tight rect, contain:paint, and HTML escaping', () => {
    const html = buildStageSrcdoc({
      bundle: sampleBundle(),
      planes: [
        { nodeId: 'n1', x: 16, y: 24, width: 240, height: 64, z: 48, opacity: 1, selected: true },
        { nodeId: 'n2', x: 0, y: 0, width: 200, height: 100, z: 24, opacity: 0.2 },
      ],
      viewport: { width: 1280, height: 720 },
      sceneTransform: 'rotateX(55deg) rotateZ(-45deg) translate3d(0px, 0px, 0) scale(1)',
    });

    expect(html).toContain("img-src http://localhost:5173 data:; font-src 'none'");
    expect(html).toContain('.s1{background-color:rgb(37, 99, 235);color:rgb(255, 255, 255)}');
    expect(html).toContain('perspective:1200px');
    expect(html).toContain('transform-style:preserve-3d');
    expect(html).toContain(
      'left:16px;top:24px;width:240px;height:64px;transform:translateZ(48px);contain:paint;overflow:hidden;box-sizing:border-box;opacity:1;',
    );
    expect(html).toContain('Save &lt;Changes&gt; &amp; &quot;Apply&quot;');
    expect(html).not.toContain('data-plane-id="n2"');
  });

  it('includes optional baseScreenshotDataUrl at z=0 inside scene root and ignores unsafe URLs', () => {
    const withBackdrop = buildStageSrcdoc({
      bundle: sampleBundle(),
      planes: [],
      viewport: { width: 1280, height: 720 },
      sceneTransform: 'rotateX(0deg)',
      baseScreenshotDataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });
    expect(withBackdrop).toContain('data-srcdoc-backdrop=""');
    expect(withBackdrop).toContain('transform:translateZ(0px)');
    expect(withBackdrop).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(withBackdrop).toContain('referrerpolicy="no-referrer"');
    expect(withBackdrop).toContain('crossorigin="anonymous"');

    const withUnsafeBackdrop = buildStageSrcdoc({
      bundle: sampleBundle(),
      planes: [],
      viewport: { width: 1280, height: 720 },
      sceneTransform: 'rotateX(0deg)',
      baseScreenshotDataUrl: 'data:image/svg+xml;base64,PHN2Zz4=',
    });
    expect(withUnsafeBackdrop).not.toContain('data-srcdoc-backdrop');
  });

  it('centers the scene on the stage with the viewport size and a 50% origin (INT-20261209-165953 R-B1)', () => {
    const html = buildStageSrcdoc({
      bundle: sampleBundle(),
      planes: [],
      viewport: { width: 1280, height: 900 },
      sceneTransform: 'rotateX(55deg) scale(0.5)',
    });
    expect(html).toContain('perspective-origin:50% 50%');
    expect(html).toContain(
      'data-srcdoc-scene="" style="position:absolute;left:50%;top:50%;width:1280px;height:900px;margin:-450px 0 0 -640px;transform:rotateX(55deg) scale(0.5);transform-origin:center center;',
    );
    expect(html).not.toContain('inset:0');
  });
});
