import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Layer3DViewState, PendingChangeDraftInput } from '@csspicker/shared';
import { DEFAULT_3D_VIEW_STATE } from '../layer-3d/view-state';
import { UUID_A, testStyleContext } from '../testing/edit-item';
import { createOverlayHost, type OverlayHost } from './host';
import { createOverlayStage } from './overlay-stage';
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
});
