import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type IconName = keyof typeof Ionicons.glyphMap;

/** 16 next to small text, 20 in rows and buttons, 24 standalone. 32 and 48 only for hero and empty-state icons. */
export type IconSize = 16 | 20 | 24 | 32 | 48;

interface IconProps {
  name: IconName;
  color: string;
  size?: IconSize;
  /** The filled glyph, for the active tab and selected states only. Everything else draws the outline. */
  filled?: boolean;
  /** Exposes the icon to screen readers under this label, for an icon that carries meaning on its own. */
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
}

const OUTLINE = '-outline';

function glyphFor(name: IconName, filled: boolean): IconName {
  if (filled) {
    const solid = name.endsWith(OUTLINE) ? name.slice(0, -OUTLINE.length) : name;
    return solid in Ionicons.glyphMap ? (solid as IconName) : name;
  }
  const outline = `${name}${OUTLINE}`;
  return outline in Ionicons.glyphMap ? (outline as IconName) : name;
}

/**
 * The app's one icon (Ionicons underneath). Decorative by default: VoiceOver and TalkBack skip it,
 * since they would otherwise read the icon font's private-use character. Give an icon-only button
 * its accessibilityLabel on the Pressable, not here.
 */
export function Icon({ name, color, size = 20, filled = false, accessibilityLabel, style }: IconProps) {
  const glyph = glyphFor(name, filled);
  if (accessibilityLabel) {
    return (
      <Ionicons
        name={glyph}
        size={size}
        color={color}
        style={style}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
      />
    );
  }
  return (
    <Ionicons
      name={glyph}
      size={size}
      color={color}
      style={style}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}
