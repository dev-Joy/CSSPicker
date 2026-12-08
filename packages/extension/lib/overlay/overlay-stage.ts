import type { Layer3DSnapshot, Layer3DViewState, PendingChangeDraftInput } from '@csspicker/shared';
import { hasUsableCloneBundle } from '../layer-3d/direct-transport';
import type { Layer3DCloneBundle } from '../layer-3d/dom-clone-types';
import {
  billboardTransformOf,
  composeSceneTransform,
  filterVisibleLayerNodes,
  isEditableKeyboardTarget,
  portalBandZOf,
  spotlightOpacityOf,
  translateZOf,
  type CameraAngles,
  type PanOffset,
} from '../layer-3d/scene-math';
import { buildStageSrcdoc, type StagePlaneLayout } from '../layer-3d/stage-srcdoc';
import { DEFAULT_3D_VIEW_STATE } from '../layer-3d/view-state';
import { OVERLAY_Z_INDEX } from './host';

// FR-14·E-20·INT-20261206-005146 — Shadow DOM Overlay 3D 스테이지(vanilla DOM + inline style).
// 단일 sandbox="" iframe Stage + 부모 투명 히트박스 층 + 드래그 LOD + 단축키 + CSP 차단 폴백.
// 3D transform 은 이 host 내부에만 적용하고 원본 페이지 DOM 에는 주입하지 않는다(NFR-04).

export const OVERLAY_CSP_FALLBACK_TEXT =
  '대상 페이지 CSP로 복제 층이 차단되어 색 박스 모드로 표시합니다. SidePanel에서 전체 뷰를 확인하세요.' as const;

const DEFAULT_CSP_LOAD_TIMEOUT_MS = 1200;
/** 휠 줌 종료 후 srcdoc 재생성까지 대기(연속 휠 이벤트마다 iframe 재로드 방지). */
const WHEEL_REFRESH_IDLE_MS = 150;

export type OverlayStageInput = {
  readonly snapshot: Layer3DSnapshot;
  readonly viewState: Layer3DViewState;
  readonly cloneBundle?: Layer3DCloneBundle | null;
  /** FR-14 — Overlay 는 읽기 전용이지만 편집 초안을 표시해 유실 없이 동기화됨을 보인다. */
  readonly editDraft?: PendingChangeDraftInput;
  readonly zoom?: number;
  readonly pan?: PanOffset;
  readonly extraRotation?: CameraAngles;
  readonly onFocusNode?: (nodeId: string) => void;
  readonly onResetView?: () => void;
  readonly onViewChange?: (viewState: Layer3DViewState) => void;
};

export type OverlayStageDeps = {
  readonly doc: Document;
  readonly shadow: ShadowRoot;
  readonly onClose: () => void;
  readonly onSelectNode: (nodeId: string) => void;
  readonly onFocusNode?: (nodeId: string) => void;
  readonly onResetView?: () => void;
  readonly onViewChange?: (viewState: Layer3DViewState) => void;
  readonly cspTimeoutMs?: number;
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
  const timers = globalThis as unknown as {
    setTimeout(callback: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
  };
  const cspTimeoutMs = deps.cspTimeoutMs ?? DEFAULT_CSP_LOAD_TIMEOUT_MS;

  let root: HTMLDivElement | null = null;
  let sceneEl: HTMLDivElement | null = null;
  let cloneIframe: HTMLIFrameElement | null = null;
  let cspBannerEl: HTMLDivElement | null = null;
  let nodeBoxes: Array<{
    readonly box: HTMLDivElement;
    readonly node: Layer3DSnapshot['nodes'][number];
    readonly kind: LayerKind;
  }> = [];

  let snapshot: Layer3DSnapshot | null = null;
  let viewState: Layer3DViewState | null = null;
  let cloneBundle: Layer3DCloneBundle | null = null;
  let selectedNodeId: string | null = null;
  let editDraft: PendingChangeDraftInput | null = null;
  let zoom = 1;
  let pan: PanOffset = { x: 0, y: 0 };
  let extraRotation: CameraAngles | undefined = undefined;
  let onFocusNodeCb: ((nodeId: string) => void) | undefined = deps.onFocusNode;
  let onResetViewCb: (() => void) | undefined = deps.onResetView;
  let onViewChangeCb: ((next: Layer3DViewState) => void) | undefined = deps.onViewChange;

  let isDragging = false;
  let dragStart: { x: number; y: number; shiftKey: boolean } | null = null;
  let cspBlocked = false;
  let iframeLoaded = false;
  let cspLoadTimer: unknown = null;
  let wheelRefreshTimer: unknown = null;
  let cspListenerActive = false;

  const clearCspTimer = (): void => {
    if (cspLoadTimer !== null) {
      timers.clearTimeout(cspLoadTimer);
      cspLoadTimer = null;
    }
  };

  const clearWheelRefreshTimer = (): void => {
    if (wheelRefreshTimer !== null) {
      timers.clearTimeout(wheelRefreshTimer);
      wheelRefreshTimer = null;
    }
  };

  const isCloneActive = (): boolean => !cspBlocked && hasUsableCloneBundle(cloneBundle);

  const applyBoxAppearance = (
    box: HTMLDivElement,
    node: Layer3DSnapshot['nodes'][number],
    kind: LayerKind,
    transparentHitbox: boolean,
  ): void => {
    const style = KIND_STYLE[kind];
    const selected = selectedNodeId === node.nodeId;
    box.setAttribute('data-hitbox-mode', transparentHitbox ? 'transparent' : 'box');
    applyStyle(box, {
      border: transparentHitbox
        ? selected
          ? style.border
          : '1px solid transparent'
        : node.isOffscreen
          ? '1px dashed #f59e0b'
          : style.border,
      background: transparentHitbox
        ? 'transparent'
        : node.isOffscreen
          ? 'rgba(245, 158, 11, 0.08)'
          : style.background,
      boxShadow: selected ? '0 0 0 2px #22d3ee' : 'none',
    });
  };

  const syncAllBoxesAppearance = (): void => {
    const transparent = isCloneActive() && !isDragging;
    for (const item of nodeBoxes) {
      applyBoxAppearance(item.box, item.node, item.kind, transparent);
    }
  };

  const buildCurrentSrcdoc = (): string | null => {
    if (!isCloneActive() || cloneBundle === null || snapshot === null || viewState === null) {
      return null;
    }
    const currentSnapshot = snapshot;
    const currentView = viewState;
    const { visibleNodes, maxBaseDepth } = filterVisibleLayerNodes(currentSnapshot, currentView);
    const sceneTransform = composeSceneTransform(
      currentView.cameraPreset,
      zoom,
      pan,
      extraRotation,
    );
    const planes: StagePlaneLayout[] = visibleNodes.map((node) => {
      const selected = selectedNodeId === node.nodeId;
      const z =
        node.portalGroupId === undefined
          ? translateZOf(node.depth, currentView.explodeGap)
          : portalBandZOf(
              maxBaseDepth,
              Math.max(0, currentSnapshot.portalGroupIds.indexOf(node.portalGroupId)),
              currentView.explodeGap,
            );
      const dimmed = selectedNodeId !== null && !selected;
      return {
        nodeId: node.nodeId,
        x: node.rect.x,
        y: node.rect.y,
        width: Math.max(node.rect.width, 1),
        height: Math.max(node.rect.height, 1),
        z,
        opacity: dimmed ? spotlightOpacityOf(false) : 1,
        selected,
      };
    });
    return buildStageSrcdoc({
      bundle: cloneBundle,
      planes,
      viewport: currentSnapshot.viewport,
      sceneTransform,
      ...(currentSnapshot.baseScreenshotDataUrl === undefined
        ? {}
        : { baseScreenshotDataUrl: currentSnapshot.baseScreenshotDataUrl }),
    });
  };

  const showCspFallbackBanner = (): void => {
    if (root === null || cspBannerEl !== null) {
      return;
    }
    const banner = deps.doc.createElement('div');
    banner.setAttribute('data-overlay-csp-fallback', '');
    banner.setAttribute('role', 'status');
    banner.textContent = OVERLAY_CSP_FALLBACK_TEXT;
    applyStyle(banner, {
      padding: '6px 12px',
      background: 'rgba(180, 83, 9, 0.9)',
      borderBottom: '1px solid rgba(251, 191, 36, 0.6)',
      color: '#fef3c7',
      font: '11px/1.4 system-ui, sans-serif',
    });
    const firstChild = root.firstElementChild;
    if (firstChild !== null && firstChild.nextSibling !== null) {
      root.insertBefore(banner, firstChild.nextSibling);
    } else {
      root.append(banner);
    }
    cspBannerEl = banner;
  };

  const triggerCspFallback = (): void => {
    if (cspBlocked) {
      return;
    }
    cspBlocked = true;
    clearCspTimer();
    cloneIframe?.remove();
    cloneIframe = null;
    showCspFallbackBanner();
    syncAllBoxesAppearance();
  };

  const onSecurityPolicyViolation = (event: Event): void => {
    if (root === null || !isCloneActive()) {
      return;
    }
    const violated = (event as { violatedDirective?: unknown; effectiveDirective?: unknown })
      .violatedDirective;
    const effective = (event as { effectiveDirective?: unknown }).effectiveDirective;
    const directive =
      typeof violated === 'string' && violated.length > 0
        ? violated
        : typeof effective === 'string'
          ? effective
          : '';
    if (directive.toLowerCase().includes('frame-src')) {
      triggerCspFallback();
    }
  };

  const detachCspListener = (): void => {
    if (!cspListenerActive) {
      return;
    }
    cspListenerActive = false;
    deps.doc.removeEventListener('securitypolicyviolation', onSecurityPolicyViolation, true);
  };

  const attachCspListener = (): void => {
    if (cspListenerActive) {
      return;
    }
    cspListenerActive = true;
    deps.doc.addEventListener('securitypolicyviolation', onSecurityPolicyViolation, true);
  };

  const resetView = (): void => {
    zoom = 1;
    pan = { x: 0, y: 0 };
    extraRotation = undefined;
    if (viewState !== null) {
      viewState = {
        ...viewState,
        cameraPreset: DEFAULT_3D_VIEW_STATE.cameraPreset,
        explodeGap: DEFAULT_3D_VIEW_STATE.explodeGap,
      };
      onViewChangeCb?.(viewState);
    }
    onResetViewCb?.();
    render();
  };

  const applyFrontView = (): void => {
    if (viewState !== null) {
      viewState = { ...viewState, cameraPreset: 'top-down-2d' };
    }
    zoom = 1;
    pan = { x: 0, y: 0 };
    extraRotation = undefined;
    render();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (root === null) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      deps.onClose();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (isEditableKeyboardTarget(event.target)) {
      return;
    }
    if (event.key === 'f' || event.key === 'F') {
      if (selectedNodeId !== null && onFocusNodeCb !== undefined) {
        event.preventDefault();
        onFocusNodeCb(selectedNodeId);
      }
      return;
    }
    if (event.key === '0') {
      event.preventDefault();
      resetView();
    }
  };

  const close = (): void => {
    deps.onClose();
  };

  const syncTransformDuringInteraction = (): void => {
    if (sceneEl === null || viewState === null) {
      return;
    }
    sceneEl.style.transform = composeSceneTransform(
      viewState.cameraPreset,
      zoom,
      pan,
      extraRotation,
    );
  };

  const refreshIframeSrcdoc = (): void => {
    if (cloneIframe === null || isDragging) {
      return;
    }
    const next = buildCurrentSrcdoc();
    if (next !== null) {
      cloneIframe.srcdoc = next;
    }
  };

  const render = (): void => {
    if (root === null || snapshot === null || viewState === null) {
      return;
    }
    clearCspTimer();
    clearWheelRefreshTimer();
    cloneIframe = null;
    cspBannerEl = null;
    sceneEl = null;
    nodeBoxes = [];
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

    const actions = deps.doc.createElement('div');
    applyStyle(actions, {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
    });

    const frontButton = deps.doc.createElement('button');
    frontButton.type = 'button';
    frontButton.setAttribute('data-overlay-front', '');
    frontButton.textContent = 'Front';
    applyStyle(frontButton, {
      cursor: 'pointer',
      border: '1px solid rgba(148, 163, 184, 0.6)',
      borderRadius: '3px',
      background: '#1e293b',
      color: '#f8fafc',
      padding: '2px 8px',
      font: '11px/1.4 system-ui, sans-serif',
    });
    frontButton.addEventListener('click', applyFrontView);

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
    actions.append(frontButton, closeButton);

    if (draftBadge === null) {
      header.append(title, actions);
    } else {
      header.append(title, draftBadge, actions);
    }
    root.append(header);

    if (cspBlocked) {
      showCspFallbackBanner();
    }

    const body = deps.doc.createElement('div');
    body.setAttribute('data-overlay-body', '');
    applyStyle(body, {
      position: 'relative',
      flex: '1 1 auto',
      overflow: 'hidden',
      perspective: '1200px',
      perspectiveOrigin: `${currentSnapshot.viewport.width / 2}px ${currentSnapshot.viewport.height / 2}px`,
      touchAction: 'none',
    });

    const handlePointerDown = (event: PointerEvent): void => {
      dragStart = { x: event.clientX, y: event.clientY, shiftKey: event.shiftKey };
      isDragging = true;
      if (cloneIframe !== null) {
        cloneIframe.style.visibility = 'hidden';
      }
      syncAllBoxesAppearance();
    };
    const handlePointerMove = (event: PointerEvent): void => {
      if (dragStart === null) {
        return;
      }
      const dx = event.clientX - dragStart.x;
      const dy = event.clientY - dragStart.y;
      if (dx === 0 && dy === 0) {
        return;
      }
      dragStart = { x: event.clientX, y: event.clientY, shiftKey: event.shiftKey };
      if (dragStart.shiftKey || event.shiftKey) {
        pan = { x: pan.x + dx, y: pan.y + dy };
      } else {
        extraRotation = {
          rotateX: (extraRotation?.rotateX ?? 0) + dy * 0.3,
          rotateZ: (extraRotation?.rotateZ ?? 0) + dx * 0.3,
        };
      }
      syncTransformDuringInteraction();
    };
    const handlePointerUp = (): void => {
      if (dragStart === null) {
        return;
      }
      dragStart = null;
      isDragging = false;
      if (cloneIframe !== null) {
        cloneIframe.style.visibility = 'visible';
        refreshIframeSrcdoc();
      }
      syncAllBoxesAppearance();
    };
    const handleWheel = (event: WheelEvent): void => {
      zoom = Math.min(2.5, Math.max(0.4, zoom - event.deltaY * 0.001));
      syncTransformDuringInteraction();
      clearWheelRefreshTimer();
      wheelRefreshTimer = timers.setTimeout(() => {
        wheelRefreshTimer = null;
        refreshIframeSrcdoc();
      }, WHEEL_REFRESH_IDLE_MS);
    };

    body.addEventListener('pointerdown', handlePointerDown);
    body.addEventListener('pointermove', handlePointerMove);
    body.addEventListener('pointerup', handlePointerUp);
    body.addEventListener('pointercancel', handlePointerUp);
    body.addEventListener('wheel', handleWheel);
    root.append(body);

    const srcdoc = buildCurrentSrcdoc();
    if (srcdoc !== null) {
      const iframe = deps.doc.createElement('iframe');
      iframe.setAttribute('data-overlay-clone-stage', '');
      iframe.setAttribute('sandbox', '');
      iframe.setAttribute('title', '3D 컴포넌트 복제 스테이지');
      iframe.srcdoc = srcdoc;
      applyStyle(iframe, {
        position: 'absolute',
        inset: '0',
        width: '100%',
        height: '100%',
        border: '0',
        pointerEvents: 'none',
        background: 'transparent',
        visibility: isDragging ? 'hidden' : 'visible',
      });
      iframeLoaded = false;
      iframe.addEventListener('load', () => {
        iframeLoaded = true;
        clearCspTimer();
      });
      iframe.addEventListener('error', () => {
        triggerCspFallback();
      });
      body.append(iframe);
      cloneIframe = iframe;
      attachCspListener();
      cspLoadTimer = timers.setTimeout(() => {
        if (!iframeLoaded && cloneIframe === iframe) {
          triggerCspFallback();
        }
      }, cspTimeoutMs);
    }

    const scene = deps.doc.createElement('div');
    scene.setAttribute('data-overlay-scene', '');
    applyStyle(scene, {
      position: 'absolute',
      inset: '0',
      transform: composeSceneTransform(currentView.cameraPreset, zoom, pan, extraRotation),
      transformOrigin: 'center center',
      transformStyle: 'preserve-3d',
    });
    body.append(scene);
    sceneEl = scene;

    const backdrop = deps.doc.createElement('div');
    const dataUrl = currentSnapshot.baseScreenshotDataUrl;
    backdrop.setAttribute('data-overlay-backdrop', '');
    backdrop.setAttribute(
      'data-backdrop-kind',
      dataUrl === undefined || dataUrl.length === 0 ? 'grid' : 'screenshot',
    );
    applyStyle(backdrop, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: `${currentSnapshot.viewport.width}px`,
      height: `${currentSnapshot.viewport.height}px`,
      transform: 'translateZ(0px)',
      pointerEvents: 'none',
      backgroundImage:
        dataUrl === undefined || dataUrl.length === 0 ? GRID_PATTERN : `url("${dataUrl}")`,
      backgroundSize: 'cover',
      backgroundRepeat: 'no-repeat',
      opacity: '0.4',
    });
    scene.append(backdrop);

    const {
      visibleNodes: visible,
      clusterCounts,
      maxBaseDepth,
    } = filterVisibleLayerNodes(currentSnapshot, currentView);
    const transparentHitbox = isCloneActive() && !isDragging;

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
      applyStyle(box, {
        position: 'absolute',
        left: `${node.rect.x}px`,
        top: `${node.rect.y}px`,
        width: `${Math.max(node.rect.width, 1)}px`,
        height: `${Math.max(node.rect.height, 1)}px`,
        transform: `translateZ(${z}px)`,
        opacity: dimmed ? String(spotlightOpacityOf(false)) : '1',
        borderRadius: '2px',
        cursor: 'pointer',
      });
      applyBoxAppearance(box, node, kind, transparentHitbox);
      nodeBoxes.push({ box, node, kind });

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
      box.addEventListener('dblclick', () => {
        selectedNodeId = node.nodeId;
        onFocusNodeCb?.(node.nodeId);
      });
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
      cloneBundle = input.cloneBundle ?? null;
      selectedNodeId = input.viewState.selectedNodeId;
      editDraft = input.editDraft ?? null;
      zoom = input.zoom ?? 1;
      pan = input.pan ?? { x: 0, y: 0 };
      extraRotation = input.extraRotation;
      onFocusNodeCb = input.onFocusNode ?? deps.onFocusNode;
      onResetViewCb = input.onResetView ?? deps.onResetView;
      onViewChangeCb = input.onViewChange ?? deps.onViewChange;
      cspBlocked = false;
      isDragging = false;
      dragStart = null;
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
      if ('cloneBundle' in input) {
        cloneBundle = input.cloneBundle ?? null;
      }
      if (input.editDraft !== undefined) {
        editDraft = input.editDraft;
      }
      if (input.zoom !== undefined) {
        zoom = input.zoom;
      }
      if (input.pan !== undefined) {
        pan = input.pan;
      }
      if ('extraRotation' in input) {
        extraRotation = input.extraRotation;
      }
      if (input.onFocusNode !== undefined) {
        onFocusNodeCb = input.onFocusNode;
      }
      if (input.onResetView !== undefined) {
        onResetViewCb = input.onResetView;
      }
      if (input.onViewChange !== undefined) {
        onViewChangeCb = input.onViewChange;
      }
      render();
    },
    unmount() {
      clearCspTimer();
      clearWheelRefreshTimer();
      detachCspListener();
      deps.doc.removeEventListener('keydown', onKeyDown, true);
      cloneIframe?.remove();
      cloneIframe = null;
      cspBannerEl = null;
      sceneEl = null;
      nodeBoxes = [];
      root?.remove();
      root = null;
      snapshot = null;
      viewState = null;
      cloneBundle = null;
      selectedNodeId = null;
      editDraft = null;
      zoom = 1;
      pan = { x: 0, y: 0 };
      extraRotation = undefined;
      isDragging = false;
      dragStart = null;
      cspBlocked = false;
      iframeLoaded = false;
    },
    isOpen: () => root !== null,
    destroy() {
      stage.unmount();
    },
  };

  return stage;
};
