import { vi } from 'vitest';

// happy-dom 에는 canvas 가 없고 계산된 색도 적은 그대로 나온다. 테스트에서 쓰는 색만 안다.

const COLORS: Readonly<Record<string, readonly [number, number, number]>> = {
  black: [0, 0, 0],
  '#000': [0, 0, 0],
  '#000000': [0, 0, 0],
  white: [255, 255, 255],
  '#fff': [255, 255, 255],
  '#ffffff': [255, 255, 255],
  yellow: [255, 255, 0],
  '#ffff00': [255, 255, 0],
  '#777777': [119, 119, 119],
};

export const stubCanvasColors = (): void => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => {
    let color = '#000';
    return {
      get fillStyle() {
        return color;
      },
      set fillStyle(value: string) {
        if (COLORS[value] !== undefined) {
          color = value;
        }
      },
      fillRect: () => undefined,
      getImageData: () => ({ data: [...(COLORS[color] ?? []), 255] }),
    };
  }) as never);
};
