import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Layer3DSnapshot, Layer3DViewState } from '@csspicker/shared';
import { DEFAULT_3D_VIEW_STATE } from '../../lib/layer-3d/view-state';
import { create3DNode, create3DSnapshot, test3DReactTarget } from '../../lib/testing/layer-3d';
import { cleanupDom, render } from '../../lib/testing/render';
import { Scene3DStage } from './Scene3DStage';

afterEach(() => {
  cleanupDom();
});

const snapshotOf = (overrides: Partial<Layer3DSnapshot> = {}): Layer3DSnapshot =>
  create3DSnapshot({
    nodes: [
      create3DNode({
        nodeId: 'user-1',
        componentName: 'Card',
        depth: 0,
        rect: { x: 0, y: 0, width: 200, height: 100 },
        sourceHint: 'src/Card.tsx:10:3',
        reactTarget: test3DReactTarget,
      }),
      create3DNode({
        nodeId: 'lib-1',
        componentName: 'MuiPaper',
        depth: 1,
        isLibrary: true,
        rect: { x: 0, y: 0, width: 200, height: 100 },
      }),
      create3DNode({
        nodeId: 'lib-2',
        componentName: 'MuiStack',
        depth: 2,
        isLibrary: true,
        rect: { x: 0, y: 0, width: 200, height: 100 },
      }),
      create3DNode({
        nodeId: 'slot-1',
        componentName: 'Outline',
        depth: 3,
        rect: { x: 10, y: 10, width: 80, height: 40 },
        slotSelector: ':scope > .outline',
      }),
      create3DNode({
        nodeId: 'portal-1',
        componentName: 'Dialog',
        depth: 4,
        isLibrary: true,
        portalGroupId: 'p1',
        isPortalRoot: true,
        rect: { x: 300, y: 50, width: 120, height: 80 },
      }),
      create3DNode({
        nodeId: 'off-1',
        componentName: 'Footer',
        depth: 5,
        isOffscreen: true,
        rect: { x: 2000, y: 2000, width: 10, height: 10 },
      }),
    ],
    wrapperClusters: [
      {
        clusterId: 'c1',
        nodeIds: ['lib-1', 'lib-2'],
        rect: { x: 0, y: 0, width: 200, height: 100 },
        expanded: false,
      },
    ],
    portalGroupIds: ['p1'],
    ...overrides,
  });

const viewState = (overrides: Partial<Layer3DViewState> = {}): Layer3DViewState => ({
  ...DEFAULT_3D_VIEW_STATE,
  depthRange: [0, 40],
  ...overrides,
});

describe('Scene3DStage', () => {
  it('renders depth-translated nodes, collapses wrappers and keeps the portal Z band', () => {
    const { container } = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        onSelectNode={() => undefined}
      />,
    );

    const nodes = container.querySelectorAll('[data-node-id]');
    // lib-2 는 접힌 cluster 로 숨고, off-1 은 showOffscreenNodes=false 로 숨는다.
    expect(nodes).toHaveLength(4);
    expect(container.querySelector('[data-node-id="lib-2"]')).toBeNull();
    expect(
      container.querySelector('[data-node-id="lib-1"] [data-cluster-badge]')?.textContent,
    ).toBe('+2 wrappers');

    const user = container.querySelector('[data-node-id="user-1"]') as HTMLElement;
    expect(user.style.transform).toBe('translateZ(0px)');
    const slot = container.querySelector('[data-node-id="slot-1"]') as HTMLElement;
    expect(slot.style.transform).toBe('translateZ(72px)'); // depth 3 * explodeGap 24
    const portal = container.querySelector('[data-node-id="portal-1"]') as HTMLElement;
    expect(portal.getAttribute('data-portal-band')).toBe('p1');
    expect(portal.style.transform).toBe('translateZ(120px)'); // (maxBaseDepth 3 + 2) * 24
  });

  it('color-codes user/library/slot/portal layers and preserves the base screenshot backdrop', () => {
    const { container } = render(
      <Scene3DStage
        snapshot={snapshotOf({ baseScreenshotDataUrl: 'data:image/png;base64,AAA' })}
        viewState={viewState()}
        onSelectNode={() => undefined}
      />,
    );

    expect(
      container.querySelector('[data-node-id="user-1"]')?.getAttribute('data-layer-kind'),
    ).toBe('user');
    expect(container.querySelector('[data-node-id="lib-1"]')?.getAttribute('data-layer-kind')).toBe(
      'library',
    );
    expect(
      container.querySelector('[data-node-id="slot-1"]')?.getAttribute('data-layer-kind'),
    ).toBe('slot');
    expect(
      container.querySelector('[data-node-id="portal-1"]')?.getAttribute('data-layer-kind'),
    ).toBe('portal');

    const userStyle = (container.querySelector('[data-node-id="user-1"]') as HTMLElement).style;
    expect(userStyle.border).toContain('#2563eb');
    const libraryStyle = (container.querySelector('[data-node-id="lib-1"]') as HTMLElement).style;
    expect(libraryStyle.border).toContain('dashed');

    const backdrop = container.querySelector('[data-scene-backdrop]') as HTMLElement;
    expect(backdrop.getAttribute('data-backdrop-kind')).toBe('screenshot');
    expect(backdrop.style.backgroundImage).toContain('data:image/png');
  });

  it('falls back to the grid pattern without a base screenshot', () => {
    const { container } = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        onSelectNode={() => undefined}
      />,
    );

    const backdrop = container.querySelector('[data-scene-backdrop]') as HTMLElement;
    expect(backdrop.getAttribute('data-backdrop-kind')).toBe('grid');
    expect(backdrop.style.backgroundImage).toContain('repeating-linear-gradient');
  });

  it('dims unrelated layers with Spotlight and rings the selected node', () => {
    const { container } = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState({ selectedNodeId: 'user-1' })}
        spotlight
        onSelectNode={() => undefined}
      />,
    );

    const selected = container.querySelector('[data-node-id="user-1"]') as HTMLElement;
    const dimmed = container.querySelector('[data-node-id="slot-1"]') as HTMLElement;
    expect(selected.getAttribute('aria-pressed')).toBe('true');
    expect(selected.style.opacity).toBe('1');
    expect(selected.style.boxShadow).toContain('#22d3ee');
    expect(dimmed.style.opacity).toBe('0.2');
  });

  it('shows offscreen wireframes with the badge when enabled', () => {
    const { container } = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState({ showOffscreenNodes: true })}
        onSelectNode={() => undefined}
      />,
    );

    const offscreen = container.querySelector('[data-node-id="off-1"]') as HTMLElement;
    expect(offscreen).not.toBeNull();
    expect(offscreen.getAttribute('data-offscreen')).toBe('true');
    expect(offscreen.querySelector('[data-offscreen-badge]')?.textContent).toBe('뷰포트 밖');
  });

  it('selects a node on click', () => {
    const onSelectNode = vi.fn();
    const { container } = render(
      <Scene3DStage snapshot={snapshotOf()} viewState={viewState()} onSelectNode={onSelectNode} />,
    );

    (container.querySelector('[data-node-id="lib-1"]') as HTMLElement).click();
    expect(onSelectNode).toHaveBeenCalledWith('lib-1');
  });

  it('shows the capture failure badge with the grid fallback reason (E-16)', () => {
    const failed = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        baseScreenshotError="quota"
        onSelectNode={() => undefined}
      />,
    );
    const badge = failed.container.querySelector('[data-capture-error="quota"]');
    expect(badge?.textContent).toContain('스크린샷 캡처 실패 — 그리드 배경으로 표시');
    expect(badge?.textContent).toContain('호출 한도 초과');
    failed.unmount();

    const ok = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        onSelectNode={() => undefined}
      />,
    );
    expect(ok.container.querySelector('[data-capture-error]')).toBeNull();
  });

  it('applies camera transforms only inside the stage scene', () => {
    const { container } = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState({ cameraPreset: 'side-explode' })}
        onSelectNode={() => undefined}
      />,
    );

    const scene = container.querySelector('[data-scene-root]') as HTMLElement;
    expect(scene.style.transform).toContain('rotateX(75deg)');
    expect(scene.style.transform).toContain('rotateZ(-15deg)');
    expect(scene.style.transformStyle).toBe('preserve-3d');
    expect(document.documentElement.style.transform).toBe('');
    expect(document.body.style.transform).toBe('');
  });
});
