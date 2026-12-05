import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Layer3DViewState } from '@csspicker/shared';
import { DEFAULT_3D_VIEW_STATE } from '../../lib/layer-3d/view-state';
import { cleanupDom, render } from '../../lib/testing/render';
import { CameraControls, type CameraControlsProps } from './CameraControls';

afterEach(() => {
  cleanupDom();
});

const viewState = (overrides: Partial<Layer3DViewState> = {}): Layer3DViewState => ({
  ...DEFAULT_3D_VIEW_STATE,
  depthRange: [0, 40],
  ...overrides,
});

const baseProps = (overrides: Partial<CameraControlsProps> = {}): CameraControlsProps => ({
  viewState: viewState(),
  onChangeView: () => undefined,
  spotlight: true,
  onToggleSpotlight: () => undefined,
  onRefresh: () => undefined,
  onToggleFullPage: () => undefined,
  onOpenOverlay: () => undefined,
  ...overrides,
});

const setNativeValue = (input: HTMLInputElement, value: string): void => {
  // React 입력 value tracker 우회 — prototype setter 로 값을 바꾼 뒤 이벤트를 보낸다.
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
};

const changeRange = (input: HTMLInputElement, value: string): void => {
  act(() => {
    setNativeValue(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
};

describe('CameraControls', () => {
  it('applies the three camera presets', () => {
    const onChangeView = vi.fn();
    const { container } = render(<CameraControls {...baseProps({ onChangeView })} />);

    act(() => {
      (container.querySelector('[data-camera-preset="top-down-2d"]') as HTMLButtonElement).click();
    });
    expect(onChangeView).toHaveBeenCalledWith({ cameraPreset: 'top-down-2d' });

    act(() => {
      (container.querySelector('[data-camera-preset="side-explode"]') as HTMLButtonElement).click();
    });
    expect(onChangeView).toHaveBeenCalledWith({ cameraPreset: 'side-explode' });
  });

  it('clamps the explode gap and depth range sliders', () => {
    const onChangeView = vi.fn();
    const { container } = render(<CameraControls {...baseProps({ onChangeView })} />);

    changeRange(container.querySelector('[data-explode-gap]') as HTMLInputElement, '999');
    expect(onChangeView).toHaveBeenCalledWith({ explodeGap: 60 });

    changeRange(container.querySelector('[data-depth-max]') as HTMLInputElement, '12');
    expect(onChangeView).toHaveBeenCalledWith({ depthRange: [0, 12] });

    changeRange(container.querySelector('[data-depth-min]') as HTMLInputElement, '3');
    expect(onChangeView).toHaveBeenCalledWith({ depthRange: [3, 40] });
  });

  it('toggles wrapper filter, spotlight, offscreen nodes, auto recapture and full page', () => {
    const onChangeView = vi.fn();
    const onToggleSpotlight = vi.fn();
    const onToggleFullPage = vi.fn();
    const { container } = render(
      <CameraControls {...baseProps({ onChangeView, onToggleSpotlight, onToggleFullPage })} />,
    );

    act(() => {
      (container.querySelector('[data-wrapper-filter="expanded"]') as HTMLButtonElement).click();
    });
    expect(onChangeView).toHaveBeenCalledWith({ wrapperFilter: 'expanded' });

    act(() => {
      (container.querySelector('[data-spotlight-toggle]') as HTMLButtonElement).click();
    });
    expect(onToggleSpotlight).toHaveBeenCalledTimes(1);

    const offscreen = container.querySelector('[data-offscreen-nodes]') as HTMLInputElement;
    expect(offscreen.checked).toBe(false);
    act(() => offscreen.click());
    expect(onChangeView).toHaveBeenCalledWith({ showOffscreenNodes: true });

    act(() => {
      (container.querySelector('[data-auto-recapture]') as HTMLInputElement).click();
    });
    expect(onChangeView).toHaveBeenCalledWith({ autoRecaptureOnEdit: false });

    act(() => {
      (container.querySelector('[data-full-page]') as HTMLButtonElement).click();
    });
    expect(onToggleFullPage).toHaveBeenCalledTimes(1);
  });

  it('exposes refresh and overlay actions plus the sidePanel fallback notice', () => {
    const onRefresh = vi.fn();
    const onOpenOverlay = vi.fn();
    const { container } = render(
      <CameraControls {...baseProps({ onRefresh, onOpenOverlay, overlayFallback: true })} />,
    );

    act(() => {
      (container.querySelector('[data-refresh]') as HTMLButtonElement).click();
    });
    expect(onRefresh).toHaveBeenCalledTimes(1);

    act(() => {
      (container.querySelector('[data-open-overlay]') as HTMLButtonElement).click();
    });
    expect(onOpenOverlay).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-overlay-fallback]')?.textContent).toContain(
      'Overlay로 표시합니다',
    );
  });

  it('routes panorama drag/zoom/shift-drag to the camera callbacks', () => {
    const onRotate = vi.fn();
    const onZoom = vi.fn();
    const onPan = vi.fn();
    const { container } = render(<CameraControls {...baseProps({ onRotate, onZoom, onPan })} />);
    const surface = container.querySelector('[data-camera-surface]') as HTMLElement;

    act(() => {
      surface.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }),
      );
      surface.dispatchEvent(
        new MouseEvent('pointermove', { bubbles: true, clientX: 30, clientY: 10 }),
      );
    });
    expect(onRotate).toHaveBeenCalledWith({ dx: 20, dy: 0 });

    act(() => {
      surface.dispatchEvent(
        new MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0, shiftKey: true }),
      );
      surface.dispatchEvent(
        new MouseEvent('pointermove', { bubbles: true, clientX: 5, clientY: 8, shiftKey: true }),
      );
    });
    expect(onPan).toHaveBeenCalledWith({ dx: 5, dy: 8 });

    act(() => {
      surface.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -120 }));
    });
    expect(onZoom).toHaveBeenCalledWith(-120);
  });
});
