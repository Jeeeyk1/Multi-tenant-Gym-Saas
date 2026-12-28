import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View, type TextInput as RNTextInput } from 'react-native';
import { TextInput } from '../TextInput';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRouter } from 'expo-router';
import type { UseMutationResult } from '@tanstack/react-query';
import { useTheme, type GymTheme } from '../../context/ThemeContext';
import { RoutineErrorCode } from '../../constants/enums';
import { ROUTINE_LIMITS } from '../../constants/routine-limits';
import { FONT, RADIUS, SPACING } from '../../constants/theme';
import { formatApiError } from '../../lib/format-error';
import { haptic } from '../../lib/haptics';
import type { RoutineMutationError } from '../../hooks/workouts';
import { Text } from '../Text';
import { Button, Icon, PressableScale, ScreenHeader, useToast } from '../ui';
import { MembershipReadOnlyNote } from '../membership/MembershipReadOnlyNote';
import { ExercisePicker } from './ExercisePicker';
import { RoutineDragHandle, RoutineExerciseRow } from './RoutineExerciseRow';
import { RoutineExerciseSettingsSheet } from './RoutineExerciseSettingsSheet';
import { SortableList, useSortableScroll } from './SortableList';
import { useStartWorkout } from './useStartWorkout';
import {
  draftFromRoutine,
  draftProblem,
  hasChanges,
  routineDraftReducer,
  toSaveInput,
  type RoutineDraftItem,
} from './routine-draft';
import type { LibraryExercise, SaveWorkoutRoutineInput, WorkoutRoutine } from '../../types';

interface RoutineBuilderProps {
  /** The saved workout being edited, or null for a new one. */
  routine: WorkoutRoutine | null;
  save: UseMutationResult<WorkoutRoutine, RoutineMutationError, SaveWorkoutRoutineInput>;
  /** Only for a saved workout. */
  remove?: UseMutationResult<void, RoutineMutationError, void>;
}

/** Name a workout, add exercises from the library, reorder them, and set rest and target sets. */
export function RoutineBuilder({ routine, save, remove }: RoutineBuilderProps) {
  const router = useRouter();
  const navigation = useNavigation();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const C = theme.colors;
  const styles = useMemo(() => makeStyles(theme), [theme]);

  const [initial] = useState(() => draftFromRoutine(routine));
  const [draft, dispatch] = useReducer(routineDraftReducer, initial);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Blur the name field first: iOS gives focus back to it when the picker closes, and the keyboard would hide the
  // exercises just added.
  const openPicker = () => {
    Keyboard.dismiss();
    setPickerOpen(true);
  };
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const nameRef = useRef<RNTextInput>(null);
  // Set before leaving on purpose (saved or deleted), so the unsaved-changes prompt stays out of the way.
  const leavingRef = useRef(false);
  const { scroll, scrollViewProps } = useSortableScroll();
  const { startRoutine, isReady } = useStartWorkout();

  const isDirty = hasChanges(draft, initial);
  const count = draft.items.length;
  const isBusy = save.isPending || Boolean(remove?.isPending);
  // The Undo toast outlives the render that created it, so it reads the current count from here.
  const countRef = useRef(count);
  useEffect(() => {
    countRef.current = count;
  }, [count]);
  const remaining = ROUTINE_LIMITS.maxExercises - count;
  const editingItem = draft.items.find((i) => i.key === editingKey) ?? null;
  const addedIds = useMemo(
    () => new Set(draft.items.flatMap((i) => (i.exercise ? [i.exercise.id] : []))),
    [draft.items],
  );

  useEffect(() => {
    // The native swipe-back can't be paused for a prompt, so it's off while there are unsaved changes.
    navigation.setOptions({ gestureEnabled: !isDirty });
    return navigation.addListener('beforeRemove', (e) => {
      if (!isDirty || leavingRef.current) return;
      e.preventDefault();
      Alert.alert('Discard changes?', "Your changes to this workout haven't been saved.", [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
  }, [navigation, isDirty]);

  // Safe to call from several callbacks (e.g. a save and a delete both finishing): only the first goes back.
  const leave = () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    router.back();
  };

  const handleMove = useCallback(
    (from: number, to: number) => dispatch({ type: 'move', from, to }),
    [],
  );

  const handleAccessibleMove = (from: number, to: number) => {
    handleMove(from, to);
    AccessibilityInfo.announceForAccessibility(`Moved to position ${to + 1} of ${count}`);
  };

  const handleRemove = (key: string) => {
    const index = draft.items.findIndex((i) => i.key === key);
    if (index === -1) return;
    const item: RoutineDraftItem = draft.items[index];
    haptic.tap();
    dispatch({ type: 'remove', key });
    toast.show(`Removed ${item.exercise?.name ?? 'exercise'}`, {
      action: {
        label: 'Undo',
        onPress: () => {
          if (countRef.current >= ROUTINE_LIMITS.maxExercises) {
            toast.show(`A workout can hold up to ${ROUTINE_LIMITS.maxExercises} exercises`, { tone: 'error' });
            return;
          }
          dispatch({ type: 'restore', item, index });
        },
      },
    });
  };

  const handleAdd = (exercises: LibraryExercise[]) => {
    setPickerOpen(false);
    if (exercises.length === 0) return;
    haptic.success();
    dispatch({ type: 'add', exercises });
    AccessibilityInfo.announceForAccessibility(
      `${exercises.length} ${exercises.length === 1 ? 'exercise' : 'exercises'} added`,
    );
  };

  const handleSaveError = (err: RoutineMutationError) => {
    switch (err.code) {
      case RoutineErrorCode.ROUTINE_NAME_REQUIRED:
        setNameError(err.message);
        nameRef.current?.focus();
        return;
      case RoutineErrorCode.ROUTINE_NOT_FOUND:
        toast.show('This workout was deleted', { tone: 'error' });
        leave();
        return;
      case RoutineErrorCode.UNKNOWN_EXERCISE:
        // Library rows are only ever upserted, so this should not happen; the API doesn't say which one.
        toast.show("One of these exercises isn't in the library any more, so the workout couldn't be saved.", {
          tone: 'error',
        });
        return;
      default:
        // ROUTINE_LIMIT_REACHED's message ("You can save up to 50 workouts") is written for members.
        toast.show(formatApiError(err, "Couldn't save the workout. Try again."), { tone: 'error' });
    }
  };

  const handleSave = () => {
    if (isBusy) return;
    const problem = draftProblem(draft);
    if (problem === 'missingName') {
      haptic.error();
      setNameError('Give the workout a name');
      nameRef.current?.focus();
      return;
    }
    if (problem === 'noExercises') {
      toast.show('Add at least one exercise', { tone: 'error' });
      return;
    }
    if (problem === 'unavailableExercise') {
      toast.show('Remove the exercises that are no longer available', { tone: 'error' });
      return;
    }
    if (routine && !isDirty) {
      leave();
      return;
    }
    save.mutate(toSaveInput(draft), {
      onSuccess: () => {
        toast.show('Workout saved', { tone: 'success' });
        leave();
      },
      onError: handleSaveError,
    });
  };

  const handleDelete = () => {
    if (!routine || !remove || isBusy) return;
    Alert.alert(`Delete ${routine.name}?`, "This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          remove.mutate(undefined, {
            onSuccess: () => {
              toast.show('Workout deleted');
              leave();
            },
            onError: (err) => {
              if (err.code === RoutineErrorCode.ROUTINE_NOT_FOUND) {
                toast.show('Workout deleted');
                leave();
                return;
              }
              toast.show(formatApiError(err, "Couldn't delete the workout. Try again."), { tone: 'error' });
            },
          }),
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title={routine ? 'Edit workout' : 'New workout'}
        onBack={() => router.back()}
        right={
          // Starting uses the saved version, so it's only offered when there's nothing unsaved.
          routine && !isDirty && !isBusy ? (
            <Button label="Start" icon="play" size="compact" disabled={!isReady} onPress={() => startRoutine(routine)} />
          ) : undefined
        }
      />

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.ScrollView
          {...scrollViewProps}
          scrollEnabled={!dragging}
          style={styles.flex}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <MembershipReadOnlyNote
            what="Saving changes to your workouts is"
            testID="membership-read-only-note-routine-builder"
            style={styles.readOnlyNote}
          />
          <View style={styles.nameBlock}>
            <TextInput
              ref={nameRef}
              value={draft.name}
              onChangeText={(name) => {
                dispatch({ type: 'rename', name });
                if (nameError) setNameError(null);
              }}
              placeholder="Workout name"
              placeholderTextColor={C.textMuted}
              maxLength={ROUTINE_LIMITS.nameMaxLength}
              returnKeyType="done"
              autoCapitalize="sentences"
              autoFocus={!routine}
              style={[styles.nameInput, nameError ? { borderColor: C.error } : null]}
              accessibilityLabel="Workout name"
              accessibilityHint="For example, Push day"
            />
            {nameError ? (
              <Text variant="caption" style={{ color: C.error }} accessibilityRole="alert">
                {nameError}
              </Text>
            ) : null}
          </View>

          <View style={styles.sectionHeader}>
            <Text variant="label" style={{ color: C.textMuted }} accessibilityRole="header">
              Exercises
            </Text>
            {count > 0 ? (
              <Text variant="caption" style={{ color: C.textMuted }}>
                {count === 1 ? '1 exercise' : `${count} exercises`}
              </Text>
            ) : null}
          </View>

          {count === 0 ? (
            <PressableScale
              onPress={openPicker}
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
                Search the library or filter by muscle. You can pick several at once.
              </Text>
            </PressableScale>
          ) : (
            <SortableList
              items={draft.items}
              scroll={scroll}
              onMove={handleMove}
              onDragChange={setDragging}
              renderHandle={() => <RoutineDragHandle />}
              renderItem={(item, index, dragHandle) => (
                <RoutineExerciseRow
                  item={item}
                  index={index}
                  count={count}
                  dragHandle={dragHandle}
                  onEdit={setEditingKey}
                  onRemove={handleRemove}
                  onMove={handleAccessibleMove}
                />
              )}
            />
          )}

          {count > 0 ? (
            <PressableScale
              onPress={openPicker}
              disabled={remaining === 0}
              style={[styles.addButton, remaining === 0 && styles.dimmed]}
              accessibilityRole="button"
              accessibilityLabel="Add exercises"
              accessibilityState={{ disabled: remaining === 0 }}
            >
              <Icon name="add" size={20} color={theme.accentText} />
              <Text style={styles.addText}>
                {remaining === 0 ? `Full (${ROUTINE_LIMITS.maxExercises} exercises)` : 'Add exercises'}
              </Text>
            </PressableScale>
          ) : null}

          {routine && remove ? (
            <Button
              label="Delete workout"
              variant="danger"
              icon="trash-outline"
              size="compact"
              status={remove.isPending ? 'loading' : 'idle'}
              disabled={save.isPending}
              onPress={handleDelete}
              style={styles.deleteButton}
            />
          ) : null}
        </Animated.ScrollView>

        <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.sm }]}>
          <Button
            label="Save workout"
            onPress={handleSave}
            status={save.isPending ? 'loading' : 'idle'}
            disabled={Boolean(remove?.isPending)}
          />
        </View>
      </KeyboardAvoidingView>

      <ExercisePicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onAdd={handleAdd}
        addedIds={addedIds}
        remaining={remaining}
      />
      <RoutineExerciseSettingsSheet
        item={editingItem}
        onClose={() => setEditingKey(null)}
        onChangeRest={(key, restSeconds) => dispatch({ type: 'setRest', key, restSeconds })}
        onChangeTargetSets={(key, targetSets) => dispatch({ type: 'setTargetSets', key, targetSets })}
      />
    </View>
  );
}

function makeStyles(theme: GymTheme) {
  const C = theme.colors;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    flex: { flex: 1 },
    content: { paddingHorizontal: SPACING.md, paddingBottom: SPACING.xl },
    readOnlyNote: { marginBottom: SPACING.md },
    nameBlock: { gap: SPACING.xs, marginBottom: SPACING.lg },
    nameInput: {
      fontSize: 22,
      color: C.text,
      ...FONT.bold,
      minHeight: 56,
      paddingHorizontal: SPACING.md,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: C.border,
      backgroundColor: C.surface,
    },
    // Wraps, so at the large text sizes the second item drops under the first instead of breaking words.
    sectionHeader: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      columnGap: SPACING.sm,
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: SPACING.sm,
    },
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
      marginTop: SPACING.sm,
      borderRadius: RADIUS.xl,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: C.border,
    },
    addText: { flexShrink: 1, fontSize: 15, color: C.text, ...FONT.semibold, textAlign: 'center' },
    dimmed: { opacity: 0.5 },
    deleteButton: { marginTop: SPACING.xl, alignSelf: 'center' },
    footer: {
      paddingHorizontal: SPACING.md,
      paddingTop: SPACING.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.border,
      backgroundColor: C.background,
    },
  });
}
