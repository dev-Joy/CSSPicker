import type { Layer3DSnapshot, Layer3DViewState, PendingChangeDraftInput } from '@csspicker/shared';
import {
  inDepthRange,
  portalBandZOf,
  sceneTransformOf,
  spotlightOpacityOf,
  translateZOf,
  billboardTransformOf,
} from '../layer-3d/scene-math';
import { OVERLAY_Z_INDEX } from './host';

// FR-14·E-20 — Shadow DOM Overlay 3D 스테이지(vanilla DOM + inline style, React/Tailwind 미사용).
// 읽기 전용(편집은 SidePanel) — 노드 선택·닫기만 SidePanel 과 동기화한다.
// 3D transform 은 이 host 내부에만 적용하고 원본 페이지 DOM 에는 주입하지 않는다(NFR-04).

export type OverlayStageInput = {
  readonly snapshot: Layer3DSnapshot;
  readonly viewState: Layer3DViewState;
  /** FR-14 — Overlay 는 읽기 전용이지만 편집 초안을 표시해 유실 없이 동기화됨을 보인다. */
  readonly editDraft?: PendingChangeDraftInput;
};

export type OverlayStageDeps = {
  readonly doc: Document;
  readonly shadow: ShadowRoot;
  readonly onClose: () => void;
  readonly onSelectNode: (nodeId: string) => void;
};

export type OverlayStage = {
  readonly element: HTMLElement | null;
  mount(input: OverlayStageInput): void;
  update(input: Partial<OverlayStageInput>): void;
  unmount(): void;
  isOpen(): boolean;
  destroy(): void;
};

type LayerKind = 'user' | 'library' | 'slot' | 'portal';

const KIND_STYLE: Record<LayerKind, { readonly border: string; readonly background: string }> = {
  user: { border: '1.5px solid #2563eb', background: 'rgba(37, 99, 235, 0.10)' },
  library: { border: '1.5px dashed #7c3aed', background: 'rgba(124, 58, 237, 0.10)' },
  slot: { border: '1.5px solid #d97706', background: 'rgba(217, 119, 6, 0.12)' },
  portal: { border: '1.5px solid #db2777', background: 'rgba(219, 39, 119, 0.12)' },
};

const GRID_PATTERN = [
  'repeating-linear-gradient(0deg, rgba(148, 163, 184, 0.22) 0 1px, transparent 1px 24px)',
  'repeating-linear-gradient(90deg, rgba(148, 163, 184, 0.22) 0 1px, transparent 1px 24px)',
].join(', ');

const kindOf = (node: Layer3DSnapshot['nodes'][number]): LayerKind => {
  if (node.portalGroupId !== undefined) {
    return 'portal';
  }
  if (node.slotSelector !== undefined && node.slotSelector.length > 0) {
    return 'slot';
  }
  return node.isLibrary ? 'library' : 'user';
};

const applyStyle = (element: HTMLElement, style: Partial<CSSStyleDeclaration>): void => {
  Object.assign(element.style, style);
};

export const createOverlayStage = (deps: OverlayStageDeps): OverlayStage => {
  let root: HTMLDivElement | null = null;
  let snapshot: Layer3DSnapshot | null = null;
  let viewState: Layer3DViewState | null = null;
  let selectedNodeId: string | null = null;
  let editDraft: PendingChangeDraftInput | null = null;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || root === null) {
      return;
    }
    event.preventDefault();
    deps.onClose();
  };

  const close = (): void => {
    deps.onClose();
  };

  const render = (): void => {
    if (root === null || snapshot === null || viewState === null) {
      return;
    }
    root.replaceChildren();
    const currentSnapshot = snapshot;
    const currentView = viewState;

    const header = deps.doc.createElement('div');
    applyStyle(header, {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '8px',
      padding: '8px 12px',
      background: 'rgba(2, 6, 23, 0.92)',
      borderBottom: '1px solid rgba(148, 163, 184, 0.4)',
      color: '#e2e8f0',
      font: '12px/1.4 system-ui, sans-serif',
    });
    const title = deps.doc.createElement('span');
    title.textContent = 'CSSPicker 3D 레이어 — 읽기 전용 (편집은 SidePanel)';
    let draftBadge: HTMLSpanElement | null = null;
    if (editDraft !== null) {
      const changeCount = editDraft.changes.length + (editDraft.rawCss === undefined ? 0 : 1);
      const badge = deps.doc.createElement('span');
      badge.setAttribute('data-overlay-draft', '');
      badge.textContent = `편집 초안: ${changeCount}개 변경`;
      applyStyle(badge, {
        marginLeft: 'auto',
        marginRight: '8px',
        font: '11px/1.4 system-ui, sans-serif',
        color: '#fde68a',
        background: 'rgba(180, 83, 9, 0.35)',
        border: '1px solid rgba(251, 191, 36, 0.5)',
        borderRadius: '3px',
        padding: '1px 6px',
        whiteSpace: 'nowrap',
      });
      draftBadge = badge;
    }
    const closeButton = deps.doc.createElement('button');
    closeButton.type = 'button';
    closeButton.setAttribute('data-overlay-close', '');
    closeButton.textContent = '닫기 (Esc)';
    applyStyle(closeButton, {
      cursor: 'pointer',
      border: '1px solid rgba(148, 163, 184, 0.6)',
      borderRadius: '3px',
      background: '#1e293b',
      color: '#f8fafc',
      padding: '2px 8px',
      font: '11px/1.4 system-ui, sans-serif',
    });
    closeButton.addEventListener('click', close);
    if (draftBadge === null) {
      header.append(title, closeButton);
    } else {
      header.append(title, draftBadge, closeButton);
    }
    root.append(header);

    const body = deps.doc.createElement('div');
    applyStyle(body, {
      position: 'relative',
      flex: '1 1 auto',
      overflow: 'hidden',
      perspective: '1200px',
      perspectiveOrigin: `${currentSnapshot.viewport.width / 2}px ${currentSnapshot.viewport.height / 2}px`,
    });
    root.append(body);

    const backdrop = deps.doc.createElement('div');
    const dataUrl = currentSnapshot.baseScreenshotDataUrl;
    backdrop.setAttribute('data-overlay-backdrop', '');
    backdrop.setAttribute(
      'data-backdrop-kind',
      dataUrl === undefined || dataUrl.length === 0 ? 'grid' : 'screenshot',
    );
    applyStyle(backdrop, {
      position: 'absolute',
      inset: '0',
      backgroundImage:
        dataUrl === undefined || dataUrl.length === 0 ? GRID_PATTERN : `url("${dataUrl}")`,
      backgroundSize: 'cover',
      backgroundRepeat: 'no-repeat',
      opacity: '0.4',
    });
    body.append(backdrop);

    const scene = deps.doc.createElement('div');
    scene.setAttribute('data-overlay-scene', '');
    applyStyle(scene, {
      position: 'absolute',
      inset: '0',
      transform: sceneTransformOf(currentView.cameraPreset, 1, { x: 0, y: 0 }),
      transformOrigin: 'center center',
      transformStyle: 'preserve-3d',
    });
    body.append(scene);

    const hiddenIds = new Set<string>();
    const clusterCounts = new Map<string, number>();
    if (currentView.wrapperFilter === 'collapsed') {
      for (const cluster of currentSnapshot.wrapperClusters) {
        const [first, ...rest] = cluster.nodeIds;
        if (first === undefined) {
          continue;
        }
        for (const nodeId of rest) {
          hiddenIds.add(nodeId);
        }
        clusterCounts.set(first, cluster.nodeIds.length);
      }
    }

    const visible = currentSnapshot.nodes.filter((node) => {
      if (hiddenIds.has(node.nodeId) || !inDepthRange(node.depth, currentView.depthRange)) {
        return false;
      }
      return currentView.showOffscreenNodes || !node.isOffscreen;
    });
    const maxBaseDepth = visible.reduce(
      (max, node) => (node.portalGroupId === undefined ? Math.max(max, node.depth) : max),
      0,
    );

    for (const node of visible) {
      const kind = kindOf(node);
      const z =
        node.portalGroupId === undefined
          ? translateZOf(node.depth, currentView.explodeGap)
          : portalBandZOf(
              maxBaseDepth,
              Math.max(0, currentSnapshot.portalGroupIds.indexOf(node.portalGroupId)),
              currentView.explodeGap,
            );
      const box = deps.doc.createElement('div');
      box.setAttribute('data-overlay-node', '');
      box.setAttribute('data-node-id', node.nodeId);
      box.setAttribute('data-layer-kind', kind);
      box.setAttribute('role', 'button');
      box.setAttribute('tabindex', '0');
      box.setAttribute('aria-pressed', selectedNodeId === node.nodeId ? 'true' : 'false');
      if (node.portalGroupId !== undefined) {
        box.setAttribute('data-portal-band', node.portalGroupId);
      }
      const clusterCount = clusterCounts.get(node.nodeId) ?? 0;
      const dimmed = selectedNodeId !== null && selectedNodeId !== node.nodeId;
      const style = KIND_STYLE[kind];
      applyStyle(box, {
        position: 'absolute',
        left: `${node.rect.x}px`,
        top: `${node.rect.y}px`,
        width: `${Math.max(node.rect.width, 1)}px`,
        height: `${Math.max(node.rect.height, 1)}px`,
        transform: `translateZ(${z}px)`,
        opacity: dimmed ? String(spotlightOpacityOf(false)) : '1',
        border: node.isOffscreen ? '1px dashed #f59e0b' : style.border,
        background: node.isOffscreen ? 'rgba(245, 158, 11, 0.08)' : style.background,
        boxShadow: selectedNodeId === node.nodeId ? '0 0 0 2px #22d3ee' : 'none',
        borderRadius: '2px',
        cursor: 'pointer',
      });
      const name = deps.doc.createElement('span');
      name.textContent = node.componentName;
      applyStyle(name, {
        position: 'absolute',
        left: '2px',
        top: '2px',
        font: '9px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
        color: '#e2e8f0',
        background: 'rgba(15, 23, 42, 0.7)',
        padding: '0 2px',
      });
      box.append(name);
      if (node.isOffscreen) {
        const badge = deps.doc.createElement('span');
        badge.setAttribute('data-offscreen-badge', '');
        badge.textContent = '뷰포트 밖';
        applyStyle(badge, {
          position: 'absolute',
          right: '2px',
          bottom: '2px',
          font: '8px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
          color: '#fef3c7',
          background: '#b45309',
          padding: '0 3px',
        });
        box.append(badge);
      }
      if (clusterCount > 1) {
        const badge = deps.doc.createElement('span');
        badge.setAttribute('data-cluster-badge', '');
        badge.textContent = `+${clusterCount} wrappers`;
        applyStyle(badge, {
          position: 'absolute',
          right: '2px',
          top: '2px',
          font: '8px/1.3 ui-monospace, SFMono-Regular, Menlo, monospace',
          color: '#ede9fe',
          background: '#6d28d9',
          padding: '0 3px',
        });
        box.append(badge);
      }
      const select = (): void => {
        selectedNodeId = node.nodeId;
        deps.onSelectNode(node.nodeId);
        render();
      };
      box.addEventListener('click', select);
      box.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          select();
        }
      });
      scene.append(box);

      const label = deps.doc.createElement('div');
      label.setAttribute('data-overlay-label', node.nodeId);
      applyStyle(label, {
        position: 'absolute',
        left: `${node.rect.x + node.rect.width}px`,
        top: `${node.rect.y}px`,
        transform: billboardTransformOf(currentView.cameraPreset),
        font: '10px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
        color: '#e2e8f0',
        background: 'rgba(15, 23, 42, 0.82)',
        border: '1px solid rgba(148, 163, 184, 0.5)',
        borderRadius: '3px',
        padding: '1px 4px',
        whiteSpace: 'nowrap',
      });
      label.textContent = node.sourceHint ?? '위치 미확인';
      scene.append(label);
    }
  };

  const stage: OverlayStage = {
    get element() {
      return root;
    },
    mount(input) {
      snapshot = input.snapshot;
      viewState = input.viewState;
      selectedNodeId = input.viewState.selectedNodeId;
      editDraft = input.editDraft ?? null;
      if (root === null) {
        root = deps.doc.createElement('div');
        root.setAttribute('data-overlay-stage', '');
        applyStyle(root, {
          position: 'fixed',
          inset: '0',
          zIndex: String(OVERLAY_Z_INDEX),
          display: 'flex',
          flexDirection: 'column',
          background: 'rgba(2, 6, 23, 0.86)',
          pointerEvents: 'auto',
        });
        deps.shadow.append(root);
        deps.doc.addEventListener('keydown', onKeyDown, true);
      }
      render();
    },
    update(input) {
      if (input.snapshot !== undefined) {
        snapshot = input.snapshot;
      }
      if (input.viewState !== undefined) {
        viewState = input.viewState;
        selectedNodeId = input.viewState.selectedNodeId;
      }
      if (input.editDraft !== undefined) {
        editDraft = input.editDraft;
      }
      render();
    },
    unmount() {
      deps.doc.removeEventListener('keydown', onKeyDown, true);
      root?.remove();
      root = null;
      snapshot = null;
      viewState = null;
      selectedNodeId = null;
      editDraft = null;
    },
    isOpen: () => root !== null,
    destroy() {
      stage.unmount();
    },
  };

  return stage;
};
