// INT-20261209-152451 — FR-6 hue↔hex 변환. 기본 S=75%·L=59% 에서 hue 266 → #8c48e5.

const clampByte = (value: number): number => Math.min(255, Math.max(0, Math.round(value)));

const toHexByte = (value: number): string => clampByte(value).toString(16).padStart(2, '0');

/** hue 를 0~360 미만으로 정규화한다(360 → 0, 음수 → +360 순환, NaN → 0). */
export const normalizeHue = (hue: number): number => {
  if (!Number.isFinite(hue)) {
    return 0;
  }
  return ((hue % 360) + 360) % 360;
};

/** HSL(hue, saturation%, lightness%) → '#rrggbb'(소문자). */
export const hueToHex = (hue: number, saturation = 75, lightness = 59): string => {
  const normalized = normalizeHue(hue);
  const sat = Math.min(100, Math.max(0, saturation)) / 100;
  const light = Math.min(100, Math.max(0, lightness)) / 100;
  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const secondary = chroma * (1 - Math.abs(((normalized / 60) % 2) - 1));
  const offset = light - chroma / 2;

  let red = 0;
  let green = 0;
  let blue = 0;
  if (normalized < 60) {
    red = chroma;
    green = secondary;
  } else if (normalized < 120) {
    red = secondary;
    green = chroma;
  } else if (normalized < 180) {
    green = chroma;
    blue = secondary;
  } else if (normalized < 240) {
    green = secondary;
    blue = chroma;
  } else if (normalized < 300) {
    red = secondary;
    blue = chroma;
  } else {
    red = chroma;
    blue = secondary;
  }

  return `#${toHexByte((red + offset) * 255)}${toHexByte((green + offset) * 255)}${toHexByte(
    (blue + offset) * 255,
  )}`;
};

const parseHexChannel = (hex: string, index: number): number | null => {
  const pair = hex.slice(index, index + 2);
  return /^[0-9a-f]{2}$/.test(pair) ? Number.parseInt(pair, 16) : null;
};

/** '#rgb'/'#rrggbb' → hue(0~360, 소수 반올림). 형식이 아니면 null. */
export const hexToHue = (hex: string): number | null => {
  const normalized = hex.trim().toLowerCase();
  const body = normalized.startsWith('#') ? normalized.slice(1) : normalized;
  const expanded =
    body.length === 3
      ? body
          .split('')
          .map((char) => `${char}${char}`)
          .join('')
      : body;
  if (expanded.length !== 6 || !/^[0-9a-f]{6}$/.test(expanded)) {
    return null;
  }
  const red = parseHexChannel(expanded, 0);
  const green = parseHexChannel(expanded, 2);
  const blue = parseHexChannel(expanded, 4);
  if (red === null || green === null || blue === null) {
    return null;
  }
  const r = red / 255;
  const g = green / 255;
  const b = blue / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  if (chroma === 0) {
    return 0;
  }
  const secondary = (value: number): number => (value - min) / chroma;
  let hue: number;
  if (max === r) {
    hue = secondary(g) - secondary(b);
  } else if (max === g) {
    hue = 2 + secondary(b) - secondary(r);
  } else {
    hue = 4 + secondary(r) - secondary(g);
  }
  return Math.round(normalizeHue(hue * 60));
};
