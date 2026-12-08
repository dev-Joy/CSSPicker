import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Layer3DViewState, PendingChangeDraftInput } from '@csspicker/shared';
import type { Layer3DCloneBundle } from '../layer-3d/dom-clone-types';
import * as stageSrcdocModule from '../layer-3d/stage-srcdoc';
import { DEFAULT_3D_VIEW_STATE } from '../layer-3d/view-state';
import { UUID_A, testStyleContext } from '../testing/edit-item';
import { createOverlayHost, type OverlayHost } from './host';
import { OVERLAY_CSP_FALLBACK_TEXT, createOverlayStage } from './overlay-stage';
import { create3DNode, create3DSnapshot, test3DReactTarget } from '../testing/layer-3d';

let host: OverlayHost | null = null;

afterEach(() => {
  host?.destroy();
  host = null;
  document.body.innerHTML = '';
});

const viewState = (overrides: Partial<Layer3DViewState> = {}): Layer3DViewState => ({
  ...DEFAULT_3D_VIEW_STATE,
  depthRange: [0, 40],
  ...overrides,
});

const setup = () => {
  host = createOverlayHost(document);
  const onClose = vi.fn();
  const onSelectNode = vi.fn();
  const stage = createOverlayStage({
    doc: document,
    shadow: host.shadow,
    onClose,
    onSelectNode,
  });
  return { stage, onClose, onSelectNode, shadow: host.shadow };
};

const draftOf = (
  changes: PendingChangeDraftInput['changes'],
  rawCss?: string,
): PendingChangeDraftInput => ({
  clientChangeId: UUID_A,
  origin: 'http://localhost:5173',
  pageUrl: 'http://localhost:5173/',
  tabId: 101,
  reactTarget: test3DReactTarget,
  styleContext: testStyleContext,
  changes,
  ...(rawCss === undefined ? {} : { rawCss }),
});

const changeOf = (after: string): PendingChangeDraftInput['changes'][number] => ({
  property: 'color',
  before: null,
  beforeComputed: 'rgb(0, 0, 0)',
  after,
});

const snapshotOfWork = (baseScreenshotDataUrl?: string) =>
  create3DSnapshot({
    nodes: [
      create3DNode({
        nodeId: 'n1',
        componentName: 'Card',
        depth: 0,
        sourceHint: 'src/Card.tsx:1:2',
      }),
      create3DNode({
        nodeId: 'n2',
        componentName: 'Dialog',
        depth: 2,
        isLibrary: true,
        portalGroupId: 'p1',
      }),
    ],
    portalGroupIds: ['p1'],
    ...(baseScreenshotDataUrl === undefined ? {} : { baseScreenshotDataUrl }),
  });

describe('overlay 3D stage', () => {
  it('mounts into the shadow host with a grid fallback backdrop and node boxes', () => {
    const { stage, shadow } = setup();
    stage.mount({ snapshot: snapshotOfWork(), viewState: viewState() });

    expect(stage.isOpen()).toBe(true);
    expect(shadow.querySelector('[data-overlay-stage]')).not.toBeNull();
    expect(shadow.querySelectorAll('[data-overlay-node]')).toHaveLength(2);
    expect(
      shadow.querySelector('[data-overlay-backdrop]')?.getAttribute('data-backdrop-kind'),
    ).toBe('grid');
    expect(
      shadow
        .querySelector('[data-overlay-node][data-node-id="n2"]')
        ?.getAttribute('data-portal-band'),
    ).toBe('p1');
    const dialog = shadow.querySelector('[data-overlay-node][data-node-id="n2"]') as HTMLElement;
    expect(dialog.style.transform).toBe('translateZ(48px)');
  });

  it('uses the base screenshot when available and keeps 3D transforms inside the host only', () => {
    const { stage, shadow } = setup();
    stage.mount({
      snapshot: snapshotOfWork('data:image/png;base64,BBB'),
      viewState: viewState(),
    });

    const backdrop = shadow.querySelector('[data-overlay-backdrop]') as HTMLElement;
    expect(backdrop.getAttribute('data-backdrop-kind')).toBe('screenshot');
    expect(backdrop.style.backgroundImage).toContain('data:image/png');

    const scene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;
    expect(scene.style.transformStyle).toBe('preserve-3d');
    expect(document.documentElement.style.transform).toBe('');
    expect(document.body.style.transform).toBe('');
    expect(document.querySelector('[data-overlay-stage]')).toBeNull();
  });

  it('selects a node from the overlay and reflects the selection ring', () => {
    const { stage, onSelectNode, shadow } = setup();
    stage.mount({ snapshot: snapshotOfWork(), viewState: viewState() });

    (shadow.querySelector('[data-overlay-node][data-node-id="n1"]') as HTMLElement).click();

    expect(onSelectNode).toHaveBeenCalledWith('n1');
    const selected = shadow.querySelector('[data-overlay-node][data-node-id="n1"]') as HTMLElement;
    expect(selected.getAttribute('aria-pressed')).toBe('true');
    expect(selected.style.boxShadow).toContain('#22d3ee');
  });

  it('closes on Escape and on the close button', () => {
    const { stage, onClose } = setup();
    stage.mount({ snapshot: snapshotOfWork(), viewState: viewState() });

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(onClose).toHaveBeenCalledTimes(1);

    const closeButton = host?.shadow.querySelector('[data-overlay-close]');
    expect(closeButton).not.toBeNull();
    (closeButton as HTMLElement).click();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows the synced edit draft badge and updates it (FR-14)', () => {
    const { stage, shadow } = setup();
    stage.mount({ snapshot: snapshotOfWork(), viewState: viewState() });
    expect(shadow.querySelector('[data-overlay-draft]')).toBeNull();

    stage.update({ editDraft: draftOf([changeOf('red')]) });
    expect(shadow.querySelector('[data-overlay-draft]')?.textContent).toBe('편집 초안: 1개 변경');

    stage.update({ editDraft: draftOf([changeOf('red'), changeOf('blue')], 'background: black') });
    expect(shadow.querySelector('[data-overlay-draft]')?.textContent).toBe('편집 초안: 3개 변경');
  });

  it('renders the draft badge on mount when the SidePanel sends it', () => {
    const { stage, shadow } = setup();
    stage.mount({
      snapshot: snapshotOfWork(),
      viewState: viewState(),
      editDraft: draftOf([changeOf('red')]),
    });

    expect(shadow.querySelector('[data-overlay-draft]')?.textContent).toBe('편집 초안: 1개 변경');
  });

  it('updates camera preset and unmounts cleanly', () => {
    const { stage, shadow } = setup();
    stage.mount({ snapshot: snapshotOfWork(), viewState: viewState() });
    stage.update({ viewState: viewState({ cameraPreset: 'top-down-2d', explodeGap: 10 }) });

    const scene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;
    expect(scene.style.transform).toContain('rotateX(0deg)');
    const card = shadow.querySelector('[data-overlay-node][data-node-id="n1"]') as HTMLElement;
    expect(card.style.transform).toBe('translateZ(0px)');

    stage.unmount();
    expect(stage.isOpen()).toBe(false);
    expect(shadow.querySelector('[data-overlay-stage]')).toBeNull();
  });

  it('places overlay backdrop inside overlay-scene at z=0 and applies zoom/pan/extraRotation (T-01)', () => {
    const { stage, shadow } = setup();
    stage.mount({
      snapshot: snapshotOfWork('data:image/png;base64,CCC'),
      viewState: viewState({ cameraPreset: 'isometric-45' }),
      zoom: 1.5,
      pan: { x: 20, y: -12 },
      extraRotation: { rotateX: 10, rotateZ: -6 },
    });

    const scene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;
    const backdrop = scene.firstElementChild as HTMLElement;
    expect(backdrop.hasAttribute('data-overlay-backdrop')).toBe(true);
    expect(backdrop.style.transform).toBe('translateZ(0px)');
    expect(backdrop.style.pointerEvents).toBe('none');
    expect(backdrop.style.width).toBe('1280px');
    expect(backdrop.style.height).toBe('720px');
    expect(scene.style.transform).toBe(
      'rotateX(55deg) rotateZ(-45deg) translate3d(20px, -12px, 0) scale(1.5) rotateX(10deg) rotateZ(-6deg)',
    );

    stage.update({ zoom: 0.8, pan: { x: 0, y: 0 }, extraRotation: undefined });
    const updatedScene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;
    expect(updatedScene.style.transform).toBe(
      'rotateX(55deg) rotateZ(-45deg) translate3d(0px, 0px, 0) scale(0.8)',
    );
  });

  it('renders a single sandbox="" clone iframe with drag LOD and camera shortcuts (T-02)', () => {
    const bundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['color:rgb(255, 255, 255)'],
      planes: [
        {
          nodeId: 'n1',
          width: 120,
          height: 60,
          root: {
            kind: 'element',
            tag: 'div',
            styleIdx: 0,
            children: [{ kind: 'text', text: 'Overlay Card' }],
          },
        },
      ],
      byteLength: 150,
      captureMs: 6,
    };
    const buildSpy = vi.spyOn(stageSrcdocModule, 'buildStageSrcdoc');
    const onFocusNode = vi.fn();
    const onResetView = vi.fn();
    const { stage, shadow } = setup();
    stage.mount({
      snapshot: snapshotOfWork(),
      viewState: viewState({ selectedNodeId: 'n1' }),
      cloneBundle: bundle,
      onFocusNode,
      onResetView,
    });

    const iframe = shadow.querySelector('iframe[data-overlay-clone-stage]') as HTMLIFrameElement;
    expect(iframe).not.toBeNull();
    expect(iframe.getAttribute('sandbox')).toBe('');
    expect(iframe.style.pointerEvents).toBe('none');
    expect(iframe.srcdoc).toContain('Overlay Card');

    const nodeEl = shadow.querySelector('[data-overlay-node][data-node-id="n1"]') as HTMLElement;
    expect(nodeEl.getAttribute('data-hitbox-mode')).toBe('transparent');

    // 드래그 LOD: 드래그 중 iframe 숨김 및 buildStageSrcdoc 재호출 0회.
    const body = shadow.querySelector('[data-overlay-body]') as HTMLElement;
    const callsBeforeDrag = buildSpy.mock.calls.length;
    body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }));
    body.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 20, clientY: 10 }));
    expect(iframe.style.visibility).toBe('hidden');
    expect(buildSpy.mock.calls.length).toBe(callsBeforeDrag);
    expect(nodeEl.getAttribute('data-hitbox-mode')).toBe('box');

    body.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    expect(iframe.style.visibility).toBe('visible');
    expect(buildSpy.mock.calls.length).toBe(callsBeforeDrag + 1);

    // 단축키 F / 0 / 더블클릭 / Front + 입력 필드 포커스 비활성.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    expect(onFocusNode).toHaveBeenCalledWith('n1');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
    expect(onResetView).toHaveBeenCalledTimes(1);

    const input = document.createElement('input');
    document.body.append(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
    expect(onFocusNode).toHaveBeenCalledTimes(1);
    expect(onResetView).toHaveBeenCalledTimes(1);

    (shadow.querySelector('[data-overlay-front]') as HTMLButtonElement).click();
    const frontScene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;
    expect(frontScene.style.transform).toContain('rotateX(0deg) rotateZ(0deg)');

    stage.destroy();
    buildSpy.mockRestore();
  });

  it('falls back to colored boxes and shows banner when target CSP blocks frame-src (E-02)', () => {
    const bundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['color:rgb(255, 255, 255)'],
      planes: [
        {
          nodeId: 'n1',
          width: 120,
          height: 60,
          root: { kind: 'element', tag: 'div', styleIdx: 0 },
        },
      ],
      byteLength: 120,
      captureMs: 5,
    };
    const { stage, shadow } = setup();
    stage.mount({
      snapshot: snapshotOfWork(),
      viewState: viewState(),
      cloneBundle: bundle,
    });
    expect(shadow.querySelector('iframe[data-overlay-clone-stage]')).not.toBeNull();

    const cspEvent = new Event('securitypolicyviolation');
    Object.defineProperty(cspEvent, 'violatedDirective', { value: 'frame-src' });
    document.dispatchEvent(cspEvent);

    expect(shadow.querySelector('iframe[data-overlay-clone-stage]')).toBeNull();
    const banner = shadow.querySelector('[data-overlay-csp-fallback]');
    expect(banner?.textContent).toBe(OVERLAY_CSP_FALLBACK_TEXT);
    const nodeEl = shadow.querySelector('[data-overlay-node][data-node-id="n1"]') as HTMLElement;
    expect(nodeEl.getAttribute('data-hitbox-mode')).toBe('box');

    stage.destroy();
  });

  it('debounces wheel srcdoc refresh until 150ms idle and cancels it on unmount', () => {
    vi.useFakeTimers();
    try {
      const bundle: Layer3DCloneBundle = {
        schemaVersion: 1,
        targetOrigin: 'http://localhost:5173',
        styleTable: ['color:rgb(255, 255, 255)'],
        planes: [
          {
            nodeId: 'n1',
            width: 120,
            height: 60,
            root: { kind: 'element', tag: 'div', styleIdx: 0 },
          },
        ],
        byteLength: 120,
        captureMs: 5,
      };
      const { stage, shadow } = setup();
      stage.mount({ snapshot: snapshotOfWork(), viewState: viewState(), cloneBundle: bundle });

      const iframe = shadow.querySelector('iframe[data-overlay-clone-stage]') as HTMLIFrameElement;
      const srcdocWrites = vi.spyOn(iframe, 'srcdoc', 'set');
      const body = shadow.querySelector('[data-overlay-body]') as HTMLElement;
      const scene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;

      const transformBefore = scene.style.transform;
      body.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      const transformAfterFirst = scene.style.transform;
      expect(transformAfterFirst).not.toBe(transformBefore);
      vi.advanceTimersByTime(100);
      body.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      expect(scene.style.transform).not.toBe(transformAfterFirst);
      vi.advanceTimersByTime(100);
      body.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      vi.advanceTimersByTime(149);
      expect(srcdocWrites).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(srcdocWrites).toHaveBeenCalledTimes(1);

      body.dispatchEvent(new WheelEvent('wheel', { deltaY: -100 }));
      stage.unmount();
      vi.advanceTimersByTime(500);
      expect(srcdocWrites).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('restores default isometric-45 preset and explodeGap when pressing 0 after Front view (FR-06/FR-07)', () => {
    const onViewChange = vi.fn();
    const onResetView = vi.fn();
    const { stage, shadow } = setup();
    stage.mount({
      snapshot: snapshotOfWork(),
      viewState: viewState({ cameraPreset: 'isometric-45', explodeGap: 40 }),
      onViewChange,
      onResetView,
    });

    (shadow.querySelector('[data-overlay-front]') as HTMLButtonElement).click();
    const frontScene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;
    expect(frontScene.style.transform).toContain('rotateX(0deg) rotateZ(0deg)');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));

    const resetScene = shadow.querySelector('[data-overlay-scene]') as HTMLElement;
    expect(resetScene.style.transform).toContain('rotateX(55deg) rotateZ(-45deg)');
    expect(onViewChange).toHaveBeenCalledWith(
      expect.objectContaining({
        cameraPreset: DEFAULT_3D_VIEW_STATE.cameraPreset,
        explodeGap: DEFAULT_3D_VIEW_STATE.explodeGap,
      }),
    );
    expect(onResetView).toHaveBeenCalledTimes(1);

    stage.destroy();
  });
});
