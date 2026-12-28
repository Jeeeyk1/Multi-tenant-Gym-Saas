import React, { useState, useEffect, useMemo } from 'react';
import { View, ScrollView, Pressable, StyleSheet, Modal, ActivityIndicator, Alert } from 'react-native';
import { Text } from '../../components/Text';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useIsLargeText } from '../../hooks/large-text';
import { useTheme } from '../../context/ThemeContext';
import { useWorkout } from '../../context/WorkoutContext';
import { useLogWorkoutSession } from '../../hooks/workouts';
import { Button, Icon, IconTile, ScreenHeader } from '../../components/ui';
import { healthKitService } from '../../services/healthkit.service';
import { SPACING, RADIUS, FONT, SHADOW_1, type ColorPalette } from '../../constants/theme';
import { onAccent } from '../../theme/accent';
import { WORKOUT_TYPES, DEFAULT_WORKOUT_ICON } from '../../constants/workout-types';
import { MembershipReadOnlyNote } from '../../components/membership/MembershipReadOnlyNote';
import { formatApiError, isRetryableError } from '../../lib/format-error';
import type { LogWorkoutSessionInput, WorkoutType } from '../../types';

/**
 * The elapsed time sits in a fixed 196 pt circle. At 44 pt it's already larger than body text at the biggest sizes,
 * so it doesn't grow further (an hour-long "1:08:13" just fits); its label grows to 1.6x.
 */
const TIMER_MAX_FONT_SCALE = 1;
const TIMER_LABEL_MAX_FONT_SCALE = 1.6;

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type Stage = 'select' | 'active' | 'summary';

interface SaveFailure {
  input: LogWorkoutSessionInput;
  message: string;
  retryable: boolean;
}

interface SessionSummary {
  workoutType: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  caloriesBurned: number | null;
  avgHeartRate: number | null;
}

export default function WorkoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(C, theme.onPrimary), [C, theme.onPrimary]);
  const largeText = useIsLargeText();
  const { activeSession, showIdlePrompt, startSession, endSession, confirmStillWorking } = useWorkout();

  const [stage, setStage] = useState<Stage>(activeSession ? 'active' : 'select');
  const [elapsed, setElapsed] = useState(0);
  const [isReadingHealth, setIsReadingHealth] = useState(false);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const logSession = useLogWorkoutSession();
  const isSaving = logSession.isPending;
  // The session is kept so a save that failed on the connection can be retried from the summary.
  const [saveFailure, setSaveFailure] = useState<SaveFailure | null>(null);

  async function saveSession(input: LogWorkoutSessionInput) {
    try {
      await logSession.mutateAsync(input);
      setSaveFailure(null);
    } catch (err) {
      const retryable = isRetryableError(err);
      setSaveFailure({
        input,
        retryable,
        // A refusal (e.g. an expired membership) says why; trying again won't help.
        message: retryable
          ? "Couldn't save your session. Check your connection and try again."
          : formatApiError(err, "Couldn't save your session."),
      });
    }
  }

  // Request HealthKit permissions once when the screen mounts (non-blocking)
  useEffect(() => {
    healthKitService.requestPermissions();
  }, []);

  // Keep stage in sync when context changes externally (restore on mount, auto-stop)
  useEffect(() => {
    if (activeSession && stage === 'select') setStage('active');
    if (!activeSession && stage === 'active') setStage('select');
  }, [activeSession]);

  // Live timer while in active stage
  useEffect(() => {
    if (stage !== 'active' || !activeSession) return;
    const tick = () =>
      setElapsed(Math.floor((Date.now() - new Date(activeSession.startedAt).getTime()) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [stage, activeSession]);

  async function handleStart(workoutType: WorkoutType) {
    if (!(await startSession(workoutType))) {
      Alert.alert('Workout in progress', 'Finish your current workout before starting a timed one.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open it', onPress: () => router.replace('/(member)/active-workout') },
      ]);
      return;
    }
    setStage('active');
  }

  async function handleStop() {
    const result = endSession();

    // Show summary immediately with nulls — HealthKit fills in data async
    setSummary({ ...result, caloriesBurned: null, avgHeartRate: null });
    setStage('summary');

    // Read HealthKit data for the session window, then save to API with full data
    setIsReadingHealth(true);
    let caloriesBurned: number | null = null;
    let avgHeartRate: number | null = null;

    if (healthKitService.isAvailable()) {
      const metrics = await healthKitService.readSessionMetrics(result.startedAt, result.endedAt);
      caloriesBurned = metrics.caloriesBurned;
      avgHeartRate = metrics.avgHeartRate;
      setSummary((prev) => prev ? { ...prev, caloriesBurned, avgHeartRate } : prev);
    }

    setIsReadingHealth(false);

    if (user?.gymId) {
      await saveSession({
        workoutType: result.workoutType,
        startedAt: result.startedAt,
        endedAt: result.endedAt,
        durationMinutes: result.durationMinutes,
        caloriesBurned: caloriesBurned ?? undefined,
        avgHeartRate: avgHeartRate ?? undefined,
      });
    }
  }

  // ─── SELECT ───────────────────────────────────────────────────────────
  if (stage === 'select') {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Start workout" onBack={() => router.back()} />

        <ScrollView contentContainerStyle={styles.selectContent} showsVerticalScrollIndicator={false}>
          <MembershipReadOnlyNote
            what="Logging workouts is"
            testID="membership-read-only-note-timer-workout"
            style={styles.readOnlyNote}
          />
          <Text style={styles.selectHeading}>What are you training today?</Text>
          <Text style={styles.selectSub}>Choose a type to begin your session</Text>

          <View style={styles.typeGrid}>
            {WORKOUT_TYPES.map(({ type, icon }) => (
              <Pressable
                key={type}
                style={({ pressed }) => [styles.typeCard, largeText && styles.typeCardFull, pressed && styles.typeCardPressed]}
                onPress={() => handleStart(type)}
                accessibilityRole="button"
                accessibilityLabel={type}
              >
                <IconTile icon={icon} />
                <Text style={styles.typeLabel}>{type}</Text>
                <Icon name="chevron-forward" size={16} color={C.textMuted} />
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </View>
    );
  }

  // ─── ACTIVE ───────────────────────────────────────────────────────────
  if (stage === 'active' && activeSession) {
    const typeInfo = WORKOUT_TYPES.find((t) => t.type === activeSession.workoutType);
    return (
      <View style={styles.container}>
        {/* Idle prompt */}
        <Modal visible={showIdlePrompt} transparent animationType="fade">
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <Icon name="alarm-outline" size={48} color={theme.accentText} style={styles.modalIcon} />
              <Text style={styles.modalTitle}>Still working out?</Text>
              <Text style={styles.modalBody}>
                You've been active a while. Are you still training?
              </Text>
              <Pressable
                style={[styles.modalPrimaryBtn, { backgroundColor: theme.primary }]}
                onPress={confirmStillWorking}
              >
                <Text style={styles.modalPrimaryBtnText}>Yes, keep going!</Text>
              </Pressable>
              <Pressable style={styles.modalGhostBtn} onPress={handleStop}>
                <Text style={styles.modalGhostBtnText}>Stop session</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        <View style={styles.activeWrapper}>
          <ScreenHeader title="In progress" onBack={() => router.back()} />

          {/* Type badge */}
          <View style={styles.typeBadge}>
            <Icon name={typeInfo?.icon ?? DEFAULT_WORKOUT_ICON} size={20} color={theme.accentText} />
            <Text style={styles.typeBadgeLabel}>{activeSession.workoutType}</Text>
          </View>

          {/* Timer ring */}
          <View style={[styles.timerRing, { backgroundColor: theme.primary }]}>
            <View style={styles.timerInner}>
              <Text style={styles.timerText} numberOfLines={1} maxFontSizeMultiplier={TIMER_MAX_FONT_SCALE}>
                {formatDuration(elapsed)}
              </Text>
              <Text style={styles.timerLabel} maxFontSizeMultiplier={TIMER_LABEL_MAX_FONT_SCALE}>
                elapsed
              </Text>
            </View>
          </View>

          <Text style={styles.startedAt}>
            Started at{' '}
            {new Date(activeSession.startedAt).toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </Text>

          <Pressable
            style={({ pressed }) => [styles.stopBtn, pressed && { opacity: 0.8 }]}
            onPress={handleStop}
            accessibilityRole="button"
            accessibilityLabel="End workout"
          >
            <Icon name="stop-circle" size={24} color={onAccent(C.error)} />
            <Text style={styles.stopBtnText}>End workout</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ─── SUMMARY ──────────────────────────────────────────────────────────
  if (stage === 'summary' && summary) {
    const typeInfo = WORKOUT_TYPES.find((t) => t.type === summary.workoutType);
    const startDate = new Date(summary.startedAt);
    const endDate = new Date(summary.endedAt);

    const statusText = isReadingHealth
      ? 'Reading health data…'
      : isSaving
      ? 'Saving your session…'
      : saveFailure
      ? saveFailure.message
      : 'Your session has been saved.';
    const failure = isSaving ? null : saveFailure;
    const failed = failure !== null;

    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={[styles.summaryContent, { paddingTop: insets.top + SPACING.lg }]} showsVerticalScrollIndicator={false}>
          <View style={styles.doneHeader}>
            <View style={[styles.doneCircle, { backgroundColor: failed ? C.warningBg : theme.primary }]}>
              <Icon name={failed ? 'cloud-offline-outline' : 'checkmark'} size={48} color={failed ? C.warning : theme.onPrimary} />
            </View>
            <Text style={styles.doneTitle} accessibilityRole="header">
              {failed ? 'Not saved yet' : 'Workout complete!'}
            </Text>
            <Text style={styles.doneSub} accessibilityLiveRegion="polite">
              {statusText}
            </Text>
            {(isReadingHealth || isSaving) && (
              <ActivityIndicator color={theme.accentText} size="small" style={{ marginTop: 6 }} />
            )}
            {failure?.retryable ? (
              <Button
                label="Try saving again"
                icon="refresh"
                size="compact"
                onPress={() => saveSession(failure.input)}
                style={{ marginTop: SPACING.md, alignSelf: 'center' }}
              />
            ) : null}
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Type</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                <Icon name={typeInfo?.icon ?? DEFAULT_WORKOUT_ICON} size={16} color={theme.accentText} />
                <Text style={styles.summaryValue}>{summary.workoutType}</Text>
              </View>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowBorder]}>
              <Text style={styles.summaryLabel}>Duration</Text>
              <Text style={[styles.summaryValue, { color: theme.accentText }]}>
                {summary.durationMinutes} min
              </Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowBorder]}>
              <Text style={styles.summaryLabel}>Started</Text>
              <Text style={styles.summaryValue}>
                {startDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
            <View style={[styles.summaryRow, styles.summaryRowBorder]}>
              <Text style={styles.summaryLabel}>Ended</Text>
              <Text style={styles.summaryValue}>
                {endDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>

            {/* HealthKit rows — shown only when data is available or still loading */}
            {(isReadingHealth || summary.caloriesBurned != null) && (
              <View style={[styles.summaryRow, styles.summaryRowBorder]}>
                <View style={styles.summaryLabelRow}>
                  <Text style={styles.summaryLabel}>Calories</Text>
                  <Text style={styles.hkBadge}>  Health</Text>
                </View>
                {isReadingHealth && summary.caloriesBurned == null ? (
                  <ActivityIndicator color={theme.accentText} size="small" />
                ) : (
                  <Text style={styles.summaryValue}>{summary.caloriesBurned} kcal</Text>
                )}
              </View>
            )}

            {(isReadingHealth || summary.avgHeartRate != null) && (
              <View style={[styles.summaryRow, styles.summaryRowBorder, styles.summaryRowLast]}>
                <View style={styles.summaryLabelRow}>
                  <Text style={styles.summaryLabel}>Avg heart rate</Text>
                  <Text style={styles.hkBadge}>  Health</Text>
                </View>
                {isReadingHealth && summary.avgHeartRate == null ? (
                  <ActivityIndicator color={theme.accentText} size="small" />
                ) : (
                  <Text style={styles.summaryValue}>{summary.avgHeartRate} bpm</Text>
                )}
              </View>
            )}

            {/* If HealthKit returned nothing and we're done, close out the card */}
            {!isReadingHealth && summary.caloriesBurned == null && summary.avgHeartRate == null && (
              <View style={styles.summaryRowLast} />
            )}
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: theme.primary, opacity: pressed ? 0.85 : 1 },
            ]}
            onPress={() => { setSummary(null); setStage('select'); }}
          >
            <Text style={styles.primaryBtnText}>Start another</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.ghostBtn, { opacity: pressed ? 0.7 : 1 }]}
            onPress={() => router.push('/(member)/workout-history')}
          >
            <Text style={styles.ghostBtnText}>View history</Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [styles.ghostBtn, { opacity: pressed ? 0.7 : 1 }]}
            onPress={() => router.back()}
          >
            <Text style={[styles.ghostBtnText, { color: C.textMuted }]}>Back to dashboard</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return null;
}

const makeStyles = (C: ColorPalette, onPrimary: string) => StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },

  // SELECT
  selectContent: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxl, paddingTop: SPACING.sm },
  readOnlyNote: { marginBottom: SPACING.md },
  selectHeading: { fontSize: 24, color: C.text, ...FONT.bold, marginBottom: SPACING.xs },
  selectSub: { fontSize: 14, color: C.textSecondary, ...FONT.regular, marginBottom: SPACING.xl },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  typeCard: {
    width: '47.5%',
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  // One column at the accessibility sizes, so type names don't break mid-word in half the width.
  typeCardFull: { width: '100%' },
  typeCardPressed: { opacity: 0.75 },
  typeLabel: { fontSize: 15, color: C.text, ...FONT.semibold },

  // ACTIVE
  activeWrapper: { flex: 1, alignItems: 'center' },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: C.surface,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    marginBottom: SPACING.xxl,
  },
  typeBadgeLabel: { fontSize: 14, color: C.textSecondary, ...FONT.medium },
  timerRing: {
    width: 220,
    height: 220,
    borderRadius: 110,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xl,
  },
  timerInner: {
    width: 196,
    height: 196,
    borderRadius: 98,
    backgroundColor: C.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerText: { fontSize: 44, color: C.text, ...FONT.display, letterSpacing: -1 },
  timerLabel: { fontSize: 13, color: C.textMuted, ...FONT.regular, marginTop: 4 },
  startedAt: { fontSize: 13, color: C.textMuted, ...FONT.regular, marginBottom: SPACING.xxl },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    borderWidth: 1.5,
    borderColor: C.error,
    backgroundColor: C.error,
    borderRadius: RADIUS.button,
    paddingVertical: 14,
    paddingHorizontal: SPACING.xl,
  },
  stopBtnText: { fontSize: 15, color: onAccent(C.error), ...FONT.semibold },

  // MODAL
  modalOverlay: {
    flex: 1,
    backgroundColor: C.background + 'B3',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  modalCard: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: SPACING.xl,
    width: '100%',
    alignItems: 'center',
    ...SHADOW_1,
  },
  modalIcon: { marginBottom: SPACING.sm },
  modalTitle: { fontSize: 20, color: C.text, ...FONT.bold, marginBottom: SPACING.xs },
  modalBody: {
    fontSize: 14,
    color: C.textSecondary,
    ...FONT.regular,
    textAlign: 'center',
    marginBottom: SPACING.xl,
    lineHeight: 22,
  },
  modalPrimaryBtn: {
    width: '100%',
    borderRadius: RADIUS.button,
    paddingVertical: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  modalPrimaryBtnText: { fontSize: 15, color: onPrimary, ...FONT.semibold },
  modalGhostBtn: { paddingVertical: 12 },
  modalGhostBtnText: { fontSize: 14, color: C.textMuted, ...FONT.medium },

  // SUMMARY
  summaryContent: { paddingHorizontal: SPACING.lg, paddingBottom: SPACING.xxl },
  doneHeader: { alignItems: 'center', marginBottom: SPACING.xl },
  doneCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.md,
  },
  doneTitle: { fontSize: 26, color: C.text, ...FONT.bold, marginBottom: SPACING.xs },
  doneSub: { fontSize: 14, color: C.textSecondary, ...FONT.regular },
  summaryCard: {
    backgroundColor: C.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: SPACING.xl,
    overflow: 'hidden',
  },
  // Wraps, so at the large text sizes the second item drops under the first instead of breaking words.
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: SPACING.sm,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 16,
  },
  summaryRowBorder: { borderTopWidth: 1, borderTopColor: C.border },
  summaryRowLast: { borderBottomWidth: 0 },
  summaryLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  summaryLabel: { fontSize: 14, color: C.textSecondary, ...FONT.regular },
  summaryValue: { flexShrink: 1, fontSize: 14, color: C.text, ...FONT.semibold },
  hkBadge: {
    fontSize: 10,
    color: C.error,
    ...FONT.semibold,
    backgroundColor: C.errorBg,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  primaryBtn: {
    borderRadius: RADIUS.button,
    paddingVertical: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  primaryBtnText: { fontSize: 15, color: onPrimary, ...FONT.semibold },
  ghostBtn: { paddingVertical: 12, alignItems: 'center' },
  ghostBtnText: { fontSize: 14, color: C.textSecondary, ...FONT.medium },
});
