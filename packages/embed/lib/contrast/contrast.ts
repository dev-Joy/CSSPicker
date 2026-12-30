// INT-20261225-011042 §6.1 — WCAG 2.2 대비 계산. 채널은 0~255, 투명도는 0~1.

export type Rgb = readonly [red: number, green: number, blue: number];
export type Rgba = readonly [red: number, green: number, blue: number, alpha: number];
export type ContrastThreshold = 3 | 4.5;

export const luminance = (color: Rgb): number => {
  const [red, green, blue] = color.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

export const contrastRatio = (one: Rgb, other: Rgb): number => {
  const a = luminance(one);
  const b = luminance(other);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/** 불투명한 아래 색에 위 색을 겹친다. 브라우저처럼 sRGB 값에서 섞는다. */
export const blend = ([red, green, blue, alpha]: Rgba, under: Rgb): Rgb => {
  const mix = (over: number, below: number) => over * alpha + below * (1 - alpha);
  return [mix(red, under[0]), mix(green, under[1]), mix(blue, under[2])];
};

/** 큰 글자(24px, 또는 굵기 700 이상의 18.66px)는 3, 나머지는 4.5. */
export const thresholdOf = (fontSizePx: number, fontWeight: number): ContrastThreshold =>
  fontSizePx >= 24 || (fontWeight >= 700 && fontSizePx >= 18.66) ? 3 : 4.5;

/** 4.49 가 4.5 로 보이지 않게 내린다. */
export const formatRatio = (ratio: number): string =>
  (Math.floor(ratio * 10 + 1e-9) / 10).toFixed(1);

export const isLow = (ratio: number, threshold: ContrastThreshold): boolean => ratio < threshold;
