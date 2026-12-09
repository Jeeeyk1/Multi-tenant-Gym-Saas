import React, { useMemo } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { useDeloadWeeks, useMarkDeloadWeek, useUnmarkDeloadWeek } from '../../hooks/workouts';
import { deloadCard, deloadErrorMessage } from '../../lib/deload';
import { haptic } from '../../lib/haptics';
import { Text } from '../Text';
import { Button, useToast } from '../ui';

/**
 * Deload week on Train: mark this or last week as a lighter week, which pauses the overload streak. Quiet by design;
 * it shows nothing while loading or if it can't load, since it's never urgent.
 */
export function DeloadWeekCard() {
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const toast = useToast();
  const deloadQ = useDeloadWeeks();
  const mark = useMarkDeloadWeek();
  const unmark = useUnmarkDeloadWeek();
  const busy = mark.isPending || unmark.isPending;

  if (!deloadQ.data) return null;
  const view = deloadQ.data;
  const card = deloadCard(view);

  // Idempotent: the hook skips the request if this week is no longer marked or a request is running, so the
  // card's Undo and the toast's can't both fire.
  const undo = (weekStart: string) =>
    unmark.mutate(weekStart, {
      onSuccess: (result) => {
        if (result) toast.show('Deload week removed');
      },
      onError: (err) => toast.show(deloadErrorMessage(err, "Couldn't change your deload week."), { tone: 'error' }),
    });

  const markWeek = (weekStart: string) =>
    mark.mutate(weekStart, {
      onSuccess: () => {
        haptic.success();
        if (weekStart === view.currentWeek) {
          toast.show('This week is a deload week', { action: { label: 'Undo', onPress: () => undo(weekStart) } });
        } else {
          toast.show('Last week is marked as a deload week');
        }
      },
      onError: (err) => toast.show(deloadErrorMessage(err, "Couldn't mark the deload week."), { tone: 'error' }),
    });

  // Last week can't be unmarked afterwards, so it asks first.
  const onAction = (weekStart: string) => {
    if (weekStart === view.currentWeek) {
      markWeek(weekStart);
      return;
    }
    Alert.alert('Mark last week as a deload week?', "Only this week's deload can be undone later.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Mark it', onPress: () => markWeek(weekStart) },
    ]);
  };

  return (
    <View style={styles.card} accessible={card.kind === 'unavailable'} accessibilityLabel={`${card.title}. ${card.detail}`}>
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: theme.primaryMuted }]}>
          <Ionicons name="leaf-outline" size={18} color={theme.primary} />
        </View>
        <View style={styles.body}>
          <Text style={[styles.title, { color: C.text }]}>{card.title}</Text>
          <Text variant="caption" style={{ color: C.textMuted }}>
            {card.detail}
          </Text>
        </View>
        {card.kind === 'thisWeek' ? (
          <Button
            label="Undo"
            variant="ghost"
            size="compact"
            onPress={() => undo(card.weekStart)}
            disabled={busy}
            status={unmark.isPending ? 'loading' : 'idle'}
            accessibilityHint="Removes this week's deload"
          />
        ) : null}
      </View>
      {card.kind === 'available' ? (
        <View style={styles.actions}>
          {card.actions.map((action) => (
            <Button
              key={action.weekStart}
              label={action.label}
              variant="secondary"
              size="compact"
              onPress={() => onAction(action.weekStart)}
              disabled={busy}
              status={mark.isPending && mark.variables === action.weekStart ? 'loading' : 'idle'}
              style={styles.action}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    card: {
      gap: SPACING.sm,
      padding: SPACING.md,
      marginBottom: SPACING.lg,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm + 4 },
    icon: { width: 36, height: 36, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
    body: { flex: 1, minWidth: 0, gap: 2 },
    title: { fontSize: 14, ...FONT.semibold },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
    action: { flexGrow: 1 },
  });
}
