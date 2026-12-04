import { describe, expect, it } from 'vitest';
import {
  CAMERA_PRESETS,
  EXPLODE_GAP_RANGE,
  billboardTransformOf,
  clampExplodeGap,
  inDepthRange,
  portalBandZOf,
  sceneTransformOf,
  spotlightOpacityOf,
  translateZOf,
} from './scene-math';

describe('camera presets (§6.7)', () => {
  it('exposes the three fixed presets', () => {
    expect(CAMERA_PRESETS['isometric-45']).toEqual({ rotateX: 55, rotateZ: -45 });
    expect(CAMERA_PRESETS['top-down-2d']).toEqual({ rotateX: 0, rotateZ: 0 });
    expect(CAMERA_PRESETS['side-explode']).toEqual({ rotateX: 75, rotateZ: -15 });
  });

  it('composes scene transform with camera, pan and zoom', () => {
    const transform = sceneTransformOf('isometric-45', 1.5, { x: 12, y: -8 });
    expect(transform).toContain('rotateX(55deg) rotateZ(-45deg)');
    expect(transform).toContain('translate3d(12px, -8px, 0)');
    expect(transform).toContain('scale(1.5)');
  });

  it('inverts camera rotation for billboard labels (E-19)', () => {
    expect(billboardTransformOf('isometric-45')).toBe('rotateZ(45deg) rotateX(-55deg)');
    expect(billboardTransformOf({ rotateX: 75, rotateZ: -15 })).toBe(
      'rotateZ(15deg) rotateX(-75deg)',
    );
  });
});

describe('depth math', () => {
  it('translates by depth * explodeGap', () => {
    expect(translateZOf(5, 24)).toBe(120);
    expect(translateZOf(0, 60)).toBe(0);
  });

  it('places portal groups above the max base depth', () => {
    expect(portalBandZOf(10, 1, 24)).toBe(312);
    expect(portalBandZOf(0, 0, 24)).toBe(48);
  });

  it('clamps explode gap into 0~60', () => {
    expect(EXPLODE_GAP_RANGE).toEqual([0, 60]);
    expect(clampExplodeGap(-5)).toBe(0);
    expect(clampExplodeGap(65)).toBe(60);
    expect(clampExplodeGap(Number.NaN)).toBe(0);
    expect(clampExplodeGap(24)).toBe(24);
  });

  it('computes spotlight opacity and depth range membership', () => {
    expect(spotlightOpacityOf(true)).toBe(1);
    expect(spotlightOpacityOf(false)).toBe(0.2);
    expect(inDepthRange(10, [0, 40])).toBe(true);
    expect(inDepthRange(41, [0, 40])).toBe(false);
    expect(inDepthRange(2, [5, 10])).toBe(false);
  });
});
