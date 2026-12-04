import { PREVIEW_STYLE_ID } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { isOwnOverlayElement } from './pick-guard';
import { createOverlayHost, OVERLAY_Z_INDEX } from './host';

afterEach(() => {
  document.body.innerHTML = '';
  document.documentElement
    .querySelectorAll('#__csspicker_overlay_host__')
    .forEach((node) => node.remove());
});

describe('overlay host', () => {
  it('creates a single isolated host above page content', () => {
    const overlay = createOverlayHost(document);
    expect(overlay.element.id).toBe('__csspicker_overlay_host__');
    expect(overlay.element.style.zIndex).toBe(String(OVERLAY_Z_INDEX));
    expect(overlay.element.style.pointerEvents).toBe('none');
    expect(document.querySelectorAll('#__csspicker_overlay_host__')).toHaveLength(1);

    overlay.destroy();
    expect(document.querySelectorAll('#__csspicker_overlay_host__')).toHaveLength(0);
  });
});

describe('pick guard', () => {
  it('excludes overlay host, preview style and 3D stage', () => {
    const overlay = createOverlayHost(document);
    expect(isOwnOverlayElement(overlay.element)).toBe(true);

    const preview = document.createElement('style');
    preview.id = PREVIEW_STYLE_ID;
    document.head.append(preview);
    expect(isOwnOverlayElement(preview)).toBe(true);

    const stage = document.createElement('div');
    stage.setAttribute('data-cp-3d-stage', '');
    document.body.append(stage);
    expect(isOwnOverlayElement(stage)).toBe(true);
  });

  it('excludes elements inside the overlay shadow root', () => {
    const overlay = createOverlayHost(document);
    const inside = document.createElement('div');
    overlay.shadow.append(inside);
    expect(isOwnOverlayElement(inside)).toBe(true);
  });

  it('keeps real page elements (including preview targets) pickable', () => {
    const button = document.createElement('button');
    button.setAttribute('data-cp-preview', 'change-1');
    document.body.append(button);
    expect(isOwnOverlayElement(button)).toBe(false);
    expect(isOwnOverlayElement(document.body)).toBe(false);
    expect(isOwnOverlayElement(null)).toBe(false);
  });
});
