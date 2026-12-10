const DARK_TEXT = '#0E1116';
const LIGHT_TEXT = '#FFFFFF';

// Accepts #RGB, #RGBA, #RRGGBB and #RRGGBBAA, with or without '#'. Alpha is ignored.
function hexToRgb(hex: string): [number, number, number] | null {
  let h = hex.trim().replace(/^#/, '');
  if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(h)) return null;
  if (h.length <= 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Dark or white text, whichever reads better on `accent`. For gradients, pass the first color. */
export function onAccent(accent: string): string {
  return contrastRatio(accent, DARK_TEXT) >= contrastRatio(accent, LIGHT_TEXT) ? DARK_TEXT : LIGHT_TEXT;
}

const MIN_TEXT_CONTRAST = 4.5;
const MIX_STEP = 0.05;

function mix(hex: string, toward: [number, number, number], amount: number): string {
  const rgb = hexToRgb(hex) ?? toward;
  return `#${rgb
    .map((v, i) => Math.round(v + (toward[i] - v) * amount).toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * The accent as text or a thin icon: darkened on light backgrounds, lightened on dark ones, just
 * enough to read at 4.5:1 on each of `backgrounds`. Any gym colour works; fills keep the raw accent.
 */
export function readableAccent(accent: string, backgrounds: string[]): string {
  const lightBackground = backgrounds.every((bg) => relativeLuminance(bg) > 0.5);
  const toward: [number, number, number] = lightBackground ? [0, 0, 0] : [255, 255, 255];
  for (let amount = 0; amount < 1; amount += MIX_STEP) {
    const candidate = mix(accent, toward, amount);
    if (backgrounds.every((bg) => contrastRatio(candidate, bg) >= MIN_TEXT_CONTRAST)) return candidate;
  }
  return lightBackground ? DARK_TEXT : LIGHT_TEXT;
}
