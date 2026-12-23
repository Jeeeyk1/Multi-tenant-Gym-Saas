import React from 'react';
import { StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { useIsLargeText } from '../../hooks/large-text';
import { Text } from '../Text';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';

const TILE_SIZE = 40;

/** The 40 pt rounded tile that leads a row: the gym's tint with the accent glyph. */
export function IconTile({ icon }: { icon: IconName }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: theme.primaryMuted }]}>
      <Icon name={icon} size={20} color={theme.accentText} />
    </View>
  );
}

type ListRowProps = Omit<PressableProps, 'style' | 'children'> & {
  icon: IconName;
  title: string;
  subtitle?: string;
  /** Shown before the chevron, e.g. a duration or a Start button. */
  trailing?: React.ReactNode;
  /** False when `trailing` is the row's own action, like a Start button. */
  chevron?: boolean;
  /** A standalone card with its own surface and border; without it the row sits inside a grouped card. */
  card?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A tappable row: icon tile, title and subtitle, then `trailing` and a chevron. */
export function ListRow({ icon, title, subtitle, trailing, chevron = true, card = false, style, ...pressable }: ListRowProps) {
  const { theme } = useTheme();
  const C = theme.colors;
  // At the accessibility sizes one line holds a word or two, so titles and subtitles wrap in full and `trailing`
  // moves under them, leaving the text the full width.
  const largeText = useIsLargeText();
  return (
    <PressableScale
      accessibilityRole="button"
      {...pressable}
      style={[styles.row, card && [styles.card, { backgroundColor: C.surface, borderColor: C.border }], style]}
    >
      <IconTile icon={icon} />
      <View style={styles.body}>
        <Text style={[styles.title, { color: C.text }]} numberOfLines={largeText ? undefined : 1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" style={{ color: C.textSecondary }} numberOfLines={largeText ? undefined : 2}>
            {subtitle}
          </Text>
        ) : null}
        {largeText && trailing ? <View style={styles.trailingStacked}>{trailing}</View> : null}
      </View>
      {largeText ? null : trailing}
      {chevron ? <Icon name="chevron-forward" size={20} color={C.textMuted} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  tile: { width: TILE_SIZE, height: TILE_SIZE, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 4,
    minHeight: 64,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
  },
  card: { borderRadius: RADIUS.xl, borderWidth: 1 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  trailingStacked: { alignSelf: 'flex-start', marginTop: SPACING.xs },
  title: { fontSize: 15, ...FONT.semibold },
});
