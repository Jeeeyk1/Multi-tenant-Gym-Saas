/** Distinct emoji one person can put on one message. */
export const MAX_REACTIONS_PER_USER_PER_MESSAGE = 6;

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const PICTOGRAPH = /\p{Extended_Pictographic}/u;
const FLAG = /^\p{Regional_Indicator}{2}$/u;
const KEYCAP = /^[0-9#*]️?⃣$/u;

/**
 * True for exactly one emoji: one grapheme (so skin tones, ZWJ families and flags count as one) that is a
 * pictograph, a flag or a keycap. Plain text, several emoji or an emoji with text attached are refused.
 */
export function isSingleEmoji(value: string): boolean {
  const segments = [...graphemes.segment(value)];
  if (segments.length !== 1) return false;
  return PICTOGRAPH.test(value) || FLAG.test(value) || KEYCAP.test(value);
}
