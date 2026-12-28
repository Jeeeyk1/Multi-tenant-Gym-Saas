import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import { useWeighIn, useWeightLogs } from '../../hooks/fitness-plan';
import { NumberField, Notice, PrimaryButton, TextButton } from '../onboarding/controls';
import { formatWeight, parseWeight, toNumber } from '../../lib/units';
import { formatApiError } from '../../lib/format-error';
import { weightRangeError } from '../../lib/body-limit-errors';
import { FitnessDirection } from '../../constants/enums';
import type { FitnessPlan, WeighInResult } from '../../types';
import { SPACING } from '../../constants/theme';
import { Icon } from '../ui';
import { useIsLargeText } from '../../hooks/large-text';
import { MembershipReadOnlyNote } from '../membership/MembershipReadOnlyNote';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** One row on Home: current weight, progress to the goal, and the weekly weigh-in. */
export function WeightCard({
  plan,
  imperial,
  onGoalReached,
}: {
  plan: FitnessPlan | null;
  imperial: boolean;
  onGoalReached: () => void;
}) {
  const { theme } = useTheme();
  const C = theme.colors;
  const largeText = useIsLargeText();
  const insets = useSafeAreaInsets();
  const logsQ = useWeightLogs();
  const weighIn = useWeighIn();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [result, setResult] = useState<WeighInResult | null>(null);
  // Praise only a weigh-in that moved toward the goal; the plan is also recalculated after moving away from it.
  const [towardGoal, setTowardGoal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const unit = imperial ? 'lb' : 'kg';
  const show = (kg: number) => formatWeight(kg, unit);

  const logs = (logsQ.data ?? [])
    .map((l) => ({ kg: toNumber(l.weightKg), at: new Date(l.loggedAt).getTime() }))
    .filter((l): l is { kg: number; at: number } => l.kg !== null);
  const latest = logs[0] ?? null;
  const current = latest?.kg ?? plan?.weightKg ?? null;
  const target = plan?.targetWeightKg ?? null;
  const due = !latest || Date.now() - latest.at > WEEK_MS;
  // Past the goal in the plan's direction there's nothing left "to go".
  const pastGoal =
    target !== null &&
    current !== null &&
    ((plan?.direction === FitnessDirection.LOSS && current <= target) ||
      (plan?.direction === FitnessDirection.GAIN && current >= target));
  const weightText = current !== null ? `${show(current)} ${unit}` : 'No weight logged';
  const goalText =
    target === null || current === null
      ? null
      : pastGoal
        ? `Goal ${show(target)} ${unit} · reached`
        : `Goal ${show(target)} ${unit} · ${show(Math.abs(current - target))} ${unit} to go`;
  const typedKg = parseWeight(value, unit);
  const rangeError = weightRangeError(typedKg, unit);

  async function save() {
    const kg = typedKg;
    if (kg === null || rangeError) return;
    setError(null);
    try {
      const res = await weighIn.mutateAsync(kg);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTowardGoal(target !== null && current !== null && Math.abs(kg - target) < Math.abs(current - target));
      setResult(res);
      setOpen(false);
      setValue('');
    } catch (err) {
      setError(formatApiError(err, 'Could not save your weight.'));
    }
  }

  return (
    <View style={[styles.card, { backgroundColor: C.surface, borderColor: C.border }]}>
      <View style={largeText ? styles.stacked : styles.row}>
        <View style={largeText ? undefined : styles.summary} accessible accessibilityLabel={`Weight, ${weightText}${goalText ? `. ${goalText}` : ''}`}>
          <Text variant="bodyMed" style={{ color: C.text, fontFamily: 'Inter_600SemiBold' }}>
            {weightText}
          </Text>
          {goalText && (
            <Text variant="caption" style={{ color: C.textSecondary }}>
              {goalText}
            </Text>
          )}
        </View>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={due ? 'Time for your weekly weigh-in' : 'Log weight'}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
        >
          {due && <View style={[styles.dueDot, { backgroundColor: theme.accentText }]} />}
          <Text variant="label" style={[styles.actionLabel, { color: C.textSecondary }]}>
            {due ? 'Weekly weigh-in due' : 'Log weight'}
          </Text>
          <Icon name="chevron-forward" size={16} color={C.textMuted} />
        </Pressable>
      </View>

      {result?.goalReached ? (
        <Pressable
          onPress={onGoalReached}
          accessibilityRole="button"
          // Spelled out, so VoiceOver doesn't read the notice icon's glyph.
          accessibilityLabel="You reached your goal weight! Tap to set your next goal."
        >
          <Notice tone="info">You reached your goal weight! Tap to set your next goal.</Notice>
        </Pressable>
      ) : result?.planUpdated && result.plan ? (
        <Notice tone="info">
          {towardGoal
            ? `Nice progress! Your plan was updated to ${result.plan.targetKcal.toLocaleString()} kcal a day.`
            : `Your plan was updated to ${result.plan.targetKcal.toLocaleString()} kcal a day to match your new weight.`}
        </Notice>
      ) : null}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        {/* The transparent modal covers the status bar too: the top padding keeps a tall sheet below it. */}
        <KeyboardAvoidingView
          style={[styles.backdrop, { paddingTop: insets.top + SPACING.lg }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel="Close" />
          {/* Scrolls when the large text sizes and the keyboard leave less room than it needs, so Save stays reachable. */}
          <View style={[styles.sheet, { backgroundColor: C.background }]}>
            <ScrollView
              contentContainerStyle={[styles.sheetContent, { paddingBottom: insets.bottom + SPACING.lg }]}
              keyboardShouldPersistTaps="handled"
              bounces={false}
            >
              <Text variant="h2" style={{ color: C.text }}>
                Weigh-in
              </Text>
              <MembershipReadOnlyNote what="Logging your weight is" testID="membership-read-only-note-weigh-in" />
              <Text variant="caption" style={{ color: C.textSecondary }}>
                Same time of day each week gives the clearest trend — mornings are best.
              </Text>
              {/* A row, because NumberField is flex: 1 for side-by-side fields and collapses in this sheet's column. */}
              <View style={styles.fieldRow}>
                <NumberField label="Today's weight" value={value} onChange={setValue} suffix={unit} decimal error={rangeError} />
              </View>
              {error && <Notice tone="error">{error}</Notice>}
              <PrimaryButton label="Save" onPress={save} disabled={typedKg === null || rangeError !== null} loading={weighIn.isPending} />
              <TextButton label="Cancel" onPress={() => setOpen(false)} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

/** A limit in the member's unit, rounded inward to lb's 1 decimal so typing the number shown is accepted. */
const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: SPACING.sm, gap: SPACING.sm, marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  stacked: { gap: SPACING.xs },
  summary: { flex: 1, minWidth: 0 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, flexShrink: 0 },
  actionLabel: { flexShrink: 1 },
  dueDot: { width: 8, height: 8, borderRadius: 4 },
  fieldRow: { flexDirection: 'row' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '100%' },
  sheetContent: { padding: 20, gap: 12 },
});
