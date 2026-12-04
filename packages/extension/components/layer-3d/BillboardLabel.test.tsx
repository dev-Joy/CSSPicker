import { afterEach, describe, expect, it } from 'vitest';
import { cleanupDom, render } from '../../lib/testing/render';
import { create3DNode } from '../../lib/testing/layer-3d';
import { BillboardLabel } from './BillboardLabel';

afterEach(() => {
  cleanupDom();
});

describe('BillboardLabel', () => {
  it('counter-rotates the camera and shows the file:line:column hint', () => {
    const { container } = render(
      <BillboardLabel
        node={create3DNode({ sourceHint: 'src/components/Card.tsx:42:5' })}
        cameraPreset="isometric-45"
        side="right"
      />,
    );

    const label = container.querySelector('[data-billboard-label]') as HTMLElement;
    expect(label.style.transform).toBe('rotateZ(45deg) rotateX(-55deg)');
    expect(label.getAttribute('data-side')).toBe('right');
    expect(container.querySelector('[data-label-source]')?.textContent).toBe(
      'src/components/Card.tsx:42:5',
    );
    expect(container.querySelector('[data-label-name]')?.textContent).toBe('Card');
    expect(container.querySelector('[data-label-leader]')).not.toBeNull();
  });

  it('distributes leader lines to the left slot and falls back without a source hint', () => {
    const { container } = render(
      <BillboardLabel
        node={create3DNode({ componentName: 'Mystery' })}
        cameraPreset="top-down-2d"
        side="left"
      />,
    );

    const label = container.querySelector('[data-billboard-label]') as HTMLElement;
    expect(label.getAttribute('data-side')).toBe('left');
    expect(label.style.transform).toBe('rotateZ(0deg) rotateX(0deg)');
    expect(container.querySelector('[data-label-source]')?.textContent).toBe('위치 미확인');
    expect(container.querySelector('[data-label-name]')?.textContent).toBe('Mystery');
  });
});
