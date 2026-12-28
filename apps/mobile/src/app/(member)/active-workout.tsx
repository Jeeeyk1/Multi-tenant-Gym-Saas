import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, StyleSheet, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import {
  useActiveWorkoutActions,
  useActiveWorkoutState,
  useActiveWorkoutSummary,
} from '../../context/ActiveWorkoutContext';
import { UnitSystem } from '../../constants/enums';
import { WORKOUT_LIMITS } from '../../constants/workout-limits';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { useIsLargeText } from '../../hooks/large-text';
import { useMyProfile } from '../../hooks/members';
import { useLastSets } from '../../hooks/workouts';
import { haptic } from '../../lib/haptics';
import { formatOverloadGain } from '../../lib/exercise-format';
import { setWorkoutScreenFocused } from '../../lib/rest-timer-notification';
import type { WeightUnit } from '../../lib/units';
import { Text } from '../../components/Text';
import { ElapsedTime } from '../../components/checkin/ElapsedTime';
import { Button, EmptyState, Icon, PressableScale, ScreenHeader, Sheet, Skeleton } from '../../components/ui';
import { ActiveExerciseCard } from '../../components/workout/ActiveExerciseCard';
import { ExerciseOptionsSheet } from '../../components/workout/ExerciseOptionsSheet';
import { ExercisePicker } from '../../components/workout/ExercisePicker';
import { RestTimerBar } from '../../components/workout/RestTimerBar';
import { OverloadCelebration, type Celebration } from '../../components/workout/OverloadCelebration';
import { RoutineDragHandle } from '../../components/workout/RoutineExerciseRow';
import { SortableList, useSortableScroll } from '../../components/workout/SortableList';
import { WorkoutSummary } from '../../components/workout/WorkoutSummary';
import { MembershipReadOnlyNote } from '../../components/membership/MembershipReadOnlyNote';
import {
  activeWorkoutReducer,
  celebrationFor,
  currentExerciseKey,
  doneSetCount,
  finishedWeightCount,
  openSetCount,
  setAmount,
  toSessionInput,
  workoutTitle,
  workoutTotals,
  type ActiveExercise,
  type ActiveWorkout,
  type SetPatch,
} from '../../components/workout/active-workout';
import type { LibraryExercise } from '../../types';

const KEEP_AWAKE_TAG = 'active-workout';
const SKELETON_CARDS = 2;

/**
 * The set-by-set workout. Leaving only minimises it (Train and Home show "Workout in progress"); discarding is in
 * the menu. The screen stays awake while it's open.
 */
export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const largeText = useIsLargeText();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const { isRestored, alertPermission } = useActiveWorkoutSummary();
  const { workout, saveStatus, saveError, canRetry, completed } = useActiveWorkoutState();
  const { dispatch, discard, finish, resume, retrySave, clearCompleted, requestAlerts } = useActiveWorkoutActions();

  const profileQ = useMyProfile();
  const unit: WeightUnit = profileQ.data?.unitSystem === UnitSystem.IMPERIAL ? 'lb' : 'kg';
  const exerciseIds = useMemo(() => workout?.exercises.map((e) => e.exercise.id) ?? [], [workout?.exercises]);
  const lastSetsQ = useLastSets(exerciseIds);
  const lastSets = lastSetsQ.data;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [optionsKey, setOptionsKey] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { scroll, scrollViewProps } = useSortableScroll();

  // Row callbacks read the latest workout from here so they stay stable and memoised cards don't all re-render.
  const workoutRef = useRef(workout);
  useEffect(() => {
    workoutRef.current = workout;
  }, [workout]);
  // Read by the tick handler (kept stable for the memoised cards) when checking for a celebration.
  const lastTimeRef = useRef({ lastSets, unit });
  useEffect(() => {
    lastTimeRef.current = { lastSets, unit };
  }, [lastSets, unit]);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  // Updated at once, unlike the stored list (which arrives on the next render), so a tick followed quickly by a
  // blur can't celebrate the same exercise twice. Reset for each workout.
  const celebratedRef = useRef<{ sessionId: string | null; ids: Set<string> }>({ sessionId: null, ids: new Set() });
  const dismissCelebration = useCallback(() => setCelebration(null), []);

  // While this screen is showing, the rest bar is the alert, so the rest banner is hidden here only.
  useFocusEffect(
    useCallback(() => {
      activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
      setWorkoutScreenFocused(true);
      return () => {
        deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
        setWorkoutScreenFocused(false);
      };
    }, []),
  );

  const handleExerciseCompleted = useCallback((exercise: ActiveExercise) => {
    AccessibilityInfo.announceForAccessibility(`${exercise.exercise.name} done`);
  }, []);

  // After a tick, or an edit to a ticked set, check whether this exercise now beats last time (the mobile mirror
  // of the API rule). It celebrates once per exercise per workout; the list is kept with the stored workout.
  // Returns whether it celebrated, so the caller doesn't talk over it.
  const checkCelebration = useCallback(
    (next: ActiveWorkout, exercise: ActiveExercise) => {
      const { lastSets: history, unit: weightUnit } = lastTimeRef.current;
      if (celebratedRef.current.sessionId !== next.clientSessionId) {
        celebratedRef.current = { sessionId: next.clientSessionId, ids: new Set() };
      }
      if (celebratedRef.current.ids.has(exercise.exercise.id)) return false;
      const win = celebrationFor(next, exercise.exercise.id, history?.get(exercise.exercise.id));
      if (!win) return false;
      celebratedRef.current.ids.add(exercise.exercise.id);
      dispatch({ type: 'markCelebrated', exerciseId: exercise.exercise.id });
      setCelebration({
        exerciseId: exercise.exercise.id,
        exerciseName: exercise.exercise.name,
        gain: formatOverloadGain(win, weightUnit),
      });
      return true;
    },
    [dispatch],
  );

  const handleCompleteSet = useCallback(
    (exerciseKey: string, setKey: string, fill: SetPatch) => {
      const current = workoutRef.current;
      const action = { type: 'completeSet', exerciseKey, setKey, fill } as const;
      haptic.success();
      dispatch(action);
      const exercise = current?.exercises.find((e) => e.key === exerciseKey);
      if (!current || !exercise) return;
      // The reducer is pure, so this is the state the dispatch above produces.
      const celebrated = checkCelebration(activeWorkoutReducer(current, action), exercise);
      if (!celebrated && exercise.sets.every((s) => s.key === setKey || s.done)) handleExerciseCompleted(exercise);
    },
    [dispatch, checkCelebration, handleExerciseCompleted],
  );
  const handleUncompleteSet = useCallback(
    (exerciseKey: string, setKey: string) => dispatch({ type: 'uncompleteSet', exerciseKey, setKey }),
    [dispatch],
  );
  const handleChangeSet = useCallback(
    (exerciseKey: string, setKey: string, patch: SetPatch) => dispatch({ type: 'updateSet', exerciseKey, setKey, patch }),
    [dispatch],
  );
  // Editing a ticked set can make it beat last time. Checked when the edit ends, not on each keystroke, so a
  // half-typed number ("62" on the way to "62.5") doesn't celebrate.
  const handleEditEnd = useCallback(
    (exerciseKey: string, setKey: string) => {
      const current = workoutRef.current;
      const exercise = current?.exercises.find((e) => e.key === exerciseKey);
      const set = exercise?.sets.find((s) => s.key === setKey);
      if (!current || !exercise || !set?.done) return;
      // A ticked set left with nothing to log (reps or seconds cleared or 0) is un-ticked, not silently dropped from
      // the save. Decided when the edit ends, so retyping "20" as "30" doesn't un-tick on the way through "0".
      if (!setAmount(set, exercise.mode)) dispatch({ type: 'uncompleteSet', exerciseKey, setKey });
      else checkCelebration(current, exercise);
    },
    [checkCelebration, dispatch],
  );
  const handleRemoveSet = useCallback(
    (exerciseKey: string, setKey: string) => {
      haptic.tap();
      dispatch({ type: 'removeSet', exerciseKey, setKey });
    },
    [dispatch],
  );
  const handleAddSet = useCallback(
    (exerciseKey: string) => {
      haptic.tap();
      dispatch({ type: 'addSet', exerciseKey });
    },
    [dispatch],
  );
  const handleAdjustRest = useCallback(
    (deltaSeconds: number) => dispatch({ type: 'adjustRest', deltaSeconds }),
    [dispatch],
  );
  const handleSkipRest = useCallback(() => dispatch({ type: 'skipRest' }), [dispatch]);
  const handleMove = useCallback((from: number, to: number) => dispatch({ type: 'moveExercise', from, to }), [dispatch]);

  const handleAddExercises = (exercises: LibraryExercise[]) => {
    setPickerOpen(false);
    if (exercises.length === 0) return;
    haptic.success();
    dispatch({ type: 'addExercises', exercises });
  };

  // Hiding the weight never drops logged weights silently.
  const handleToggleWeight = (exercise: ActiveExercise) => {
    if (!exercise.usesWeight) {
      dispatch({ type: 'setUsesWeight', exerciseKey: exercise.key, usesWeight: true });
      return;
    }
    const logged = finishedWeightCount(exercise);
    if (logged === 0) {
      dispatch({ type: 'setUsesWeight', exerciseKey: exercise.key, usesWeight: false });
      return;
    }
    Alert.alert(
      `Remove the weight from ${logged} finished ${logged === 1 ? 'set' : 'sets'}?`,
      'Those sets will be saved without a weight.',
      [
        { text: 'Keep weights', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () =>
            dispatch({ type: 'setUsesWeight', exerciseKey: exercise.key, usesWeight: false, clearFinished: true }),
        },
      ],
    );
  };

  const handleRemoveExercise = (exercise: ActiveExercise) => {
    const remove = () => dispatch({ type: 'removeExercise', exerciseKey: exercise.key });
    if (!exercise.sets.some((s) => s.done)) {
      remove();
      return;
    }
    Alert.alert(`Remove ${exercise.exercise.name}?`, "Its logged sets won't be saved.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: remove },
    ]);
  };

  const confirmDiscard = () =>
    Alert.alert('Discard this workout?', "Nothing from it will be saved. This can't be undone.", [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          discard();
          router.back();
        },
      },
    ]);

  const handleFinish = () => {
    if (!workout) return;
    if (doneSetCount(workout) === 0) {
      Alert.alert('Nothing logged yet', 'Tick at least one set to save this workout.', [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: confirmDiscard },
      ]);
      return;
    }
    const open = openSetCount(workout);
    if (open > 0) {
      Alert.alert('Finish workout?', `${open} ${open === 1 ? "set isn't" : "sets aren't"} ticked and won't be saved.`, [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Finish', onPress: () => finish() },
      ]);
      return;
    }
    finish();
  };

  if (!isRestored) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Workout" onBack={() => router.back()} />
        <View style={styles.content}>
          {Array.from({ length: SKELETON_CARDS }, (_, i) => (
            <Skeleton key={i} height={220} radius={RADIUS.xl} />
          ))}
        </View>
      </View>
    );
  }

  if (!workout) {
    // Leaving the summary always lands on Train, where the new session shows, not on the screen the
    // workout was started from.
    const leaveSummary = () => {
      clearCompleted();
      router.dismissTo('/(member)/(tabs)/train');
    };
    return (
      <View style={styles.container}>
        <ScreenHeader
          title={completed ? 'Workout' : 'No workout'}
          onBack={completed ? leaveSummary : () => router.back()}
        />
        {completed ? (
          <WorkoutSummary
            stats={completed}
            unit={unit}
            progress={completed.progress}
            state={{
              status: 'saved',
              onDone: leaveSummary,
            }}
          />
        ) : (
          <EmptyState
            icon="barbell-outline"
            title="No workout in progress"
            message="Start one from Train."
            action={{ label: 'Back', onPress: () => router.back() }}
          />
        )}
      </View>
    );
  }

  // While finishing (HealthKit, then the save) and after a failed save, the workout can't be edited.
  if (workout.finish || saveStatus === 'finishing') {
    const end = workout.finish ?? { endedAt: new Date().toISOString(), caloriesBurned: null, avgHeartRate: null };
    const totals = workoutTotals(workout);
    const stats = {
      title: workoutTitle(workout),
      durationMinutes: toSessionInput(workout, end).durationMinutes,
      exercises: totals.exercises,
      sets: totals.sets,
      volumeKg: totals.volumeKg,
      caloriesBurned: end.caloriesBurned,
      avgHeartRate: end.avgHeartRate,
    };
    return (
      <View style={styles.container}>
        <ScreenHeader title="Workout" onBack={() => router.back()} />
        <WorkoutSummary
          stats={stats}
          unit={unit}
          state={
            saveStatus === 'error'
              ? {
                  status: 'error',
                  message: saveError ?? "Couldn't save the workout.",
                  onRetry: canRetry ? retrySave : undefined,
                  onKeepEditing: resume,
                  onDiscard: confirmDiscard,
                }
              : { status: 'saving' }
          }
        />
      </View>
    );
  }

  const current = currentExerciseKey(workout);
  const remaining = WORKOUT_LIMITS.maxExercises - workout.exercises.length;
  const addedIds = new Set(workout.exercises.map((e) => e.exercise.id));
  const done = doneSetCount(workout);
  const optionsExercise = workout.exercises.find((e) => e.key === optionsKey) ?? null;
  const restExerciseName = workout.exercises.find((e) => e.key === workout.rest?.exerciseKey)?.exercise.name ?? '';

  // At the accessibility sizes the strip scrolls with the workout, so the pinned parts leave room for the sets.
  const strip = (
    <View style={[styles.strip, largeText && styles.stripLargeText]}>
      <View style={styles.stripItem}>
        <Icon name="time-outline" size={16} color={theme.accentText} />
        <ElapsedTime since={workout.startedAt} label="Workout time" style={styles.stripValue} />
      </View>
      <View style={styles.stripItem}>
        <Icon name="checkmark-done" size={16} color={theme.accentText} />
        <Text style={styles.stripValue}>{`${done} ${done === 1 ? 'set' : 'sets'}`}</Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={workoutTitle(workout)}
        onBack={() => router.back()}
        right={
          <PressableScale
            onPress={() => setMenuOpen(true)}
            style={styles.headerButton}
            accessibilityRole="button"
            accessibilityLabel="Workout options"
          >
            <Icon name="ellipsis-horizontal-circle-outline" size={24} color={C.text} />
          </PressableScale>
        }
      />

      {largeText ? null : strip}

      <Animated.ScrollView
        {...scrollViewProps}
        scrollEnabled={!dragging}
        style={styles.flex}
        contentContainerStyle={[styles.content, { paddingBottom: SPACING.xl }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        <MembershipReadOnlyNote what="Saving this workout is" testID="membership-read-only-note-active-workout" />
        {largeText ? strip : null}
        {workout.unmatchedNames.length > 0 ? (
          <Animated.View entering={FadeIn} exiting={FadeOut} style={[styles.banner, { backgroundColor: C.warningBg }]}>
            <Icon name="information-circle-outline" size={20} color={C.warning} />
            <View style={styles.flex}>
              <Text variant="label" style={{ color: C.text }}>
                {`Not in the exercise library: ${workout.unmatchedNames.join(', ')}.`}
              </Text>
              <PressableScale onPress={() => setPickerOpen(true)} accessibilityRole="button" hitSlop={8}>
                <Text style={[styles.bannerLink, { color: C.text }]}>Add similar exercises</Text>
              </PressableScale>
            </View>
            <PressableScale
              onPress={() => dispatch({ type: 'dismissUnmatched' })}
              style={styles.bannerClose}
              accessibilityRole="button"
              accessibilityLabel="Dismiss"
            >
              <Icon name="close" size={20} color={C.textMuted} />
            </PressableScale>
          </Animated.View>
        ) : null}

        {reordering ? (
          <>
            <View style={styles.reorderHeader}>
              <Text variant="label" style={{ color: C.textMuted }}>
                Drag to reorder
              </Text>
              <Button label="Done" size="compact" variant="secondary" onPress={() => setReordering(false)} />
            </View>
            <SortableList
              items={workout.exercises}
              scroll={scroll}
              onMove={handleMove}
              onDragChange={setDragging}
              renderHandle={() => <RoutineDragHandle />}
              renderItem={(exercise, index, handle) => (
                <View
                  style={styles.reorderRow}
                  accessible
                  accessibilityLabel={`${exercise.exercise.name}, position ${index + 1} of ${workout.exercises.length}`}
                  accessibilityActions={[
                    ...(index > 0 ? [{ name: 'moveUp', label: 'Move up' }] : []),
                    ...(index < workout.exercises.length - 1 ? [{ name: 'moveDown', label: 'Move down' }] : []),
                  ]}
                  onAccessibilityAction={(e) => {
                    const to = e.nativeEvent.actionName === 'moveUp' ? index - 1 : index + 1;
                    handleMove(index, to);
                    AccessibilityInfo.announceForAccessibility(`Moved to position ${to + 1}`);
                  }}
                >
                  {handle}
                  <Text style={styles.reorderName} numberOfLines={1} expandAtLargeText>
                    {exercise.exercise.name}
                  </Text>
                  <Text variant="caption" style={{ color: C.textMuted }}>
                    {`${exercise.sets.length} ${exercise.sets.length === 1 ? 'set' : 'sets'}`}
                  </Text>
                </View>
              )}
            />
          </>
        ) : workout.exercises.length === 0 ? (
          <PressableScale
            onPress={() => setPickerOpen(true)}
            style={styles.emptyCard}
            accessibilityRole="button"
            accessibilityLabel="Add your first exercise"
          >
            <View style={[styles.emptyIcon, { backgroundColor: theme.primaryMuted }]}>
              <Icon name="add" size={24} color={theme.accentText} />
            </View>
            <Text variant="h3" style={{ color: C.text }}>
              Add your first exercise
            </Text>
            <Text variant="label" style={styles.emptyText}>
              Pick from the library. You can add more as you go.
            </Text>
          </PressableScale>
        ) : (
          workout.exercises.map((exercise) => (
            <Animated.View key={exercise.key} entering={FadeIn} exiting={FadeOut}>
              <ActiveExerciseCard
                exercise={exercise}
                isCurrent={exercise.key === current}
                lastTime={lastSets?.get(exercise.exercise.id)}
                unit={unit}
                onOpenOptions={setOptionsKey}
                onAddSet={handleAddSet}
                onChangeSet={handleChangeSet}
                onEditSetEnd={handleEditEnd}
                onCompleteSet={handleCompleteSet}
                onUncompleteSet={handleUncompleteSet}
                onRemoveSet={handleRemoveSet}
              />
            </Animated.View>
          ))
        )}

        {!reordering && workout.exercises.length > 0 && remaining > 0 ? (
          <PressableScale
            onPress={() => setPickerOpen(true)}
            style={styles.addButton}
            accessibilityRole="button"
            accessibilityLabel="Add exercises"
          >
            <Icon name="add" size={20} color={theme.accentText} />
            <Text style={styles.addText}>Add exercises</Text>
          </PressableScale>
        ) : null}
      </Animated.ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.sm }]}>
        {workout.rest ? (
          <RestTimerBar
            rest={workout.rest}
            exerciseName={restExerciseName}
            onAdjust={handleAdjustRest}
            onSkip={handleSkipRest}
            alertPermission={alertPermission}
            onRequestAlerts={requestAlerts}
          />
        ) : null}
        {/* The stacked icon at the accessibility sizes would make the pinned footer taller than the sets it covers. */}
        <Button label="Finish workout" icon={largeText ? undefined : 'flag-outline'} onPress={handleFinish} />
      </View>

      <ExercisePicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onAdd={handleAddExercises}
        addedIds={addedIds}
        remaining={remaining}
      />
      <ExerciseOptionsSheet
        exercise={optionsExercise}
        onClose={() => setOptionsKey(null)}
        onToggleMode={(e) => dispatch({ type: 'setMode', exerciseKey: e.key, mode: e.mode === 'time' ? 'reps' : 'time' })}
        onToggleWeight={handleToggleWeight}
        onChangeRest={(e, restSeconds) => dispatch({ type: 'setRestSeconds', exerciseKey: e.key, restSeconds })}
        onRemove={handleRemoveExercise}
      />
      <Sheet visible={menuOpen} onClose={() => setMenuOpen(false)} title="Workout">
        <View style={styles.menu}>
          {workout.exercises.length > 1 ? (
            <PressableScale
              onPress={() => {
                setMenuOpen(false);
                setReordering(true);
              }}
              style={[styles.menuItem, { backgroundColor: C.background }]}
              accessibilityRole="button"
              accessibilityLabel="Reorder exercises"
            >
              <Icon name="swap-vertical" size={20} color={theme.accentText} />
              <Text style={[styles.menuText, { color: C.text }]}>Reorder exercises</Text>
            </PressableScale>
          ) : null}
          <PressableScale
            onPress={() => {
              setMenuOpen(false);
              confirmDiscard();
            }}
            style={[styles.menuItem, { backgroundColor: C.background }]}
            accessibilityRole="button"
            accessibilityLabel="Discard workout"
          >
            <Icon name="trash-outline" size={20} color={C.error} />
            <Text style={[styles.menuText, { color: C.error }]}>Discard workout</Text>
          </PressableScale>
        </View>
      </Sheet>

      {celebration ? (
        <OverloadCelebration key={celebration.exerciseId} celebration={celebration} onDismiss={dismissCelebration} />
      ) : null}
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    flex: { flex: 1 },
    content: { paddingHorizontal: SPACING.md, gap: SPACING.md },
    headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -SPACING.sm },
    strip: { flexDirection: 'row', gap: SPACING.lg, paddingHorizontal: SPACING.md, paddingBottom: SPACING.md },
    // Inside the scroll content, which already has the side padding; wraps rather than squeezing at the large sizes.
    stripLargeText: { flexWrap: 'wrap', rowGap: SPACING.xs, paddingHorizontal: 0, paddingBottom: 0 },
    stripItem: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
    stripValue: { fontSize: 15, color: C.text, ...FONT.semibold },
    banner: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACING.sm, padding: SPACING.md, borderRadius: RADIUS.xl },
    bannerLink: { fontSize: 14, ...FONT.semibold, textDecorationLine: 'underline', marginTop: SPACING.xs },
    bannerClose: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', margin: -SPACING.xs },
    // Wraps, so at the large text sizes Done drops under the hint instead of running off the screen.
    reorderHeader: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
    },
    reorderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.xs,
      paddingRight: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    reorderName: { flex: 1, fontSize: 15, color: C.text, ...FONT.semibold },
    emptyCard: {
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: SPACING.xl,
      paddingHorizontal: SPACING.lg,
      borderRadius: RADIUS.xl,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: C.border,
    },
    emptyIcon: { width: 52, height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    emptyText: { color: C.textMuted, textAlign: 'center' },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.xs,
      minHeight: 52,
      paddingVertical: SPACING.xs,
      paddingHorizontal: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: C.border,
    },
    addText: { flexShrink: 1, fontSize: 15, color: C.text, ...FONT.semibold, textAlign: 'center' },
    footer: {
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.border,
      backgroundColor: C.background,
    },
    menu: { gap: SPACING.sm },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 4,
      minHeight: 52,
      paddingHorizontal: SPACING.md,
      borderRadius: RADIUS.lg,
    },
    menuText: { fontSize: 15, ...FONT.semibold },
  });
}
