import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { todaysPlanDay, useLatestWorkoutPlan } from '../../hooks/ai-workout-plan';
import { useWorkoutRoutines } from '../../hooks/workouts';
import { routineSummary } from '../../lib/exercise-format';
import { Text } from '../Text';
import { PressableScale, Sheet, Skeleton } from '../ui';
import { useStartWorkout } from './useStartWorkout';

const AI_OPTION = 'ai';
const EMPTY_OPTION = 'empty';

interface StartWorkoutSheetProps {
  visible: boolean;
  onClose: () => void;
}

interface OptionProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  styles: ReturnType<typeof makeStyles>;
}

function Option({ icon, title, subtitle, onPress, disabled, busy, styles }: OptionProps) {
  const { theme } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || busy}
      style={[styles.option, disabled && styles.dimmed]}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(busy) }}
    >
      <View style={[styles.optionIcon, { backgroundColor: theme.primaryMuted }]}>
        <Ionicons name={icon} size={20} color={theme.primary} />
      </View>
      <View style={styles.optionBody}>
        <Text style={styles.optionTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" style={styles.optionSubtitle} numberOfLines={2}>
          {subtitle}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={theme.primary} />
      ) : (
        <Ionicons name="play" size={18} color={disabled ? theme.colors.textMuted : theme.primary} />
      )}
    </PressableScale>
  );
}

/** "Start workout" on Train: a saved workout, today's AI plan, an empty workout, or timer only. */
export function StartWorkoutSheet({ visible, onClose }: StartWorkoutSheetProps) {
  const router = useRouter();
  const { theme } = useTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const routinesQ = useWorkoutRoutines();
  const planQ = useLatestWorkoutPlan();
  const { startRoutine, startAiDay, startEmpty, startTimer, isPreparing, isReady } = useStartWorkout({
    onNavigate: onClose,
  });
  const unavailable = isPreparing || !isReady;

  const today = todaysPlanDay(planQ.data?.plan);
  const aiSubtitle = planQ.isLoading
    ? 'Loading your plan…'
    : today
      ? `${today.focus} · ${today.totalDurationMin} min`
      : planQ.data
        ? 'No workout planned for today'
        : 'Generate a weekly plan in AI coach first';
  const routines = routinesQ.data ?? [];
  // Which option is loading (resolving the AI day, or last time's sets), for its spinner.
  const [pendingId, setPendingId] = useState<string | null>(null);
  const isBusy = (id: string) => isPreparing && pendingId === id;

  return (
    <Sheet visible={visible} onClose={onClose} title="Start workout">
      <View style={styles.list}>
        <Option
          icon="sparkles-outline"
          title="Today's plan"
          subtitle={aiSubtitle}
          onPress={() => {
            if (!today) return;
            setPendingId(AI_OPTION);
            startAiDay(today);
          }}
          disabled={!today || unavailable}
          busy={isBusy(AI_OPTION)}
          styles={styles}
        />
        <Option
          icon="add-circle-outline"
          title="Empty workout"
          subtitle="Add exercises as you go"
          onPress={() => {
            setPendingId(EMPTY_OPTION);
            startEmpty();
          }}
          disabled={unavailable}
          busy={isBusy(EMPTY_OPTION)}
          styles={styles}
        />
        <Option
          icon="stopwatch-outline"
          title="Timer only"
          subtitle="Cardio, yoga and other timed sessions"
          onPress={startTimer}
          disabled={unavailable}
          styles={styles}
        />
      </View>

      <Text variant="label" style={styles.sectionLabel} accessibilityRole="header">
        My workouts
      </Text>
      {routinesQ.isLoading ? (
        <View style={styles.list}>
          <Skeleton height={64} radius={RADIUS.xl} />
          <Skeleton height={64} radius={RADIUS.xl} />
        </View>
      ) : routines.length === 0 ? (
        <PressableScale
          onPress={() => {
            onClose();
            router.push('/(member)/routines/new');
          }}
          style={styles.createLink}
          accessibilityRole="button"
        >
          <Text variant="label" style={{ color: theme.colors.textMuted }}>
            Save the exercises you repeat, then start them here.
          </Text>
          <Text style={[styles.createText, { color: theme.primary }]}>Create a workout</Text>
        </PressableScale>
      ) : (
        <View style={styles.list}>
          {routines.map((routine) => (
            <Option
              key={routine.id}
              icon="barbell"
              title={routine.name}
              subtitle={routineSummary(routine)}
              onPress={() => {
                setPendingId(routine.id);
                startRoutine(routine);
              }}
              disabled={unavailable}
              busy={isBusy(routine.id)}
              styles={styles}
            />
          ))}
        </View>
      )}
    </Sheet>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    list: { gap: SPACING.sm },
    option: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      minHeight: 64,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
      borderRadius: RADIUS.xl,
      backgroundColor: C.background,
    },
    dimmed: { opacity: 0.5 },
    optionIcon: { width: 40, height: 40, borderRadius: RADIUS.md, alignItems: 'center', justifyContent: 'center' },
    optionBody: { flex: 1, minWidth: 0 },
    optionTitle: { fontSize: 15, color: C.text, ...FONT.semibold },
    optionSubtitle: { color: C.textSecondary, marginTop: 2 },
    sectionLabel: { color: C.textMuted, marginTop: SPACING.sm },
    createLink: { gap: SPACING.xs, padding: SPACING.md, borderRadius: RADIUS.xl, backgroundColor: C.background },
    createText: { fontSize: 15, ...FONT.semibold },
  });
}
