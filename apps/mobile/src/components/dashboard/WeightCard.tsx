import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line, Polyline } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Text } from '../Text';
import { useTheme } from '../../context/ThemeContext';
import { useWeighIn, useWeightLogs } from '../../hooks/fitness-plan';
import { NumberField, Notice, PrimaryButton, TextButton } from '../onboarding/controls';
import { formatWeight, kgToLb, parseWeight, toNumber } from '../../lib/units';
import { formatApiError } from '../../lib/format-error';
import { BODY_LIMITS } from '../../constants/body-limits';
import { FitnessDirection } from '../../constants/enums';
import type { FitnessPlan, WeighInResult } from '../../types';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const CHART_W = 120;
const CHART_H = 44;

function Sparkline({ values, target, color, targetColor }: { values: number[]; target: number | null; color: string; targetColor: string }) {
  if (values.length < 2) return null;
  const all = target !== null ? [...values, target] : values;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const y = (v: number) => CHART_H - 4 - ((v - min) / span) * (CHART_H - 8);
  const points = values.map((v, i) => `${(i / (values.length - 1)) * CHART_W},${y(v)}`).join(' ');
  return (
    <Svg width={CHART_W} height={CHART_H} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {target !== null && (
        <Line x1={0} x2={CHART_W} y1={y(target)} y2={y(target)} stroke={targetColor} strokeWidth={1} strokeDasharray="4 4" />
      )}
      <Polyline points={points} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

/** Current weight, trend toward the goal, and the weekly weigh-in. */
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
  const trend = logs.slice(0, 12).reverse().map((l) => l.kg);
  // Past the goal in the plan's direction there's nothing left "to go".
  const pastGoal =
    target !== null &&
    current !== null &&
    ((plan?.direction === FitnessDirection.LOSS && current <= target) ||
      (plan?.direction === FitnessDirection.GAIN && current >= target));
  const typedKg = parseWeight(value, unit);
  const [minKg, maxKg] = BODY_LIMITS.weightKg;
  const rangeError =
    typedKg !== null && (typedKg < minKg || typedKg > maxKg)
      ? `Enter a weight between ${limitLabel(minKg, unit, 'up')} and ${limitLabel(maxKg, unit, 'down')} ${unit}.`
      : null;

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
      <View style={styles.row}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" style={{ color: C.textSecondary }}>
            WEIGHT
          </Text>
          <Text variant="metric" style={{ color: C.text }}>
            {current !== null ? `${show(current)} ${unit}` : '—'}
          </Text>
          {target !== null && current !== null && (
            <Text variant="caption" style={{ color: C.textSecondary }}>
              {pastGoal
                ? `Goal ${show(target)} ${unit} · reached`
                : `Goal ${show(target)} ${unit} · ${show(Math.abs(current - target))} ${unit} to go`}
            </Text>
          )}
        </View>
        <Sparkline values={trend} target={target} color={theme.primary} targetColor={C.textMuted} />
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

      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={due ? 'Time for your weekly weigh-in' : 'Log weight'}
        style={({ pressed }) => [
          styles.weighBtn,
          { borderColor: due ? theme.primary : C.border, backgroundColor: due ? theme.primaryMuted : 'transparent' },
          pressed && { opacity: 0.85 },
        ]}
      >
        <Ionicons name="scale-outline" size={18} color={due ? theme.primary : C.textSecondary} />
        <Text variant="label" style={{ color: due ? theme.primary : C.textSecondary, fontFamily: 'Inter_600SemiBold' }}>
          {due ? 'Time for your weekly weigh-in' : 'Log weight'}
        </Text>
      </Pressable>

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} accessibilityLabel="Close" />
          <View style={[styles.sheet, { backgroundColor: C.background }]}>
            <Text variant="h2" style={{ color: C.text }}>
              Weigh-in
            </Text>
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
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

/** A limit in the member's unit, rounded inward to lb's 1 decimal so typing the number shown is accepted. */
function limitLabel(kg: number, unit: 'kg' | 'lb', round: 'up' | 'down'): string {
  if (unit === 'kg') return formatWeight(kg, unit);
  const tenths = kgToLb(kg) * 10;
  return String((round === 'up' ? Math.ceil(tenths) : Math.floor(tenths)) / 10);
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12, marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fieldRow: { flexDirection: 'row' },
  weighBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingVertical: 10,
  },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36, gap: 12 },
});
