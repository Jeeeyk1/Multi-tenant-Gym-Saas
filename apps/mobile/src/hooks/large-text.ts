import { useWindowDimensions } from 'react-native';

/** iOS's first accessibility text size (AX1) is about 1.65x; the larger "regular" sizes stay below 1.4x. */
export const ACCESSIBILITY_FONT_SCALE = 1.6;

/** True at the accessibility text sizes, where layouts stack or scroll instead of sitting side by side. */
export function useIsLargeText(): boolean {
  const { fontScale } = useWindowDimensions();
  return fontScale >= ACCESSIBILITY_FONT_SCALE;
}
