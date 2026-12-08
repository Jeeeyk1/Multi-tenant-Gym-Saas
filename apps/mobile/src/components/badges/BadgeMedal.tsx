import type { ComponentProps, ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { BadgeCategory, BadgeRarity, type BadgeTier } from '../../constants/enums';
import { BADGE_COLORS } from '../../constants/theme';
import { ANIMATE_MIN_SIZE, AURA_OVERFLOW, RarityAura } from './RarityAura';

type IconName = ComponentProps<typeof Ionicons>['name'];

// How far legendary flames reach above the medal, as a share of its size (see RarityAura).
const FLAME_HEADROOM = 0.3;
const LEGENDARY_ROOM_ABOVE = Math.max(FLAME_HEADROOM, AURA_OVERFLOW);

// Category shapes on a 100×100 grid: Consistency = weight plate, Loyalty = shield,
// Strength = hex plate.
const OUTER: Record<BadgeCategory, string> = {
  [BadgeCategory.CONSISTENCY]: '',
  [BadgeCategory.LOYALTY]: 'M50 4l40 13v28c0 25-17 42-40 51C27 87 10 70 10 45V17z',
  [BadgeCategory.STRENGTH]: 'M50 4l40 23v46L50 96 10 73V27z',
};
const INNER: Record<BadgeCategory, string> = {
  [BadgeCategory.CONSISTENCY]: '',
  [BadgeCategory.LOYALTY]: 'M50 16l29 9.5v20c0 18-12 30.5-29 37.5C33 76 21 63.5 21 45.5v-20z',
  [BadgeCategory.STRENGTH]: 'M50 17l29 16.5v33L50 83 21 66.5v-33z',
};

function isIonicon(name: string): name is IconName {
  return name in Ionicons.glyphMap;
}

/** The room `alignWithRare` reserves around a medal; also for a placeholder in the same row as medals. */
export function rareMedalRoom(size: number) {
  if (size < ANIMATE_MIN_SIZE) return { marginTop: 0, marginBottom: 0 };
  return { marginTop: size * LEGENDARY_ROOM_ABOVE, marginBottom: size * AURA_OVERFLOW };
}

/**
 * A badge drawn as a gym plate: its shape shows the category, its rim the tier, and
 * the centre the badge's own icon and colour. Locked badges are greyed out.
 * Decorative: hidden from screen readers, since it always sits next to the badge's name or inside a labelled control.
 */
export function BadgeMedal({
  category,
  tier,
  color,
  icon,
  size = 48,
  locked = false,
  rarity = null,
  alignWithRare = false,
  children,
}: {
  category: BadgeCategory;
  tier: BadgeTier | null;
  color: string;
  icon: string;
  size?: number;
  locked?: boolean;
  /** Rare badges glow; legendary ones burn. Never shown while locked. */
  rarity?: BadgeRarity | null;
  /**
   * Reserves a glowing legendary medal's room above and below even when this one doesn't glow, so the labels in a row
   * or grid of medals line up.
   */
  alignWithRare?: boolean;
  /** Drawn over the medal, positioned against its own box (not the space reserved for the aura and flames). */
  children?: ReactNode;
}) {
  const rim = locked ? BADGE_COLORS.LOCKED : BADGE_COLORS[tier ?? 'IRON'];
  const face = locked ? BADGE_COLORS.LOCKED_FACE : color;
  const glyph: IconName = isIonicon(icon) ? icon : 'ribbon';
  // The shield's face sits higher than the plate's and hex's.
  const glyphOffset = category === BadgeCategory.LOYALTY ? -size * 0.04 : 0;
  // Small medals sit inline in rows, so only larger ones reserve room for what's drawn outside them: the glow on
  // every side, and legendary flames above. Keeps both off the text around the medal.
  const glowing = rarity !== null && !locked && size >= ANIMATE_MIN_SIZE;
  const room = alignWithRare
    ? rareMedalRoom(size)
    : glowing
      ? {
          marginTop: size * (rarity === BadgeRarity.LEGENDARY ? LEGENDARY_ROOM_ABOVE : AURA_OVERFLOW),
          marginBottom: size * AURA_OVERFLOW,
        }
      : null;

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        ...room,
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {rarity && !locked && <RarityAura rarity={rarity} size={size} />}
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        {category === BadgeCategory.CONSISTENCY ? (
          <>
            <Circle cx={50} cy={50} r={46} fill={rim} />
            {Array.from({ length: 8 }, (_, i) => (
              <Rect key={i} x={48.5} y={5} width={3} height={6} rx={1} fill="rgba(0,0,0,0.28)" rotation={i * 45} origin="50, 50" />
            ))}
            <Circle cx={50} cy={50} r={34} fill={face} stroke="rgba(255,255,255,0.18)" strokeWidth={2} />
          </>
        ) : (
          <>
            <Path d={OUTER[category]} fill={rim} />
            <Path d={INNER[category]} fill={face} stroke="rgba(255,255,255,0.18)" strokeWidth={2} />
          </>
        )}
      </Svg>
      <Ionicons
        name={locked ? 'lock-closed' : glyph}
        size={size * (locked ? 0.3 : 0.36)}
        color={locked ? BADGE_COLORS.LOCKED_GLYPH : BADGE_COLORS.GLYPH}
        style={{ transform: [{ translateY: glyphOffset }] }}
      />
      {children}
    </View>
  );
}
