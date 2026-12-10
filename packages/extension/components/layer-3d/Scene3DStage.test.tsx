import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Layer3DSnapshot, Layer3DViewState } from '@csspicker/shared';
import type { Layer3DCloneBundle } from '../../lib/layer-3d/dom-clone-types';
import type { ScreenshotCropDeps } from '../../lib/layer-3d/screenshot-crop';
import * as stageSrcdocModule from '../../lib/layer-3d/stage-srcdoc';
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
    expect(slot.style.transform).toBe('translateZ(120px)'); // depth 3 * explodeGap 40
    const portal = container.querySelector('[data-node-id="portal-1"]') as HTMLElement;
    expect(portal.getAttribute('data-portal-band')).toBe('p1');
    expect(portal.style.transform).toBe('translateZ(200px)'); // (maxBaseDepth 3 + 2) * 40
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
    // kind 구분은 판 전체 테두리가 아니라 좌측 accent bar(data-layer-kind-accent)로 표시한다.
    expect(userStyle.background).toBe('#ffffff');
    expect(
      container.querySelector('[data-node-id="user-1"]')?.getAttribute('data-layer-kind-accent'),
    ).toBe('3px solid #2563eb');
    expect(
      container.querySelector('[data-node-id="lib-1"]')?.getAttribute('data-layer-kind-accent'),
    ).toBe('3px dashed #7c3aed');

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

  it('renders the light stage background and white plates with the fixed shadow (FR-01·FR-02)', () => {
    const { container } = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        onSelectNode={() => undefined}
      />,
    );

    const stage = container.querySelector('[data-layer3d-stage]') as HTMLElement;
    expect(stage.style.background).toBe('#f8fafc');
    const plate = container.querySelector('[data-node-id="user-1"]') as HTMLElement;
    expect(plate.style.background).toBe('#ffffff');
    expect(plate.style.boxShadow).toBe('0 8px 24px rgba(15, 23, 42, 0.10)');
  });

  it('omits the name labels and billboard labels when showLabels is false (FR-04)', () => {
    const shown = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        onSelectNode={() => undefined}
      />,
    );
    expect(shown.container.querySelectorAll('[data-node-name]')).toHaveLength(4);
    expect(shown.container.querySelectorAll('[data-billboard-label]')).toHaveLength(4);
    shown.unmount();

    const hidden = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        showLabels={false}
        onSelectNode={() => undefined}
      />,
    );
    expect(hidden.container.querySelectorAll('[data-node-name]')).toHaveLength(0);
    expect(hidden.container.querySelectorAll('[data-billboard-label]')).toHaveLength(0);
    // 판·배지는 유지된다.
    expect(hidden.container.querySelectorAll('[data-node-id]')).toHaveLength(4);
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
    expect(dimmed.style.opacity).toBe('0.55');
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
    expect(badge?.textContent).toContain('텍스처 없음 — 외곽선으로 표시');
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

  it('labels the texture notice with clone fallback and capture detail (INT-20261209-165953 FR-03·FR-06)', () => {
    const fallbackBundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: [],
      planes: [],
      byteLength: 10,
      captureMs: 1,
      fallbackReason: 'non-react',
    };
    const detail = "Either the '<all_urls>' or 'activeTab' permission is required.";
    const failed = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        cloneBundle={fallbackBundle}
        baseScreenshotError="permission-expired"
        baseScreenshotErrorDetail={detail}
        onSelectNode={() => undefined}
      />,
    );
    const badge = failed.container.querySelector<HTMLElement>(
      '[data-capture-error="permission-expired"]',
    );
    expect(badge).not.toBeNull();
    expect(badge?.getAttribute('data-clone-fallback')).toBe('non-react');
    expect(badge?.getAttribute('data-capture-error-detail')).toBe(detail);
    expect(badge?.title).toBe(detail);
    expect(badge?.style.bottom).toBe('22px');
    expect(badge?.textContent).toBe(
      '텍스처 없음 — 외곽선으로 표시 (React 페이지가 아님 · 캡처 권한 만료) · 원본 탭에서 확장 아이콘을 눌러 권한을 다시 부여하세요',
    );
    failed.unmount();

    // 모든 표시 노드가 복제 평면이면(outline 0개) 배지를 표시하지 않는다.
    const snapshot = snapshotOf();
    const fullBundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['color:red'],
      planes: snapshot.nodes.map((node) => ({
        nodeId: node.nodeId,
        width: node.rect.width,
        height: node.rect.height,
        root: { kind: 'element', tag: 'div', styleIdx: 0, children: [] },
      })),
      byteLength: 10,
      captureMs: 1,
    };
    const cloned = render(
      <Scene3DStage
        snapshot={snapshot}
        viewState={viewState()}
        cloneBundle={fullBundle}
        baseScreenshotError="quota"
        onSelectNode={() => undefined}
      />,
    );
    expect(cloned.container.querySelector('[data-capture-error]')).toBeNull();
    expect(cloned.container.querySelector('[role="status"]')).toBeNull();
  });

  it('shows the budget-exceeded badge when a usable bundle leaves an outlined plane over budget (FR-06)', () => {
    const snapshot = snapshotOf();
    const bundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['color:red'],
      planes: snapshot.nodes.map((node) =>
        node.nodeId === 'user-1'
          ? {
              nodeId: node.nodeId,
              width: node.rect.width,
              height: node.rect.height,
              skippedReason: 'budget-exceeded' as const,
            }
          : {
              nodeId: node.nodeId,
              width: node.rect.width,
              height: node.rect.height,
              root: { kind: 'element', tag: 'div', styleIdx: 0, children: [] },
            },
      ),
      byteLength: 10,
      captureMs: 1,
    };
    const { container } = render(
      <Scene3DStage
        snapshot={snapshot}
        viewState={viewState()}
        cloneBundle={bundle}
        onSelectNode={() => undefined}
      />,
    );
    const badge = container.querySelector<HTMLElement>('[role="status"]');
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain('복제 예산 초과');
    expect(badge?.textContent?.startsWith('일부 레이어 텍스처 없음')).toBe(true);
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

  it('places the backdrop as the first child of scene-root at z=0 so it rotates with layers (T-01)', () => {
    const snap = snapshotOf({
      baseScreenshotDataUrl: 'data:image/png;base64,AAA',
      viewport: { width: 1280, height: 720, devicePixelRatio: 1 },
    });
    const { container } = render(
      <Scene3DStage
        snapshot={snap}
        viewState={viewState({ cameraPreset: 'isometric-45' })}
        zoom={1.2}
        pan={{ x: 15, y: -10 }}
        extraRotation={{ rotateX: 8, rotateZ: -12 }}
        onSelectNode={() => undefined}
      />,
    );

    const scene = container.querySelector('[data-scene-root]') as HTMLElement;
    const backdrop = scene.firstElementChild as HTMLElement;
    expect(backdrop.hasAttribute('data-scene-backdrop')).toBe(true);
    expect(backdrop.style.transform).toBe('translateZ(0px)');
    expect(backdrop.style.pointerEvents).toBe('none');
    expect(backdrop.style.width).toBe('1280px');
    expect(backdrop.style.height).toBe('720px');
    expect(scene.style.transform).toContain('rotateX(8deg) rotateZ(-12deg)');
  });

  it('renders a single sandbox="" clone iframe with transparent hitboxes, drag LOD, and dblclick focus (T-02)', () => {
    const bundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['background-color:rgb(255, 255, 255)'],
      planes: [
        {
          nodeId: 'user-1',
          width: 200,
          height: 100,
          root: {
            kind: 'element',
            tag: 'div',
            styleIdx: 0,
            children: [{ kind: 'text', text: 'Card Title' }],
          },
        },
      ],
      byteLength: 180,
      captureMs: 8,
    };
    const buildSpy = vi.spyOn(stageSrcdocModule, 'assembleStageSrcdoc');
    const onFocusNode = vi.fn();

    const mounted = render(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        cloneBundle={bundle}
        isDragging={false}
        onSelectNode={() => undefined}
        onFocusNode={onFocusNode}
      />,
    );

    const iframes = mounted.container.querySelectorAll('iframe[data-clone-stage]');
    expect(iframes).toHaveLength(1);
    const iframe = iframes[0] as HTMLIFrameElement;
    expect(iframe.getAttribute('sandbox')).toBe('');
    expect(iframe.style.pointerEvents).toBe('none');
    expect(iframe.style.visibility).toBe('visible');
    expect(iframe.getAttribute('srcdoc')).toContain('Card Title');

    const userBtn = mounted.container.querySelector('[data-node-id="user-1"]') as HTMLElement;
    expect(userBtn.getAttribute('data-hitbox-mode')).toBe('transparent');
    expect(userBtn.style.background).toBe('transparent');

    userBtn.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(onFocusNode).toHaveBeenCalledWith('user-1');

    const callsBeforeDrag = buildSpy.mock.calls.length;
    mounted.rerender(
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState()}
        cloneBundle={bundle}
        isDragging
        extraRotation={{ rotateX: 12, rotateZ: -6 }}
        onSelectNode={() => undefined}
        onFocusNode={onFocusNode}
      />,
    );

    // 드래그 LOD 중에는 iframe 숨김 + srcdoc 재계산 0회 + 경량 박스 복원.
    expect(buildSpy.mock.calls.length).toBe(callsBeforeDrag);
    expect(
      (mounted.container.querySelector('iframe[data-clone-stage]') as HTMLElement).style.visibility,
    ).toBe('hidden');
    const draggingBtn = mounted.container.querySelector('[data-node-id="user-1"]') as HTMLElement;
    expect(draggingBtn.getAttribute('data-hitbox-mode')).toBe('box');
    expect(draggingBtn.style.background).not.toBe('transparent');

    buildSpy.mockRestore();
  });

  it('holds clone srcdoc changes until the first iframe load, then applies the latest once (INT-20261209-165953)', () => {
    const bundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['color:red'],
      planes: [
        {
          nodeId: 'user-1',
          width: 200,
          height: 100,
          root: { kind: 'element', tag: 'div', styleIdx: 0, children: [] },
        },
      ],
      byteLength: 10,
      captureMs: 1,
    };
    const stageOf = (selectedNodeId: string | null, cloneBundle: Layer3DCloneBundle | null) => (
      <Scene3DStage
        snapshot={snapshotOf()}
        viewState={viewState({ selectedNodeId })}
        cloneBundle={cloneBundle}
        onSelectNode={() => undefined}
      />
    );
    const frameOf = (container: HTMLElement) =>
      container.querySelector<HTMLIFrameElement>('iframe[data-clone-stage]');

    const mounted = render(stageOf(null, bundle));
    const initial = frameOf(mounted.container)?.getAttribute('srcdoc');
    expect(initial).toBeTruthy();

    // 첫 load 전 변경은 보류된다.
    mounted.rerender(stageOf('user-1', bundle));
    expect(frameOf(mounted.container)?.getAttribute('srcdoc')).toBe(initial);
    mounted.rerender(stageOf('slot-1', bundle));
    expect(frameOf(mounted.container)?.getAttribute('srcdoc')).toBe(initial);

    // load 후 최신 값이 적용되고, 이후 변경은 즉시 반영된다.
    act(() => {
      frameOf(mounted.container)?.dispatchEvent(new Event('load'));
    });
    const latest = frameOf(mounted.container)?.getAttribute('srcdoc');
    expect(latest).not.toBe(initial);
    mounted.rerender(stageOf('user-1', bundle));
    const afterLoad = frameOf(mounted.container)?.getAttribute('srcdoc');
    expect(afterLoad).not.toBe(latest);

    // iframe 언마운트·재마운트 시 게이트가 초기화되어 다시 보류된다.
    mounted.rerender(stageOf('user-1', null));
    expect(frameOf(mounted.container)).toBeNull();
    mounted.rerender(stageOf('user-1', bundle));
    const remounted = frameOf(mounted.container)?.getAttribute('srcdoc');
    expect(remounted).toBe(afterLoad);
    mounted.rerender(stageOf(null, bundle));
    expect(frameOf(mounted.container)?.getAttribute('srcdoc')).toBe(remounted);
  });

  describe('texture planes (INT-20261209-165953)', () => {
    const planeRoot = { kind: 'element', tag: 'div', styleIdx: 0, children: [] } as const;
    const partialBundle: Layer3DCloneBundle = {
      schemaVersion: 1,
      targetOrigin: 'http://localhost:5173',
      styleTable: ['color:red'],
      planes: [
        { nodeId: 'user-1', width: 200, height: 100, root: planeRoot },
        { nodeId: 'slot-1', width: 80, height: 40, root: planeRoot },
        { nodeId: 'lib-1', width: 200, height: 100, skippedReason: 'transparent-wrapper' },
      ],
      byteLength: 10,
      captureMs: 1,
    };

    it('stacks clone planes by depth and keeps root-less nodes as outline boxes (AC-03·E-03)', () => {
      const { container } = render(
        <Scene3DStage
          snapshot={snapshotOf()}
          viewState={viewState()}
          cloneBundle={partialBundle}
          onSelectNode={() => undefined}
        />,
      );

      const user = container.querySelector('[data-node-id="user-1"]') as HTMLElement;
      const slot = container.querySelector('[data-node-id="slot-1"]') as HTMLElement;
      expect(user.getAttribute('data-texture-source')).toBe('clone');
      expect(slot.getAttribute('data-texture-source')).toBe('clone');
      expect(user.getAttribute('data-hitbox-mode')).toBe('transparent');
      expect(user.style.transform).not.toBe(slot.style.transform);

      const lib = container.querySelector('[data-node-id="lib-1"]') as HTMLElement;
      expect(lib.getAttribute('data-texture-source')).toBe('outline');
      expect(lib.getAttribute('data-hitbox-mode')).toBe('box');
      expect(lib.style.background).not.toBe('transparent');

      const backdrop = container.querySelector('[data-scene-backdrop]') as HTMLElement;
      expect(backdrop.getAttribute('data-backdrop-kind')).toBe('clone');
      expect(backdrop.style.backgroundImage).toBe('none');
    });

    it('centers the scene root on the stage with the viewport size (R-B1)', () => {
      const { container } = render(
        <Scene3DStage
          snapshot={snapshotOf()}
          viewState={viewState()}
          onSelectNode={() => undefined}
        />,
      );
      const stage = container.querySelector('[data-layer3d-stage]') as HTMLElement;
      expect(stage.style.height).toBe('100%');
      expect(stage.style.minHeight).toBe('240px');
      expect(stage.style.perspectiveOrigin).toBe('50% 50%');
      const scene = container.querySelector('[data-scene-root]') as HTMLElement;
      expect(scene.style.left).toBe('50%');
      expect(scene.style.top).toBe('50%');
      expect(scene.style.width).toBe('1280px');
      expect(scene.style.height).toBe('720px');
      expect(scene.style.marginLeft).toBe('-640px');
      expect(scene.style.marginTop).toBe('-360px');
    });

    it('renders screenshot crop textures sized to the node rect and revokes them on unmount (FR-05·R-04)', async () => {
      let counter = 0;
      const deps = {
        loadImage: vi.fn(async () => ({ width: 1280, height: 720 })),
        cropToBlob: vi.fn(async () => new Blob(['x'])),
        createObjectURL: vi.fn(() => {
          counter += 1;
          return `blob:crop-${counter}`;
        }),
        revokeObjectURL: vi.fn(),
      } satisfies ScreenshotCropDeps;

      const mounted = render(
        <Scene3DStage
          snapshot={snapshotOf({ baseScreenshotDataUrl: 'data:image/png;base64,AAA' })}
          viewState={viewState()}
          baseScreenshotError="quota"
          cropDeps={deps}
          onSelectNode={() => undefined}
        />,
      );
      await act(async () => {
        for (let index = 0; index < 10; index += 1) {
          await Promise.resolve();
        }
      });

      const user = mounted.container.querySelector('[data-node-id="user-1"]') as HTMLElement;
      expect(user.getAttribute('data-texture-source')).toBe('screenshot');
      const texture = user.querySelector<HTMLElement>('[data-plane-texture="screenshot"]');
      expect(texture).not.toBeNull();
      expect(texture?.style.width).toBe('200px');
      expect(texture?.style.height).toBe('100px');
      // 1px 테두리 button 의 padding box 기준이므로 테두리 두께만큼 음수 보정한다.
      expect(texture?.style.left).toBe('-1px');
      expect(texture?.style.top).toBe('-1px');
      expect(texture?.style.backgroundImage).toContain('blob:crop-');
      // 모든 표시 노드가 텍스처를 얻으면 원인 배지는 표시하지 않는다(FR-06).
      expect(mounted.container.querySelector('[data-capture-error]')).toBeNull();

      const created = deps.createObjectURL.mock.calls.length;
      expect(created).toBeGreaterThan(0);
      mounted.unmount();
      expect(deps.revokeObjectURL).toHaveBeenCalledTimes(created);
    });

    it('holds the notice while cropping and labels partial outline after crop (FR-03·FR-06)', async () => {
      let resolveImage: (value: { width: number; height: number }) => void = () => undefined;
      let calls = 0;
      const deps = {
        loadImage: vi.fn(
          () =>
            new Promise<{ width: number; height: number }>((resolve) => {
              resolveImage = resolve;
            }),
        ),
        // 첫 노드(user-1)만 크롭 실패 → outline 으로 남는다.
        cropToBlob: vi.fn(async () => {
          calls += 1;
          return calls === 1 ? null : new Blob(['x']);
        }),
        createObjectURL: vi.fn(() => `blob:crop-${calls}`),
        revokeObjectURL: vi.fn(),
      } satisfies ScreenshotCropDeps;

      const mounted = render(
        <Scene3DStage
          snapshot={snapshotOf({ baseScreenshotDataUrl: 'data:image/png;base64,AAA' })}
          viewState={viewState()}
          baseScreenshotError="quota"
          cropDeps={deps}
          onSelectNode={() => undefined}
        />,
      );
      // 크롭 진행 중에는 모든 노드가 outline 이어도 배지를 보류한다.
      expect(mounted.container.querySelector('[data-capture-error]')).toBeNull();

      await act(async () => {
        resolveImage({ width: 1280, height: 720 });
        for (let index = 0; index < 10; index += 1) {
          await Promise.resolve();
        }
      });

      const user = mounted.container.querySelector('[data-node-id="user-1"]') as HTMLElement;
      expect(user.getAttribute('data-texture-source')).toBe('outline');
      const badge = mounted.container.querySelector<HTMLElement>('[data-capture-error="quota"]');
      expect(badge?.textContent?.startsWith('일부 레이어 텍스처 없음 — 외곽선으로 표시')).toBe(
        true,
      );
      mounted.unmount();
    });

    describe('offscreen nodes stay out of the stage notice (FR-06·E-01)', () => {
      const nonReactBundle: Layer3DCloneBundle = {
        schemaVersion: 1,
        targetOrigin: 'http://localhost:5173',
        styleTable: [],
        planes: [],
        byteLength: 10,
        captureMs: 1,
        fallbackReason: 'non-react',
      };
      // sx=500 노드(fail-1)만 크롭 실패 → onscreen outline 으로 남는다.
      const cropDepsOf = () =>
        ({
          loadImage: vi.fn(async () => ({ width: 1280, height: 720 })),
          cropToBlob: vi.fn(async (_image: unknown, rect: { sx: number }) =>
            rect.sx === 500 ? null : new Blob(['x']),
          ),
          createObjectURL: vi.fn(() => 'blob:crop'),
          revokeObjectURL: vi.fn(),
        }) satisfies ScreenshotCropDeps;
      const flush = async () => {
        await act(async () => {
          for (let index = 0; index < 10; index += 1) {
            await Promise.resolve();
          }
        });
      };

      it('hides the stage notice when only offscreen nodes are outlined', async () => {
        const mounted = render(
          <Scene3DStage
            snapshot={snapshotOf({ baseScreenshotDataUrl: 'data:image/png;base64,AAA' })}
            viewState={viewState({ showOffscreenNodes: true })}
            cloneBundle={nonReactBundle}
            cropDeps={cropDepsOf()}
            onSelectNode={() => undefined}
          />,
        );
        await flush();

        const user = mounted.container.querySelector('[data-node-id="user-1"]') as HTMLElement;
        expect(user.getAttribute('data-texture-source')).toBe('screenshot');
        const offscreen = mounted.container.querySelector('[data-node-id="off-1"]') as HTMLElement;
        expect(offscreen.getAttribute('data-texture-source')).toBe('outline');
        expect(offscreen.querySelector('[data-offscreen-badge]')?.textContent).toBe('뷰포트 밖');
        expect(mounted.container.querySelector('[role="status"]')).toBeNull();
        mounted.unmount();
      });

      it('keeps the stage notice when an onscreen node is also outlined', async () => {
        const base = snapshotOf({ baseScreenshotDataUrl: 'data:image/png;base64,AAA' });
        const mounted = render(
          <Scene3DStage
            snapshot={{
              ...base,
              nodes: [
                ...base.nodes,
                create3DNode({
                  nodeId: 'fail-1',
                  componentName: 'Banner',
                  depth: 1,
                  rect: { x: 500, y: 300, width: 100, height: 50 },
                }),
              ],
            }}
            viewState={viewState({ showOffscreenNodes: true })}
            cloneBundle={nonReactBundle}
            cropDeps={cropDepsOf()}
            onSelectNode={() => undefined}
          />,
        );
        await flush();

        const failed = mounted.container.querySelector('[data-node-id="fail-1"]') as HTMLElement;
        expect(failed.getAttribute('data-texture-source')).toBe('outline');
        const badge = mounted.container.querySelector<HTMLElement>('[role="status"]');
        expect(badge).not.toBeNull();
        expect(badge?.getAttribute('data-clone-fallback')).toBe('non-react');
        expect(badge?.textContent?.startsWith('일부 레이어 텍스처 없음 — 외곽선으로 표시')).toBe(
          true,
        );
        mounted.unmount();
      });
    });
  });
});
