import type { TextStyle } from 'react-native';

// Two-font system: Manrope for headings and large numbers, Inter for body/UI/labels.
// Mirrors the equivalent scale in apps/web (tailwind.config.ts fontSize) and the
// weight mapping in constants/theme.ts's `FONT` (used by existing StyleSheet objects).
export const fonts = {
  headingMedium: 'Manrope_500Medium',
  headingBold: 'Manrope_700Bold',
  headingExtra: 'Manrope_800ExtraBold',
  bodyRegular: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
} as const;

/**
 * Line height for a font size: 1.4x for body sizes, easing to 1.2x for titles and big numbers, so a
 * size that is larger than the variant's line height never gets its top clipped (UX-002).
 */
export function lineHeightFor(fontSize: number): number {
  const ratio = Math.min(1.4, Math.max(1.2, 1.4 - (fontSize - 12) * 0.0125));
  return Math.round(fontSize * ratio);
}

export const type: Record<string, TextStyle> = {
  display: { fontFamily: fonts.headingExtra, fontSize: 30, lineHeight: 34, letterSpacing: -0.6 },
  h1: { fontFamily: fonts.headingExtra, fontSize: 26, lineHeight: 31, letterSpacing: -0.5 },
  h2: { fontFamily: fonts.headingBold, fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  h3: { fontFamily: fonts.headingBold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: fonts.bodyRegular, fontSize: 15, lineHeight: 24 },
  bodyMed: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 24 },
  label: { fontFamily: fonts.bodyMedium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.bodyRegular, fontSize: 12, lineHeight: 16 },
  metric: { fontFamily: fonts.headingExtra, fontSize: 24, lineHeight: 28, fontVariant: ['tabular-nums'] },
};

/**
 * The app's one text-size rule: text grows with the system text size up to MAX_SCALED_FONT_SIZE points, and every
 * text can still grow at least MIN_TEXT_GROWTH times (about iOS's first accessibility size). At the largest sizes
 * iOS scales text up to 3.57x, so a 21 pt title word like "Leaderboard" would be wider than the screen and break
 * mid-word whatever the layout; at 34 pt the longest words in the app fit their column. The default size and the
 * regular sizes are unchanged, and only the accessibility sizes reach the cap.
 */
export const MAX_SCALED_FONT_SIZE = 34;
const MIN_TEXT_GROWTH = 1.6;
const DEFAULT_FONT_SIZE = 15;

/**
 * `maxFontSizeMultiplier` for text of this size under the rule above. With a `lineHeight` it's rounded down so the
 * capped line height is a whole number of points: an unlimited-lines text is laid out in a box exactly its measured
 * height, and with a fractional line height (12 pt text with a 16 pt line height capped at 2.83x is 45.33 pt) the
 * rounded box can come out a hair short, so iOS drops the last line and clips the one before it (BUG-0220).
 */
export function maxFontScaleFor(fontSize: number | undefined, lineHeight?: number): number {
  const scale = Math.max(MIN_TEXT_GROWTH, MAX_SCALED_FONT_SIZE / (fontSize ?? DEFAULT_FONT_SIZE));
  return lineHeight ? Math.floor(lineHeight * scale) / lineHeight : scale;
}

/**
 * Largest text scale for initials inside a fixed avatar circle. The full name sits beside the avatar at full
 * size, so capping the initials loses nothing and keeps them inside the circle at accessibility sizes.
 */
export const AVATAR_INITIALS_MAX_FONT_SCALE = 1.5;
