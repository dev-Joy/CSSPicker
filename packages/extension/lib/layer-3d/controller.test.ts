import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_RECAPTURE_DELAY_MS,
  TRUNCATED_BANNER_TEXT,
  createLayer3DController,
} from './controller';
import { create3DNode, create3DSnapshot, test3DReactTarget } from '../testing/layer-3d';

const createController = (overrides: Partial<Parameters<typeof createLayer3DController>[0]> = {}) =>
  createLayer3DController({
    requestCapture: vi.fn(),
    createDraftInput: () => ({
      tabId: 101,
      frameId: 0,
      origin: 'http://localhost:5173',
      pageUrl: 'http://localhost:5173/',
    }),
    ...overrides,
  });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const snapshotOf = () =>
  create3DSnapshot({
    nodes: [
      create3DNode({ nodeId: 'root', reactTarget: test3DReactTarget }),
      create3DNode({
        nodeId: 'slot-1',
        componentName: 'MuiOutlinedInput',
        depth: 2,
        parentId: 'root',
        childIds: [],
        slotSelector: ':scope > .MuiOutlinedInput-notchedOutline',
        sourceHint: 'src/components/Input.tsx:18:7',
      }),
    ],
    truncated: false,
  });

describe('layer 3D controller', () => {
  it('requests a capture and applies the snapshot while preserving the capture error', () => {
    const requestCapture = vi.fn();
    const controller = createController({ requestCapture });

    controller.requestCapture('subtree-focus', { x: 10, y: 20 });
    expect(requestCapture).toHaveBeenCalledWith({
      mode: 'subtree-focus',
      targetPoint: { x: 10, y: 20 },
    });
    expect(controller.getState().capturePending).toBe(true);

    controller.applySnapshot({
      snapshot: snapshotOf(),
      baseScreenshotError: 'quota',
    });
    const state = controller.getState();
    expect(state.snapshot?.nodes).toHaveLength(2);
    expect(state.capturePending).toBe(false);
    expect(state.baseScreenshotError).toBe('quota');
    expect(state.truncated).toBe(false);

    // 캡처 실패 사유는 다음 성공 스냅샷 결과에 오류가 없어도 보존한다(E-16 배지).
    controller.applySnapshot({ snapshot: snapshotOf() });
    expect(controller.getState().baseScreenshotError).toBe('quota');
  });

  it('clears the capture error and detail once a later result secures a texture (INT-20261209-165953)', () => {
    const controller = createController();
    controller.applySnapshot({
      snapshot: snapshotOf(),
      baseScreenshotError: 'capture-failed',
      baseScreenshotErrorDetail: 'Tabs cannot be edited right now',
    });
    expect(controller.getState().baseScreenshotErrorDetail).toBe('Tabs cannot be edited right now');

    // 텍스처 없는 후속 결과는 오류·detail 을 보존한다.
    controller.applySnapshot({ snapshot: snapshotOf() });
    expect(controller.getState().baseScreenshotError).toBe('capture-failed');
    expect(controller.getState().baseScreenshotErrorDetail).toBe('Tabs cannot be edited right now');

    // 스크린샷 확보 → 오류·detail 해제.
    controller.applySnapshot({
      snapshot: { ...snapshotOf(), baseScreenshotDataUrl: 'data:image/png;base64,AAA' },
    });
    expect(controller.getState().baseScreenshotError).toBeNull();
    expect(controller.getState().baseScreenshotErrorDetail).toBeNull();

    // 복제 번들 확보 → 오류·detail 해제.
    controller.applySnapshot({
      snapshot: snapshotOf(),
      baseScreenshotError: 'quota',
      baseScreenshotErrorDetail: 'quota exceeded',
    });
    controller.applySnapshot({
      snapshot: snapshotOf(),
      cloneBundle: {
        schemaVersion: 1,
        targetOrigin: 'http://localhost:5173',
        styleTable: [],
        planes: [
          {
            nodeId: 'root',
            width: 10,
            height: 10,
            root: { kind: 'element', tag: 'div', styleIdx: 0, children: [] },
          },
        ],
        byteLength: 10,
        captureMs: 1,
      },
    });
    expect(controller.getState().baseScreenshotError).toBeNull();
    expect(controller.getState().baseScreenshotErrorDetail).toBeNull();
  });

  it('marks dirty and debounces auto recapture to a single request (AC-09)', () => {
    const requestCapture = vi.fn();
    const controller = createController({ requestCapture });
    controller.applySnapshot({ snapshot: snapshotOf() });

    controller.applyDirty('css-edit-rect-changed');
    controller.applyDirty('scroll');

    const dirty = controller.getState();
    expect(dirty.snapshotDirty).toBe(true);
    expect(dirty.dirtyReason).toBe('scroll');
    expect(requestCapture).not.toHaveBeenCalled();

    vi.advanceTimersByTime(AUTO_RECAPTURE_DELAY_MS);
    expect(requestCapture).toHaveBeenCalledTimes(1);
    expect(requestCapture).toHaveBeenCalledWith({ mode: 'subtree-focus' });
  });

  it('does not auto recapture when autoRecaptureOnEdit is off', () => {
    const requestCapture = vi.fn();
    const controller = createController({ requestCapture });
    controller.applySnapshot({ snapshot: snapshotOf() });
    controller.updateView({ autoRecaptureOnEdit: false });

    controller.applyDirty('resize');
    vi.advanceTimersByTime(AUTO_RECAPTURE_DELAY_MS);

    expect(controller.getState().snapshotDirty).toBe(true);
    expect(requestCapture).not.toHaveBeenCalled();
  });

  it('creates a draft from the selected 3D slot node with the same queue contract (FR-15)', () => {
    const controller = createController();
    controller.applySnapshot({ snapshot: snapshotOf() });

    controller.selectNode('slot-1');
    expect(controller.getState().selectedNodeId).toBe('slot-1');
    expect(controller.getState().viewState.selectedNodeId).toBe('slot-1');

    const item = controller.editSelected();
    expect(item).not.toBeNull();
    expect(item?.tabId).toBe(101);
    expect(item?.status).toBe('draft');
    expect(item?.changeId.length).toBeGreaterThan(0);
    expect(item?.reactTarget.location).toEqual(test3DReactTarget.location);
    expect(item?.reactTarget.scope).toBe('slot');
    expect(item?.previewTargets.slotSelector).toBe(':scope > .MuiOutlinedInput-notchedOutline');
  });

  it('falls back to the parent react target and returns null when none exists', () => {
    const controller = createController();
    controller.applySnapshot({
      snapshot: create3DSnapshot({
        nodes: [
          create3DNode({ nodeId: 'root', reactTarget: test3DReactTarget }),
          create3DNode({ nodeId: 'child', depth: 1, parentId: 'root', childIds: [] }),
        ],
      }),
    });

    controller.selectNode('child');
    const item = controller.editSelected();
    expect(item?.reactTarget.location.file).toBe('/repo/src/Card.tsx');

    controller.applySnapshot({
      snapshot: create3DSnapshot({ nodes: [create3DNode({ nodeId: 'orphan' })] }),
    });
    controller.selectNode('orphan');
    expect(controller.editSelected()).toBeNull();
  });

  it('switches container modes between sidepanel and window', () => {
    const controller = createController();

    controller.setContainerMode('window');
    expect(controller.getState().viewState.containerMode).toBe('window');

    controller.setContainerMode('sidepanel');
    expect(controller.getState().viewState.containerMode).toBe('sidepanel');
  });

  it('preserves the container mode on reset and clears the snapshot', () => {
    const controller = createController();
    controller.applySnapshot({ snapshot: snapshotOf() });
    controller.setContainerMode('window');
    controller.reset();
    expect(controller.getState().snapshot).toBeNull();
    expect(controller.getState().viewState.containerMode).toBe('window');

    controller.applySnapshot({ snapshot: snapshotOf() });
    controller.setContainerMode('sidepanel');
    controller.reset();
    expect(controller.getState().snapshot).toBeNull();
    expect(controller.getState().viewState.containerMode).toBe('sidepanel');
  });

  it('clamps view updates', () => {
    const controller = createController();

    controller.updateView({ explodeGap: 999 });
    expect(controller.getState().viewState.explodeGap).toBe(60);
    controller.updateView({ cameraPreset: 'top-down-2d', wrapperFilter: 'expanded' });
    expect(controller.getState().viewState.cameraPreset).toBe('top-down-2d');
    expect(controller.getState().viewState.wrapperFilter).toBe('expanded');
  });

  it('surfaces truncated snapshots with the Spec banner text', () => {
    const controller = createController();
    controller.applySnapshot({ snapshot: create3DSnapshot({ truncated: true }) });

    expect(controller.getState().truncated).toBe(true);
    expect(TRUNCATED_BANNER_TEXT).toBe('일부 노드 생략됨 — Subtree Focus 사용 권장');
  });

  it('cancels a pending recapture on dispose', () => {
    const requestCapture = vi.fn();
    const controller = createController({ requestCapture });
    controller.applySnapshot({ snapshot: snapshotOf() });
    controller.applyDirty('scroll');

    controller.dispose();
    vi.advanceTimersByTime(AUTO_RECAPTURE_DELAY_MS);

    expect(requestCapture).not.toHaveBeenCalled();
  });

  it('prefers requestDirectSnapshot and falls back to SW requestCapture on null, and clears memory on reset', async () => {
    const requestCapture = vi.fn();
    const requestDirectSnapshot = vi.fn().mockResolvedValueOnce({
      snapshot: snapshotOf(),
      snapshotId: 'snap-1',
      cloneBundle: {
        schemaVersion: 1,
        targetOrigin: 'http://localhost:5173',
        styleTable: [],
        planes: [],
        byteLength: 50,
        captureMs: 2,
      },
    });
    const controller = createController({ requestCapture, requestDirectSnapshot });

    controller.requestCapture('subtree-focus');
    await vi.waitFor(() => {
      expect(controller.getState().snapshotId).toBe('snap-1');
    });
    expect(controller.getState().cloneBundle).not.toBeNull();
    expect(requestCapture).not.toHaveBeenCalled();

    controller.reset();
    expect(controller.getState().snapshot).toBeNull();
    expect(controller.getState().cloneBundle).toBeNull();
    expect(controller.getState().snapshotId).toBeNull();

    requestDirectSnapshot.mockResolvedValueOnce(null);
    controller.requestCapture('full-page');
    await vi.waitFor(() => {
      expect(requestCapture).toHaveBeenCalledWith({ mode: 'full-page' });
    });
  });
});
