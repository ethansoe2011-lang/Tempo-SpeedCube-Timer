export const DEFAULT_ACCENT = '#7bf1c4';

/** Accent colours offered on the settings page. */
export const ACCENT_PRESETS = [
  { name: 'Mint', value: '#7bf1c4' },
  { name: 'Sky', value: '#6ea8ff' },
  { name: 'Violet', value: '#b18cff' },
  { name: 'Rose', value: '#ff8fab' },
  { name: 'Amber', value: '#ffcb57' },
  { name: 'Lime', value: '#a8e05f' },
] as const;

const HEX = /^#[0-9a-f]{6}$/i;

export const isValidAccent = (value: string): boolean => HEX.test(value);

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

/** HSL of an accent colour, degrees and percentages. */
export function hexToHsl(hex: string): Hsl {
  const safe = isValidAccent(hex) ? hex : DEFAULT_ACCENT;
  const value = Number.parseInt(safe.slice(1), 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;

  if (delta === 0) return { h: 0, s: 0, l: l * 100 };

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;

  h *= 60;
  if (h < 0) h += 360;

  return { h, s: s * 100, l: l * 100 };
}

/**
 * Background and surface colours for the page, taken from the accent's hue at a
 * darkness that keeps white text readable, with `tint` (0-100) controlling strength.
 */
export function themeVars(accent: string, tint: number): Record<string, string> {
  const { h } = hexToHsl(accent);
  const t = Math.min(100, Math.max(0, tint)) / 100;
  const sat = 6 + t * 55;
  const hsl = (saturation: number, lightness: number) =>
    `hsl(${h.toFixed(0)} ${saturation.toFixed(1)}% ${lightness.toFixed(1)}%)`;
  const alphaLine = (alpha: number) =>
    `hsl(${h.toFixed(0)} ${(sat * 0.6).toFixed(1)}% 82% / ${alpha.toFixed(3)})`;

  return {
    // 0 keeps the near-black look; 100 is a clearly coloured page that still holds white text.
    '--bg': hsl(sat * 0.5, 3.8 + t * 9),
    '--surface': hsl(sat * 0.65, 6.4 + t * 11),
    '--surface-2': hsl(sat * 0.7, 8.2 + t * 12),
    '--surface-3': hsl(sat * 0.75, 11 + t * 13),
    '--line': alphaLine(0.06 + t * 0.07),
    '--line-2': alphaLine(0.1 + t * 0.1),
  };
}

/** "#7bf1c4" -> "rgba(123, 241, 196, 0.12)". Falls back to the default accent. */
export function hexToRgba(hex: string, alpha: number): string {
  const safe = isValidAccent(hex) ? hex : DEFAULT_ACCENT;
  const value = Number.parseInt(safe.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
