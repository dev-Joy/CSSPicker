import { describe, expect, it } from 'vitest';
import { DEFAULT_3D_VIEW_STATE } from './view-state';
import { overlaySyncSignatureOf, viewStateSignatureOf } from './overlay-sync';

const base = { ...DEFAULT_3D_VIEW_STATE, depthRange: [0, 40] as [number, number] };

describe('overlaySyncSignatureOf (F-05)', () => {
  it('changes when cameraPreset, explodeGap or depthRange change', () => {
    const baseSignature = overlaySyncSignatureOf('draft-a', base);

    expect(overlaySyncSignatureOf('draft-a', { ...base, cameraPreset: 'top-down-2d' })).not.toBe(
      baseSignature,
    );
    expect(overlaySyncSignatureOf('draft-a', { ...base, explodeGap: 30 })).not.toBe(baseSignature);
    expect(overlaySyncSignatureOf('draft-a', { ...base, depthRange: [2, 12] })).not.toBe(
      baseSignature,
    );
  });

  it('is stable for the same view state and detects draft changes', () => {
    expect(viewStateSignatureOf(base)).toBe(viewStateSignatureOf({ ...base }));
    expect(overlaySyncSignatureOf('draft-a', base)).not.toBe(
      overlaySyncSignatureOf('draft-b', base),
    );
  });

  it('changes when the container mode changes', () => {
    expect(viewStateSignatureOf({ ...base, containerMode: 'window' })).not.toBe(
      viewStateSignatureOf(base),
    );
  });
});
