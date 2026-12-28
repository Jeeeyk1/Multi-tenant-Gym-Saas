import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import type { DailyNutrition } from '../../types';
import { ProgressRing } from './ProgressRing';
import { Icon } from '../ui';
import { useIsLargeText } from '../../hooks/large-text';

const RING_SIZE = 112;
const RING_STROKE = 10;

function MacroBar({ label, eaten, target, color }: { label: string; eaten: number; target: number; color: string }) {
  const { theme } = useTheme();
  const pct = target > 0 ? Math.min(eaten / target, 1) : 0;
  return (
    <View style={styles.macro}>
      <View style={styles.macroHead}>
        <Text variant="caption" style={{ color: theme.colors.textSecondary }}>
          {label}
        </Text>
        <Text variant="caption" style={{ color: theme.colors.text, fontFamily: 'Inter_600SemiBold' }}>
          {eaten}/{target} g
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: theme.colors.border }]}>
        <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

/** Today's calories and macros against the plan. */
export function TodayCard({
  data,
  title = 'Today',
  onPress,
  action,
}: {
  data: DailyNutrition;
  /** e.g. "Yesterday" when showing another day. */
  title?: string;
  onPress?: () => void;
  /** A button under the summary (e.g. "Log a meal"), kept outside the tappable area so screen readers reach it. */
  action?: ReactNode;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const largeText = useIsLargeText();
  const targets = data.targets!;
  const left = targets.kcal - data.eaten.kcal;
  const over = left < 0;

  const label = `${title}: ${data.eaten.kcal.toLocaleString()} of ${targets.kcal.toLocaleString()} calories eaten`;
  // At the accessibility sizes the number can't fit inside the ring, so it sits under it.
  const kcalLeft = (
    <View style={styles.kcalLeft}>
      <Text variant="metric" style={{ color: C.text, fontSize: 22 }}>
        {Math.abs(left).toLocaleString()}
      </Text>
      <Text variant="caption" style={{ color: over ? C.warning : C.textSecondary }}>
        {over ? 'kcal over' : 'kcal left'}
      </Text>
    </View>
  );
  const body = (
    <>
      <View style={styles.header}>
        <Text variant="h3" style={{ color: C.text, flex: 1 }}>
          {title}
        </Text>
        {onPress && <Icon name="chevron-forward" size={20} color={C.textMuted} />}
      </View>
      <View style={largeText ? styles.stacked : styles.row}>
        <ProgressRing
          size={RING_SIZE}
          stroke={RING_STROKE}
          progress={targets.kcal > 0 ? data.eaten.kcal / targets.kcal : 0}
          color={theme.primary}
          overColor={C.warning}
          trackColor={C.border}
        >
          {!largeText && kcalLeft}
        </ProgressRing>
        {largeText && kcalLeft}
        <View style={[styles.macros, largeText && styles.macrosStacked]}>
          <MacroBar label="Protein" eaten={data.eaten.proteinG} target={targets.proteinG} color={theme.primary} />
          <MacroBar label="Carbs" eaten={data.eaten.carbsG} target={targets.carbsG} color={C.macroCarbs} />
          <MacroBar label="Fat" eaten={data.eaten.fatG} target={targets.fatG} color={C.warning} />
        </View>
      </View>
    </>
  );

  // A plain View when not tappable, so screen readers don't announce it as disabled. The action (e.g. Nutrition's
  // "Change targets") still shows under it, outside the grouped summary so it stays its own button.
  if (!onPress) {
    const plain = (
      <View
        style={action ? styles.inner : [styles.card, { backgroundColor: C.surface, borderColor: C.border }]}
        accessible
        accessibilityLabel={label}
      >
        {body}
      </View>
    );
    if (!action) return plain;
    return (
      <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border }]}>
        {plain}
        {action}
      </View>
    );
  }
  const summary = (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        action ? styles.inner : [styles.card, { backgroundColor: C.surface, borderColor: C.border }],
        pressed && { opacity: 0.9 },
      ]}
    >
      {body}
    </Pressable>
  );
  if (!action) return summary;
  return (
    <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border }]}>
      {summary}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12, marginBottom: 16 },
  inner: { gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stacked: { alignItems: 'center', gap: 12 },
  kcalLeft: { alignItems: 'center' },
  macros: { flex: 1, gap: 10 },
  macrosStacked: { flex: 0, alignSelf: 'stretch' },
  macro: { gap: 4 },
  // The amount drops under its label when both don't fit on one line.
  macroHead: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 8 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
});
